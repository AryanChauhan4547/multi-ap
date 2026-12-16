import { fitChatContext } from './chat-history.ts'

export type AutoProfile = 'BALANCED' | 'INTELLIGENCE' | 'BUDGET' | 'FASTEST' | 'CODING'
export type AutoTask = 'DEBUGGING' | 'CODING' | 'MATHEMATICS' | 'COMPLEX_REASONING' | 'RESEARCH' | 'DATA_ANALYSIS' | 'LONG_DOCUMENT' | 'CREATIVE_WRITING' | 'SUMMARIZATION' | 'GENERAL'

export type AutoCandidate = {
  id: string
  displayName: string
  provider: { key: string; name: string; costCurrency: string }
  contextWindow: number | null
  capabilities: unknown
  inputPricePerMTok: string | number | null
  outputPricePerMTok: string | number | null
  averageLatencyMs: number | null
  knowledgeCutoff?: Date | null
}

export type AutoHistoryMessage = { role: 'user' | 'assistant'; content: string }

function hasRecordFlag(value: unknown, flag: string) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) && (value as Record<string, unknown>)[flag] === true)
}

export function classifyAutoTask(prompt: string): AutoTask {
  const text = prompt.toLowerCase()
  if (/\b(debug|debugging|stack trace|exception|fix (this|the) (bug|error)|why (does|is) (this|it) fail)\b/.test(text)) return 'DEBUGGING'
  if (/\b(write|create|implement|refactor|generate)\b.{0,40}\b(code|function|class|script|api|component|query|program)\b|```|\bjavascript\b|\btypescript\b|\bpython\b|\brust\b|\bsql\b/.test(text)) return 'CODING'
  if (/\b(math|mathematics|equation|integral|derivative|calculate|solve for|probability|prove that)\b/.test(text)) return 'MATHEMATICS'
  if (/\b(prove|derive|reason through|multi-step|trade-?offs|compare hypotheses|deep reasoning)\b/.test(text)) return 'COMPLEX_REASONING'
  if (/\b(research|sources|citations|literature review|investigate|evidence)\b/.test(text)) return 'RESEARCH'
  if (/\b(dataset|data analysis|csv|spreadsheet|regression|statistics|visuali[sz]e data)\b/.test(text)) return 'DATA_ANALYSIS'
  if (Buffer.byteLength(prompt, 'utf8') > 12_000 || /\b(long document|entire document|whole report|attached document)\b/.test(text)) return 'LONG_DOCUMENT'
  if (/\b(write|compose|draft|story|poem|creative|fiction|slogan)\b/.test(text)) return 'CREATIVE_WRITING'
  if (/\b(summarize|summarise|summary|key points|tl;dr)\b/.test(text)) return 'SUMMARIZATION'
  return 'GENERAL'
}

function price(value: AutoCandidate['inputPricePerMTok']) {
  const numeric = value === null ? NaN : Number(value)
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : null
}

function modelSignals(candidate: AutoCandidate) {
  const name = `${candidate.displayName} ${candidate.provider.key}`.toLowerCase()
  return {
    coding: /\b(code|coder|coding|dev|program)\b/.test(name) || hasRecordFlag(candidate.capabilities, 'coding'),
    reasoning: /\b(reason|reasoning|think|thinking|o1|o3|r1)\b/.test(name) || hasRecordFlag(candidate.capabilities, 'reasoning'),
  }
}

export type AutoBudgetCap = { amount: number; currency: string }

export function rankAutoCandidates(
  candidates: AutoCandidate[],
  prompt: string,
  profile: AutoProfile,
  maxOutputTokens = 1024,
  budgetCapOrHistory: AutoBudgetCap | AutoHistoryMessage[] | null = null,
  historyArg: AutoHistoryMessage[] = [],
) {
  const budgetCap = budgetCapOrHistory && !Array.isArray(budgetCapOrHistory) ? budgetCapOrHistory : null
  const history = Array.isArray(budgetCapOrHistory) ? budgetCapOrHistory : historyArg
  const task = classifyAutoTask(prompt)
  const currencies = new Set(candidates.map((candidate) => candidate.provider.costCurrency.toUpperCase()))
  const comparablePrices = currencies.size <= 1
  const ranked = candidates.flatMap((candidate) => {
    let inputTokens: number
    if (candidate.contextWindow !== null) {
      const fitted = fitChatContext(history, prompt, candidate.contextWindow, maxOutputTokens)
      if (!fitted) return []
      inputTokens = fitted.estimatedInputTokens
    } else {
      if (history.map((message) => message.content).join('\n').length + prompt.length > 100_000) return []
      inputTokens = Math.ceil(Buffer.byteLength(prompt, 'utf8') / 4) + history.reduce((sum, message) => sum + Math.ceil(Buffer.byteLength(message.content, 'utf8') / 4) + 8, 0)
    }
    const requiredContext = inputTokens + maxOutputTokens + Math.max(32, Math.ceil((inputTokens + maxOutputTokens) * 0.05))
    const inPrice = price(candidate.inputPricePerMTok)
    const outPrice = price(candidate.outputPricePerMTok)
    const estimatedCost = inPrice !== null && outPrice !== null
      ? (inputTokens * inPrice + maxOutputTokens * outPrice) / 1_000_000
      : null
    if (profile === 'BUDGET' && budgetCap) {
      if (
        estimatedCost === null ||
        candidate.provider.costCurrency.toUpperCase() !== budgetCap.currency.toUpperCase() ||
        estimatedCost > budgetCap.amount
      ) {
        return []
      }
    }
    const signals = modelSignals(candidate)
    const taskFit = task === 'CODING' || task === 'DEBUGGING'
      ? signals.coding ? 2 : 0
      : task === 'COMPLEX_REASONING' || task === 'MATHEMATICS' || task === 'RESEARCH' || task === 'DATA_ANALYSIS'
        ? signals.reasoning ? 2 : 0
        : 0
    const contextFit = candidate.contextWindow === null ? 0 : Math.min(candidate.contextWindow / Math.max(requiredContext, 1), 10)
    // Knowledge recency bonus for research tasks
    const knowledgeRecency = candidate.knowledgeCutoff && task === 'RESEARCH'
      ? Math.max(0, 10 - Math.max(0, (Date.now() - candidate.knowledgeCutoff.getTime()) / (365 * 24 * 60 * 60 * 1000)))
      : 0
    const cost = estimatedCost === null ? null : estimatedCost
    const latency = candidate.averageLatencyMs !== null && Number.isFinite(candidate.averageLatencyMs) ? candidate.averageLatencyMs : null
    const pricePreference = !comparablePrices || cost === null ? 0 : 1 / (1 + cost)
    const speedPreference = latency === null ? 0 : 1 / (1 + latency / 1000)
    // Prefer unflagged live-healthy models during Auto Route even when quota-limited catalog entries are shown for manual/BYOK selection
    const healthBias = hasRecordFlag(candidate.capabilities, 'flagged') ? -1000 : 0
    const score = healthBias + (profile === 'CODING' ? taskFit * 10 + pricePreference + speedPreference
      : profile === 'INTELLIGENCE' ? (signals.reasoning ? 10 : 0) + taskFit * 2 + contextFit
        : profile === 'BUDGET' ? taskFit
          : profile === 'FASTEST' ? (latency === null ? -1 : 1 / (1 + latency)) + taskFit
            : taskFit * 3 + contextFit + pricePreference + speedPreference + knowledgeRecency)
    const reasonParts = [`task classification: ${task.toLowerCase().replaceAll('_', ' ')}`]
    if (taskFit) reasonParts.push(taskFit === 2 ? 'model metadata/name matches this task' : 'general task fit')
    if (candidate.contextWindow !== null) reasonParts.push(`context window ${candidate.contextWindow.toLocaleString()} tokens fits the estimate`)
    if (latency !== null) reasonParts.push(`recent average latency ${Math.round(latency).toLocaleString()} ms`)
    if (cost !== null && cost > 0) reasonParts.push(`estimated provider cost ${cost.toFixed(6)} ${candidate.provider.costCurrency}`)
    if (knowledgeRecency > 0) reasonParts.push(`knowledge cutoff ${candidate.knowledgeCutoff?.toISOString().split('T')[0]} (${Math.round(knowledgeRecency)} recency bonus)`)
    return [{ candidate, task, score, estimatedCost: cost, reason: reasonParts.join('; ') }]
  })
  ranked.sort((left, right) => right.score - left.score || left.candidate.displayName.localeCompare(right.candidate.displayName) || left.candidate.id.localeCompare(right.candidate.id))
  return ranked
}
