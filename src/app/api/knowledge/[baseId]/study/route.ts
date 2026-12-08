import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess } from '@/lib/access-control'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'
import { hybridRetrievePassages } from '@/lib/rag-engine'
import { OllamaChatAdapter } from '@/lib/providers/ollama'
import { consumeProviderEventStream } from '@/lib/providers/sse'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export interface StudyDeckRecord {
  flashcards: Array<{ id: string; front: string; back: string; sourceTitle: string; mastered: boolean }>
  quizzes: Array<{
    id: string
    difficulty: 'beginner' | 'intermediate' | 'advanced'
    question: string
    options: string[]
    answerIndex: number
    explanation: string
    sourceTitle: string
  }>
  annotations: Array<{ id: string; docTitle: string; highlight: string; note: string; createdAt: string }>
}

const schema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('generate'),
    topic: z.string().trim().min(1).max(300).default('overview'),
    difficulty: z.enum(['beginner', 'intermediate', 'advanced']).default('intermediate'),
  }),
  z.object({
    action: z.literal('toggle_mastered'),
    cardId: z.string().min(1).max(80),
  }),
  z.object({
    action: z.literal('annotate'),
    docTitle: z.string().trim().min(1).max(160),
    highlight: z.string().trim().min(1).max(500),
    note: z.string().trim().min(1).max(1000),
  }),
  z.object({
    action: z.literal('delete_annotation'),
    annotationId: z.string().min(1).max(80),
  }),
])

const generatedStudySchema = z.object({
  flashcards: z.array(
    z.object({
      front: z.string().trim().min(5).max(300),
      back: z.string().trim().min(5).max(500),
      sourceTitle: z.string().trim().min(1).max(200),
    }),
  ).min(1).max(8),
  quizzes: z.array(
    z.object({
      question: z.string().trim().min(8).max(350),
      options: z.array(z.string().trim().min(1).max(200)).min(2).max(5),
      answerIndex: z.number().int().min(0).max(4),
      explanation: z.string().trim().min(5).max(400),
      sourceTitle: z.string().trim().min(1).max(200),
    }),
  ).min(1).max(5),
})

function studyKey(userId: string, baseId: string) {
  return `study:user:${userId}:base:${baseId}`
}

async function getDeck(userId: string, baseId: string): Promise<StudyDeckRecord> {
  const row = await getPrisma().systemSetting.findUnique({ where: { key: studyKey(userId, baseId) }, select: { value: true } })
  const val = (row?.value ?? null) as Partial<StudyDeckRecord> | null
  return {
    flashcards: Array.isArray(val?.flashcards) ? val.flashcards : [],
    quizzes: Array.isArray(val?.quizzes) ? val.quizzes : [],
    annotations: Array.isArray(val?.annotations) ? val.annotations : [],
  }
}

async function saveDeck(userId: string, baseId: string, deck: StudyDeckRecord) {
  await getPrisma().systemSetting.upsert({
    where: { key: studyKey(userId, baseId) },
    create: { key: studyKey(userId, baseId), value: deck as unknown as object },
    update: { value: deck as unknown as object },
  })
}

function extractJsonBlock(raw: string): unknown | null {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
  const firstBrace = cleaned.indexOf('{')
  const lastBrace = cleaned.lastIndexOf('}')
  if (firstBrace === -1 || lastBrace <= firstBrace) return null
  try {
    return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1))
  } catch {
    return null
  }
}

async function generateWithOllama(
  sourcePool: Array<{ title: string; text: string }>,
  topic: string,
  difficulty: 'beginner' | 'intermediate' | 'advanced',
): Promise<{
  flashcards: StudyDeckRecord['flashcards']
  quizzes: StudyDeckRecord['quizzes']
} | null> {
  const context = sourcePool
    .slice(0, 6)
    .map((p, idx) => `[Source ${idx + 1}: ${p.title}]\n${p.text.slice(0, 900)}`)
    .join('\n\n')

  const systemPrompt =
    'You are a study deck generator. Return ONLY valid JSON matching the exact schema, with no markdown fences or commentary. Every flashcard and quiz question must be strictly grounded in the provided sources.'
  const userPrompt = `Topic focus: ${topic}
Difficulty: ${difficulty}

Sources:
${context}

Return JSON with this exact shape:
{
  "flashcards": [
    { "front": "concise question or concept prompt", "back": "clear grounded answer", "sourceTitle": "exact source title" }
  ],
  "quizzes": [
    {
      "question": "multiple-choice question grounded in the sources",
      "options": ["option A", "option B", "option C", "option D"],
      "answerIndex": 0,
      "explanation": "why the correct option is right based on the source",
      "sourceTitle": "exact source title"
    }
  ]
}
Generate 4-5 flashcards and 3 quizzes with varied answerIndex (0..3) and 4 distinct options per question.`

  try {
    const ollama = new OllamaChatAdapter()
    const resp = await ollama.streamText(
      'qwen3.5:4b',
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      AbortSignal.timeout(45_000),
      1536,
      { reasoningEffort: 'none' },
    )
    if (!resp.ok) return null
    const { text } = await consumeProviderEventStream('ollama', resp, () => {}, 'qwen3.5:4b')
    const rawJson = extractJsonBlock(text)
    if (!rawJson) return null
    const parsed = generatedStudySchema.safeParse(rawJson)
    if (!parsed.success) return null

    const flashcards: StudyDeckRecord['flashcards'] = parsed.data.flashcards.slice(0, 5).map((c) => ({
      id: randomUUID(),
      front: c.front,
      back: c.back,
      sourceTitle: c.sourceTitle,
      mastered: false,
    }))

    const quizzes: StudyDeckRecord['quizzes'] = parsed.data.quizzes.slice(0, 3).map((q) => {
      const uniqueOptions = Array.from(new Set(q.options))
      const safeIndex = q.answerIndex >= 0 && q.answerIndex < uniqueOptions.length ? q.answerIndex : 0
      return {
        id: randomUUID(),
        difficulty,
        question: q.question,
        options: uniqueOptions,
        answerIndex: safeIndex,
        explanation: q.explanation,
        sourceTitle: q.sourceTitle,
      }
    })

    if (!flashcards.length || !quizzes.length) return null
    return { flashcards, quizzes }
  } catch {
    return null
  }
}

function buildDeterministicFallback(
  sourcePool: Array<{ title: string; text: string }>,
  difficulty: 'beginner' | 'intermediate' | 'advanced',
): {
  flashcards: StudyDeckRecord['flashcards']
  quizzes: StudyDeckRecord['quizzes']
} {
  const flashcards = sourcePool.slice(0, 5).map((item, idx) => {
    const sentences = item.text
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 20)
    const answerSentence = sentences[0] || item.text.slice(0, 240)
    const detailSentence = sentences[1] ? ` ${sentences[1]}` : ''
    return {
      id: randomUUID(),
      front: `What key information does "${item.title}" cover in passage #${idx + 1} (${difficulty})?`,
      back: `${answerSentence}${detailSentence}`.slice(0, 360),
      sourceTitle: item.title,
      mastered: false,
    }
  })

  const quizzes = sourcePool.slice(0, 3).map((item, idx) => {
    const excerpt = (item.text.split(/(?<=[.!?])\s+/)[0] || item.text).slice(0, 150)
    const otherTitle =
      sourcePool.find((p) => p.title !== item.title)?.title ?? 'Unrelated External Reference'
    const rawOptions = [
      item.title,
      otherTitle,
      'None of the indexed documents in this collection',
    ]
    const answerIndex = idx % rawOptions.length
    const rotatedOptions = rawOptions.map(
      (_, pos) => rawOptions[(pos - answerIndex + rawOptions.length) % rawOptions.length],
    )
    return {
      id: randomUUID(),
      difficulty,
      question: `Question ${idx + 1} (${difficulty}): Which source in this Knowledge Base states: "${excerpt}"?`,
      options: rotatedOptions,
      answerIndex,
      explanation: `Grounded directly in "${item.title}".`,
      sourceTitle: item.title,
    }
  })

  return { flashcards, quizzes }
}

export async function GET(request: Request, { params }: { params: Promise<{ baseId: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const { baseId } = await params
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(baseId)) return NextResponse.json({ error: 'Invalid base ID.' }, { status: 400 })
  const owned = await getPrisma().knowledgeBase.findFirst({ where: { id: baseId, userId: user.id }, select: { id: true } })
  if (!owned) return NextResponse.json({ error: 'Knowledge base not found.' }, { status: 404 })
  return NextResponse.json({ deck: await getDeck(user.id, baseId) }, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request, { params }: { params: Promise<{ baseId: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!hasPlatformAccess(user)) return NextResponse.json({ error: 'Platform access required.' }, { status: 402 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const { baseId } = await params
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(baseId)) return NextResponse.json({ error: 'Invalid base ID.' }, { status: 400 })

  const db = getPrisma()
  const base = await db.knowledgeBase.findFirst({
    where: { id: baseId, userId: user.id },
    include: { documents: { select: { id: true, title: true, content: true }, take: 50 } },
  })
  if (!base) return NextResponse.json({ error: 'Knowledge base not found.' }, { status: 404 })

  const body = await readBoundedJsonRequest(request, 16_000)
  if (!body.ok) return NextResponse.json({ error: 'Invalid study request.' }, { status: 400 })
  const parsed = schema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid study parameters.' }, { status: 400 })

  const deck = await getDeck(user.id, baseId)

  if (parsed.data.action === 'annotate') {
    const next: StudyDeckRecord = {
      ...deck,
      annotations: [
        {
          id: randomUUID(),
          docTitle: parsed.data.docTitle,
          highlight: parsed.data.highlight,
          note: parsed.data.note,
          createdAt: new Date().toISOString(),
        },
        ...deck.annotations,
      ].slice(0, 40),
    }
    await saveDeck(user.id, baseId, next)
    return NextResponse.json({ deck: next })
  }

  if (parsed.data.action === 'delete_annotation') {
    const delId = parsed.data.annotationId
    const next = { ...deck, annotations: deck.annotations.filter((a) => a.id !== delId) }
    await saveDeck(user.id, baseId, next)
    return NextResponse.json({ deck: next })
  }

  if (parsed.data.action === 'toggle_mastered') {
    const cid = parsed.data.cardId
    const next = {
      ...deck,
      flashcards: deck.flashcards.map((c) => (c.id === cid ? { ...c, mastered: !c.mastered } : c)),
    }
    await saveDeck(user.id, baseId, next)
    return NextResponse.json({ deck: next })
  }

  if (!base.documents.length) {
    return NextResponse.json(
      { error: 'Upload or import at least one document to generate flashcards & quizzes.' },
      { status: 400 },
    )
  }

  const difficulty = parsed.data.difficulty
  const passages = hybridRetrievePassages(
    base.documents.map((d) => ({ documentId: d.id, title: d.title, content: d.content })),
    parsed.data.topic,
    { chunkSize: base.chunkSize || 600, overlap: 100, topK: 6, fallbackToLeadChunks: true },
  )
  const sourcePool = passages.length
    ? passages.map((p) => ({ title: p.title, text: p.text }))
    : base.documents.slice(0, 4).map((d) => ({ title: d.title, text: d.content.slice(0, 600) }))

  const aiGenerated = await generateWithOllama(sourcePool, parsed.data.topic, difficulty)
  const { flashcards, quizzes } = aiGenerated ?? buildDeterministicFallback(sourcePool, difficulty)

  const next: StudyDeckRecord = { ...deck, flashcards, quizzes }
  await saveDeck(user.id, baseId, next)
  return NextResponse.json({ deck: next, generatedBy: aiGenerated ? 'ollama:qwen3.5:4b' : 'grounded-fallback' })
}
