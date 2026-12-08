import type { SourceCategory } from '@/lib/source-connectors'

export type QuestionIntelMode =
  | 'clarity'
  | 'specific'
  | 'expand'
  | 'technical'
  | 'academic'
  | 'comparative'
  | 'market'
  | 'historical'
  | 'critical'
  | 'fact-check'
  | 'follow-up'
  | 'full-plan'

export const QUESTION_INTEL_MODES: Array<{
  id: QuestionIntelMode
  label: string
  description: string
}> = [
  { id: 'clarity', label: 'Improve clarity', description: 'Sharpen ambiguous terms and intent' },
  { id: 'specific', label: 'Make more specific', description: 'Add scope, timeframe, and measurable criteria' },
  { id: 'expand', label: 'Expand scope', description: 'Broaden to adjacent drivers and second-order effects' },
  { id: 'technical', label: 'Technical', description: 'Architecture, benchmarks, failure modes, and trade-offs' },
  { id: 'academic', label: 'Academic', description: 'Peer-reviewed studies, methodology, and consensus' },
  { id: 'comparative', label: 'Comparative', description: 'Head-to-head criteria, strengths, and limitations' },
  { id: 'market', label: 'Market', description: 'Adoption, unit economics, competitors, and risks' },
  { id: 'historical', label: 'Historical', description: 'Origins, inflection points, and primary records' },
  { id: 'critical', label: 'Critical analysis', description: 'Assumptions, counter-evidence, and blind spots' },
  { id: 'fact-check', label: 'Fact-checking', description: 'Primary verification, provenance, and disputes' },
  { id: 'follow-up', label: 'Follow-up angles', description: 'Deepen next-step inquiry from initial context' },
  { id: 'full-plan', label: 'Complete plan', description: 'Full question, objectives, sources, and scope' },
]

export interface ScopeSuggestion {
  id: string
  label: string
  fromYear?: string
  toYear?: string
  includeDomains?: string
  categories?: SourceCategory[]
}

export interface QuestionBriefingPack {
  originalQuestion: string
  improvedQuestion: string
  meaningfulDifference: boolean
  noImprovementReason?: string
  mode: QuestionIntelMode
  recommendedAngle: string
  suggestedFormat: string
  evidenceRequirements: string
  subQuestions: string[]
  objectives: string[]
  recommendedSources: SourceCategory[]
  sourceRationale: string
  scopeSuggestions: ScopeSuggestion[]
  alternativeAngles: Array<{ label: string; mode: QuestionIntelMode; question: string }>
  provenance: 'ai' | 'deterministic'
}

export function isNearIdenticalQuestion(a: string, b: string): boolean {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/^(?:what is the|what is|how does|why is|explain|tell me about)\s+/i, '')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  const na = norm(a)
  const nb = norm(b)
  if (!na || !nb) return true
  if (na === nb) return true

  const wordsA = new Set(na.split(' '))
  const wordsB = new Set(nb.split(' '))
  let overlap = 0
  for (const w of wordsA) if (wordsB.has(w)) overlap++
  const union = new Set([...wordsA, ...wordsB]).size
  const jaccard = union > 0 ? overlap / union : 1
  return jaccard >= 0.8 && Math.abs(na.length - nb.length) < 20
}

function cleanSubject(raw: string): string {
  return raw
    .trim()
    .replace(/^(?:what is|how does|why is|compare|explain|tell me about|research)\s+/i, '')
    .replace(/[?.!]+$/, '')
    .trim() || raw.trim()
}

function inferDomainProfile(subject: string): {
  categories: SourceCategory[]
  rationale: string
  isTech: boolean
  isBio: boolean
  isPolicy: boolean
  isMarket: boolean
} {
  const lower = subject.toLowerCase()
  const isBio = /\b(clinical|trial|medical|drug|glp-1|protein|gene|health|cancer|vaccine|therapy|patient|pubmed|biolog)\b/.test(lower)
  const isTech = /\b(ai|llm|rag|quantum|encryption|rust|software|architecture|gpu|benchmark|database|browser|api|kubernetes|cloud|security|model)\b/.test(lower)
  const isPolicy = /\b(regulation|eu|policy|law|antitrust|privacy|gdpr|compliance|tariff|governance|climate|energy)\b/.test(lower)
  const isMarket = /\b(market|pricing|enterprise|revenue|adoption|competitor|startup|saas|industry|forecast|valuation)\b/.test(lower)

  if (isBio) {
    return {
      categories: ['biomedical', 'academic', 'preprints', 'web'],
      rationale: 'Prioritizes PubMed/PMC clinical records, peer-reviewed OpenAlex/Crossref studies, and preprints.',
      isTech,
      isBio,
      isPolicy,
      isMarket,
    }
  }
  if (isTech) {
    return {
      categories: ['academic', 'preprints', 'web', 'news'],
      rationale: 'Combines arXiv/OpenAlex research papers with current engineering documentation and industry news.',
      isTech,
      isBio,
      isPolicy,
      isMarket,
    }
  }
  if (isPolicy) {
    return {
      categories: ['web', 'news', 'academic', 'encyclopedia'],
      rationale: 'Balances official policy references, news reporting, and academic policy evaluations.',
      isTech,
      isBio,
      isPolicy,
      isMarket,
    }
  }
  if (isMarket) {
    return {
      categories: ['web', 'news', 'academic', 'knowledge-graph'],
      rationale: 'Focuses on industry reporting, market adoption data, and institutional analyses.',
      isTech,
      isBio,
      isPolicy,
      isMarket,
    }
  }
  return {
    categories: ['web', 'encyclopedia', 'academic', 'news'],
    rationale: 'Cross-checks general reference works, academic literature, and recent reporting.',
    isTech,
    isBio,
    isPolicy,
    isMarket,
  }
}

export function buildDeterministicBriefingPack(
  rawQuestion: string,
  mode: QuestionIntelMode = 'clarity',
): QuestionBriefingPack {
  const original = rawQuestion.trim()
  const subject = cleanSubject(original)
  const profile = inferDomainProfile(subject)
  const currentYear = String(new Date().getUTCFullYear())

  let improvedQuestion = ''
  let recommendedAngle = 'Evidence-backed analytical synthesis'
  let suggestedFormat = 'Structured research report with evidence table'
  let evidenceRequirements = 'Primary sources, measured outcomes, explicit limitations, and publication dates.'

  switch (mode) {
    case 'specific':
      improvedQuestion = `What measurable outcomes, key mechanisms, and empirical limitations have been documented for ${subject} between 2022 and ${currentYear}, and under what conditions do results vary?`
      recommendedAngle = 'Scoped empirical & outcome-driven investigation'
      suggestedFormat = 'Scoped brief with metrics & boundary conditions'
      break
    case 'expand':
      improvedQuestion = `How does ${subject} interact with adjacent technical, economic, and regulatory factors, and what second-order effects and long-term trade-offs are emerging?`
      recommendedAngle = 'Systems-level & cross-domain perspective'
      suggestedFormat = 'Multi-factor synthesis & ecosystem map'
      break
    case 'technical':
      improvedQuestion = `What are the core architectural mechanisms, performance benchmarks, failure modes, and operational trade-offs of ${subject} in production environments?`
      recommendedAngle = 'Technical architecture & engineering trade-off analysis'
      suggestedFormat = 'Technical implementation memo with benchmark table'
      evidenceRequirements = 'Benchmarks, reproducible specifications, system constraints, and failure analyses.'
      break
    case 'academic':
      improvedQuestion = `What does peer-reviewed and preprint literature establish regarding ${subject}, including study methodologies, effect sizes, replication status, and unresolved debates?`
      recommendedAngle = 'Scientific literature & methodology review'
      suggestedFormat = 'Academic synthesis with citation matrix'
      evidenceRequirements = 'Peer-reviewed studies, DOIs, sample sizes, and methodological caveats.'
      break
    case 'comparative':
      improvedQuestion = `How do leading approaches to ${subject} compare across accuracy, cost, scalability, operational complexity, and real-world reliability?`
      recommendedAngle = 'Structured head-to-head comparative evaluation'
      suggestedFormat = 'Decision matrix & comparative brief'
      break
    case 'market':
      improvedQuestion = `What is the current enterprise adoption, competitive landscape, unit economics, and regulatory risk profile shaping ${subject} from 2023 to ${currentYear}?`
      recommendedAngle = 'Market dynamics & strategic positioning'
      suggestedFormat = 'Market intelligence brief & competitive table'
      break
    case 'historical':
      improvedQuestion = `How did ${subject} originate and evolve across key inflection points, and which primary records explain why earlier approaches succeeded or failed?`
      recommendedAngle = 'Historical trajectory & inflection-point analysis'
      suggestedFormat = 'Chronological timeline & primary-source review'
      break
    case 'critical':
      improvedQuestion = `What are the strongest counter-arguments, methodological blind spots, hidden costs, and empirical failures challenging prevailing claims about ${subject}?`
      recommendedAngle = 'Red-team & falsification-focused inquiry'
      suggestedFormat = 'Critical risk memo & limitation audit'
      break
    case 'fact-check':
      improvedQuestion = `Which primary sources directly verify or contradict the central claims about ${subject}, and where do authoritative datasets disagree?`
      recommendedAngle = 'Primary-source verification & provenance audit'
      suggestedFormat = 'Claim-by-claim verification ledger'
      break
    case 'follow-up':
      improvedQuestion = `Given the baseline facts on ${subject}, what unresolved edge cases, implementation bottlenecks, and emerging developments require deeper primary investigation?`
      recommendedAngle = 'Second-order follow-up investigation'
      suggestedFormat = 'Targeted deep-dive brief'
      break
    case 'full-plan':
    case 'clarity':
    default:
      improvedQuestion = `How is ${subject} implemented or evolving today, what measurable benefits and limitations are supported by primary evidence, and how do leading approaches compare?`
      recommendedAngle = profile.isTech
        ? 'Technical & practical evidence synthesis'
        : profile.isBio
          ? 'Clinical & peer-reviewed evidence synthesis'
          : 'Balanced multi-source investigation'
      suggestedFormat = 'Executive summary, comparative table & cited findings'
      break
  }

  const meaningfulDifference = !isNearIdenticalQuestion(original, improvedQuestion)
  const noImprovementReason = meaningfulDifference
    ? undefined
    : 'Your question is already well-scoped and specific. Review the suggested sub-questions, sources, or scope filters below rather than rewriting the prompt.'

  const subQuestions = [
    `What primary benchmarks, datasets, or empirical studies define current knowledge on ${subject}?`,
    `Where do leading implementations or expert authorities disagree regarding ${subject}?`,
    `What are the measurable costs, failure modes, or operational limitations of ${subject}?`,
    `Which recent developments (2023–${currentYear}) materially change prior assumptions about ${subject}?`,
    `What criteria should practitioners use when evaluating or adopting ${subject}?`,
  ]

  const objectives = [
    `Establish verified baseline definitions and primary evidence for ${subject}`,
    `Compare leading approaches, trade-offs, and quantitative benchmarks`,
    `Identify documented limitations, risks, and conflicting findings`,
    `Synthesize practical decision criteria and open questions`,
  ]

  const scopeSuggestions: ScopeSuggestion[] = [
    {
      id: 'recent-window',
      label: `Focus on 2022–${currentYear}`,
      fromYear: '2022',
      toYear: currentYear,
    },
    {
      id: 'peer-reviewed',
      label: 'Prioritize peer-reviewed & preprints',
      categories: ['academic', 'biomedical', 'preprints'],
    },
    {
      id: 'authoritative-domains',
      label: 'Prefer institutional & docs domains',
      includeDomains: profile.isBio ? 'pubmed.ncbi.nlm.nih.gov, who.int, nejm.org' : 'arxiv.org, nist.gov, w3.org',
    },
  ]

  const alternativeAngles: QuestionBriefingPack['alternativeAngles'] = [
    {
      label: 'Comparative criteria',
      mode: 'comparative',
      question: `How do the top approaches to ${subject} compare on cost, reliability, and real-world trade-offs?`,
    },
    {
      label: 'Critical & limitations',
      mode: 'critical',
      question: `What empirical failures, hidden costs, and limitations challenge mainstream claims about ${subject}?`,
    },
    {
      label: 'Academic consensus',
      mode: 'academic',
      question: `What does peer-reviewed research establish about ${subject}, and where is evidence still inconclusive?`,
    },
  ]

  return {
    originalQuestion: original,
    improvedQuestion,
    meaningfulDifference,
    noImprovementReason,
    mode,
    recommendedAngle,
    suggestedFormat,
    evidenceRequirements,
    subQuestions,
    objectives,
    recommendedSources: profile.categories,
    sourceRationale: profile.rationale,
    scopeSuggestions,
    alternativeAngles,
    provenance: 'deterministic',
  }
}
