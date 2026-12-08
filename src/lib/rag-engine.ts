export interface DocumentChunkInput {
  documentId: string
  title: string
  sourceUrl?: string | null
  content: string
}

export interface IndexedChunk {
  chunkId: string
  documentId: string
  title: string
  sourceUrl?: string | null
  chunkIndex: number
  text: string
  tokenCount: number
  terms: Map<string, number>
}

export interface RetrievedPassage {
  chunkId: string
  documentId: string
  title: string
  sourceUrl?: string | null
  chunkIndex: number
  text: string
  keywordScore: number
  vectorScore: number
  combinedScore: number
}

const STOPWORDS = new Set([
  'about', 'after', 'also', 'an', 'and', 'any', 'are', 'as', 'at', 'be', 'because',
  'been', 'being', 'between', 'both', 'but', 'by', 'can', 'could', 'did', 'do',
  'does', 'doing', 'each', 'explain', 'for', 'from', 'give', 'had', 'has', 'have',
  'having', 'here', 'how', 'in', 'into', 'is', 'it', 'its', 'just', 'key', 'list',
  'main', 'may', 'might', 'more', 'most', 'no', 'not', 'of', 'on', 'or', 'other',
  'our', 'out', 'over', 'overview', 'please', 'points', 'should', 'show', 'some',
  'such', 'summarize', 'summary', 'tell', 'than', 'that', 'the', 'their', 'them',
  'then', 'there', 'these', 'they', 'this', 'those', 'through', 'to', 'too',
  'under', 'up', 'use', 'using', 'very', 'was', 'we', 'were', 'what', 'when',
  'where', 'which', 'while', 'who', 'whom', 'why', 'will', 'with', 'would', 'you',
  'your',
])

const SUMMARY_INTENT_RE =
  /\b(summarize|summary|overview|takeaways|highlights|what is this|what does this|tell me about|main points|explain this|topics?)\b/i

function normalizeStem(token: string): string {
  if (token.length < 4) return token
  if (token.endsWith('ies') && token.length > 5) return `${token.slice(0, -3)}y`
  if (token.endsWith('ation') && token.length > 7) return token.slice(0, -5)
  if (token.endsWith('ment') && token.length > 6) return token.slice(0, -4)
  if (token.endsWith('ing') && token.length > 5) return token.slice(0, -3)
  if (token.endsWith('ers') && token.length > 5) return token.slice(0, -3)
  if (token.endsWith('er') && token.length > 4) return token.slice(0, -2)
  if (token.endsWith('ed') && token.length > 4) return token.slice(0, -2)
  if (token.endsWith('es') && token.length > 4) return token.slice(0, -2)
  if (token.endsWith('s') && !token.endsWith('ss') && token.length > 3) return token.slice(0, -1)
  return token
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2)
}

function buildTermVector(tokens: string[]): Map<string, number> {
  const tf = new Map<string, number>()
  for (const t of tokens) {
    tf.set(t, (tf.get(t) ?? 0) + 1)
    const stem = normalizeStem(t)
    if (stem !== t) {
      tf.set(`~${stem}`, (tf.get(`~${stem}`) ?? 0) + 0.75)
    }
  }
  // Include bigrams for phrase/semantic proximity
  for (let i = 0; i < tokens.length - 1; i++) {
    const bg = `${tokens[i]}_${tokens[i + 1]}`
    tf.set(bg, (tf.get(bg) ?? 0) + 0.6)
  }
  return tf
}

function cosineSimilarity(a: Map<string, number>, b: Map<string, number>, idf: Map<string, number>): number {
  let dot = 0
  let normA = 0
  let normB = 0
  for (const [k, v] of a.entries()) {
    const w = v * (idf.get(k) ?? 1)
    normA += w * w
  }
  for (const [k, v] of b.entries()) {
    const w = v * (idf.get(k) ?? 1)
    normB += w * w
  }
  if (normA === 0 || normB === 0) return 0
  for (const [k, v] of a.entries()) {
    const bv = b.get(k)
    if (bv !== undefined) {
      const weight = idf.get(k) ?? 1
      dot += v * weight * (bv * weight)
    }
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

export function chunkDocument(
  doc: DocumentChunkInput,
  chunkSize = 900,
  overlap = 150,
): IndexedChunk[] {
  const clean = doc.content.replace(/\r\n/g, '\n').trim()
  if (!clean) return []
  const safeSize = Math.max(200, Math.min(4000, chunkSize))
  const safeOverlap = Math.max(0, Math.min(Math.floor(safeSize / 2), overlap))
  const step = Math.max(100, safeSize - safeOverlap)
  const chunks: IndexedChunk[] = []
  let idx = 0
  for (let start = 0; start < clean.length; start += step) {
    const slice = clean.slice(start, start + safeSize).trim()
    if (!slice) continue
    const tokens = tokenize(slice)
    chunks.push({
      chunkId: `${doc.documentId}#${idx}`,
      documentId: doc.documentId,
      title: doc.title,
      sourceUrl: doc.sourceUrl,
      chunkIndex: idx,
      text: slice,
      tokenCount: Math.max(1, tokens.length),
      terms: buildTermVector(tokens),
    })
    idx++
    if (start + safeSize >= clean.length) break
  }
  return chunks
}

export function hybridRetrievePassages(
  docs: DocumentChunkInput[],
  query: string,
  options: { chunkSize?: number; overlap?: number; topK?: number; fallbackToLeadChunks?: boolean } = {},
): RetrievedPassage[] {
  const rawQueryTokens = tokenize(query)
  if (!rawQueryTokens.length || !docs.length) return []

  const meaningfulTokens = rawQueryTokens.filter((t) => !STOPWORDS.has(t))
  const queryTokens = meaningfulTokens.length > 0 ? meaningfulTokens : rawQueryTokens
  const queryVec = buildTermVector(queryTokens)
  const queryTerms = Array.from(new Set(queryTokens.flatMap((t) => {
    const stem = normalizeStem(t)
    return stem !== t ? [t, `~${stem}`] : [t]
  })))

  const allChunks = docs.flatMap((d) => chunkDocument(d, options.chunkSize, options.overlap))
  if (!allChunks.length) return []

  const N = allChunks.length
  const avgdl = allChunks.reduce((sum, c) => sum + c.tokenCount, 0) / N
  const df = new Map<string, number>()
  for (const chunk of allChunks) {
    for (const term of chunk.terms.keys()) {
      df.set(term, (df.get(term) ?? 0) + 1)
    }
  }
  const idf = new Map<string, number>()
  for (const [term, docFreq] of df.entries()) {
    idf.set(term, Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5)))
  }

  const k1 = 1.5
  const b = 0.75

  const scored: RetrievedPassage[] = allChunks.map((chunk) => {
    let bm25 = 0
    for (const q of queryTerms) {
      const tf = chunk.terms.get(q) ?? 0
      if (tf <= 0) continue
      const termIdf = idf.get(q) ?? Math.log(1 + (N + 0.5) / 0.5)
      const denom = tf + k1 * (1 - b + b * (chunk.tokenCount / Math.max(1, avgdl)))
      bm25 += termIdf * ((tf * (k1 + 1)) / denom)
    }
    const keywordScore = bm25 > 0 ? bm25 / (bm25 + 2.0) : 0
    const vectorScore = cosineSimilarity(queryVec, chunk.terms, idf)
    const combinedScore = Number((0.45 * keywordScore + 0.55 * vectorScore).toFixed(4))
    return {
      chunkId: chunk.chunkId,
      documentId: chunk.documentId,
      title: chunk.title,
      sourceUrl: chunk.sourceUrl,
      chunkIndex: chunk.chunkIndex,
      text: chunk.text,
      keywordScore: Number(keywordScore.toFixed(4)),
      vectorScore: Number(vectorScore.toFixed(4)),
      combinedScore,
    }
  })

  const topK = options.topK ?? 6
  const matches = scored
    .filter((s) => s.combinedScore > 0)
    .sort((a, b) => b.combinedScore - a.combinedScore)
    .slice(0, topK)

  if (matches.length > 0) return matches

  if (options.fallbackToLeadChunks || SUMMARY_INTENT_RE.test(query)) {
    const seenDocs = new Set<string>()
    const leadChunks: RetrievedPassage[] = []
    for (const chunk of allChunks) {
      if (seenDocs.has(chunk.documentId)) continue
      seenDocs.add(chunk.documentId)
      leadChunks.push({
        chunkId: chunk.chunkId,
        documentId: chunk.documentId,
        title: chunk.title,
        sourceUrl: chunk.sourceUrl,
        chunkIndex: chunk.chunkIndex,
        text: chunk.text,
        keywordScore: 0,
        vectorScore: 0,
        combinedScore: 0.05,
      })
      if (leadChunks.length >= topK) break
    }
    return leadChunks
  }

  return []
}
