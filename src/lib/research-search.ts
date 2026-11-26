export type ResearchSource = { id: number; title: string; url: string; text: string; origin: string }
const clean = (text: string) => text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
async function json(url: string, signal: AbortSignal, extraHeaders: Record<string, string> = {}) {
  const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]), redirect: 'error', headers: { 'user-agent': 'OmniAIStudio/1.0 (research source discovery)', ...extraHeaders } })
  if (!response.ok) throw new Error('Search service unavailable')
  const reader = response.body!.getReader(); const chunks: Uint8Array[] = []; let size = 0
  try { while (true) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > 2_000_000) throw new Error('Search response too large'); chunks.push(value) } }
  finally { await reader.cancel().catch(() => {}); reader.releaseLock() }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}
export async function searchResearchSources(query: string, signal: AbortSignal): Promise<Omit<ResearchSource, 'id'>[]> {
  signal.throwIfAborted()
  query = query.replace(/^(how (does|do|can)|what (is|are)|why (does|do))\s+/i, '').replace(/[?]/g, '').trim() || query
  const results: Omit<ResearchSource, 'id'>[] = []
  const encoded = encodeURIComponent(query)
  const braveKey = process.env.BRAVE_SEARCH_API_KEY
  const responses = await Promise.allSettled([
    json(`https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encoded}&gsrlimit=4&prop=extracts%7Cinfo&exintro=1&explaintext=1&inprop=url&format=json`, signal),
    json(`https://api.crossref.org/works?query=${encoded}&rows=4&select=title,URL,abstract,published`, signal),
    braveKey ? json(`https://api.search.brave.com/res/v1/web/search?q=${encoded}&count=8`, signal, { 'X-Subscription-Token': braveKey }) : null,
    json(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encoded}&format=json&resultType=core&pageSize=4`, signal),
    json(`https://hn.algolia.com/api/v1/search?query=${encoded}&tags=story&hitsPerPage=4`, signal),
  ])
  signal.throwIfAborted()
  if (responses[2].status === 'fulfilled') for (const row of responses[2].value?.web?.results ?? []) {
    if (/^https?:\/\//.test(row.url)) results.push({ title: row.title, url: row.url, text: clean(row.description ?? '').slice(0, 6000), origin: 'Brave Search excerpt' })
  }
  if (responses[0].status === 'fulfilled') for (const page of Object.values(responses[0].value.query?.pages ?? {}) as Array<{ title: string; fullurl: string; extract?: string }>) {
    if (page.fullurl && page.extract) results.push({ title: page.title, url: page.fullurl, text: clean(page.extract).slice(0, 6000), origin: 'Wikipedia article extract' })
  }
  if (responses[1].status === 'fulfilled') for (const work of responses[1].value.message?.items ?? []) {
    if (/^https?:\/\//.test(work.URL ?? '')) results.push({ title: work.title?.[0] ?? 'Scholarly record', url: work.URL, text: clean(work.abstract ?? 'Bibliographic record only; no abstract available.').slice(0, 6000), origin: 'Crossref scholarly metadata / abstract' })
  }
  if (responses[3].status === 'fulfilled') for (const paper of responses[3].value.resultList?.result ?? []) {
    if (/^[A-Z]+$/.test(paper.source) && /^[a-z0-9_-]+$/i.test(paper.id) && paper.title && paper.abstractText) {
      results.push({ title: paper.title, url: `https://europepmc.org/article/${paper.source}/${paper.id}`, text: clean(paper.abstractText).slice(0, 6000), origin: 'Europe PMC abstract' })
    }
  }
  if (responses[4].status === 'fulfilled') for (const story of responses[4].value.hits ?? []) {
    if (story.title && /^\d+$/.test(story.objectID)) {
      const url = /^https?:\/\//.test(story.url ?? '') ? story.url : `https://news.ycombinator.com/item?id=${story.objectID}`
      results.push({ title: story.title, url, text: clean(story.story_text ?? 'Linked story title only.').slice(0, 6000), origin: 'Hacker News story index' })
    }
  }
  if (!results.length) throw new Error('No sources retrieved. Try a more specific query or retry later.')
  return [...new Map(results.map(result => [result.url, result])).values()]
}

export function researchSearchCoverage() {
  const publicSources = 'Wikipedia, Crossref, Europe PMC, and Hacker News'
  return process.env.BRAVE_SEARCH_API_KEY ? `Sources queried include Brave Search and ${publicSources}.` : `Public indexes queried include ${publicSources}. General web search requires Brave Search configuration.`
}
