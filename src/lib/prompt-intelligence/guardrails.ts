import type { PromptVariable, PromptWorkspaceTarget } from './types.ts'

export interface PassThroughDecision {
  passThrough: boolean
  reason: string | null
  category:
    | 'raw-mode'
    | 'url'
    | 'shell-command'
    | 'literal-code'
    | 'credential'
    | 'search-operator'
    | 'already-clear'
    | null
}

const URL_ONLY_RE = /^(?:https?:\/\/|www\.)\S+$/i

const SHELL_PREFIX_RE =
  /^(?:sudo\s+)?(?:git|npm|npx|pnpm|yarn|bun|docker|kubectl|curl|wget|ssh|scp|rsync|chmod|chown|ls|cd|cat|grep|rg|find|sed|awk|tail|head|ps|kill|mkdir|rm|mv|cp|tar|unzip|python3?|node|prisma|psql|redis-cli)\b/i

const CREDENTIAL_PATTERNS: readonly RegExp[] = [
  /\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{16,}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bAIza[0-9A-Za-z_-]{30,}\b/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
  /\b(?:password|passwd|api[_-]?key|secret[_-]?key|access[_-]?token)\s*[:=]\s*\S+/i,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
]

const SEARCH_OPERATOR_RE = /\b(?:site|filetype|inurl|intitle|ext):[^\s]+/i

const SIMPLE_GREETING_RE =
  /^(?:hi|hello|hey|thanks|thank you|ok|okay|yes|no|sure|good morning|good evening|namaste|shukriya|dhanyavaad)[!.,?]*$/i

function looksLikeLiteralCode(text: string): boolean {
  if (text.includes('```')) return true
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  if (lines.length < 2) return false
  const codeLineHits = lines.filter((line) =>
    /^(?:import\s+.+\s+from\s+|export\s+(?:default\s+|const\s+|function\s+|interface\s+|type\s+)|const\s+\w+\s*=|let\s+\w+\s*=|function\s+\w+\s*\(|class\s+\w+|def\s+\w+\s*\(|SELECT\s+.+\s+FROM\s+|<\w+[\s>]|[{}[\];]+$)/i.test(
      line,
    ),
  ).length
  return codeLineHits >= 2 && codeLineHits / lines.length >= 0.5
}

export function containsCredentialLikeText(text: string): boolean {
  return CREDENTIAL_PATTERNS.some((re) => re.test(text))
}

/**
 * Determines whether an input should bypass automatic expansion in `auto` mode.
 * Explicit manual tools (debug, compress, convert, design, motion, etc.) still run when invoked.
 */
export function evaluatePassThrough(
  rawPrompt: string,
  options: { rawMode?: boolean; autoMode?: boolean; workspace?: PromptWorkspaceTarget },
): PassThroughDecision {
  const trimmed = rawPrompt.trim()

  if (options.rawMode) {
    return {
      passThrough: true,
      reason: 'Raw mode is enabled; prompt is preserved verbatim.',
      category: 'raw-mode',
    }
  }

  if (containsCredentialLikeText(trimmed)) {
    return {
      passThrough: true,
      reason: 'Input appears to contain credentials or tokens; automatic expansion is blocked for security.',
      category: 'credential',
    }
  }

  if (!options.autoMode) {
    return { passThrough: false, reason: null, category: null }
  }

  if (URL_ONLY_RE.test(trimmed)) {
    return {
      passThrough: true,
      reason: 'Exact URL detected; passed through without modification.',
      category: 'url',
    }
  }

  if (SHELL_PREFIX_RE.test(trimmed) && !trimmed.includes('?')) {
    return {
      passThrough: true,
      reason: 'Shell command detected; preserved verbatim.',
      category: 'shell-command',
    }
  }

  if (looksLikeLiteralCode(trimmed)) {
    return {
      passThrough: true,
      reason: 'Literal code snippet detected; preserved verbatim.',
      category: 'literal-code',
    }
  }

  if (options.workspace === 'online-search' && SEARCH_OPERATOR_RE.test(trimmed)) {
    return {
      passThrough: true,
      reason: 'Structured search-engine query operators detected; preserved verbatim.',
      category: 'search-operator',
    }
  }

  if (SIMPLE_GREETING_RE.test(trimmed)) {
    return {
      passThrough: true,
      reason: 'Simple conversational turn; minimal pass-through avoids unnecessary latency.',
      category: 'already-clear',
    }
  }

  // Already-structured multi-section prompt: don't bloat it further in auto mode
  const hasExplicitStructure =
    /(?:^|\n)\s*(?:Role|Objective|Requirements|Constraints|Output Format|Context)\s*:/i.test(trimmed) ||
    /<(?:instructions|context|constraints|output_format)>/i.test(trimmed)
  if (hasExplicitStructure && trimmed.length >= 160) {
    return {
      passThrough: true,
      reason: 'Prompt already contains explicit structure and constraints; passed through directly.',
      category: 'already-clear',
    }
  }

  return { passThrough: false, reason: null, category: null }
}

const VARIABLE_TOKEN_RE = /\{\{\s*([a-zA-Z_][a-zA-Z0-9_-]{0,48})\s*\}\}/g

export function extractPromptVariables(template: string, existing: PromptVariable[] = []): PromptVariable[] {
  const existingMap = new Map(existing.map((v) => [v.name, v]))
  const found = new Map<string, PromptVariable>()

  for (const match of template.matchAll(VARIABLE_TOKEN_RE)) {
    const name = match[1]
    if (!name || found.has(name)) continue
    const prev = existingMap.get(name)
    found.set(
      name,
      prev ?? {
        name,
        defaultValue: '',
        description: `Value for ${name.replace(/[_-]+/g, ' ')}`,
        required: true,
        type: 'text',
      },
    )
  }

  return [...found.values()]
}

export interface InterpolationResult {
  rendered: string
  missingRequired: string[]
  appliedKeys: string[]
}

export function interpolatePromptVariables(
  template: string,
  variables: PromptVariable[],
  values: Record<string, string> = {},
): InterpolationResult {
  const varMeta = new Map(variables.map((v) => [v.name, v]))
  const missingRequired: string[] = []
  const appliedKeys = new Set<string>()

  const rendered = template.replace(VARIABLE_TOKEN_RE, (fullMatch, name: string) => {
    const meta = varMeta.get(name)
    const rawVal = values[name]
    const resolved = (rawVal !== undefined && rawVal.trim() !== '' ? rawVal : meta?.defaultValue ?? '').trim()

    if (!resolved) {
      if (meta?.required !== false && !missingRequired.includes(name)) {
        missingRequired.push(name)
      }
      return fullMatch
    }

    appliedKeys.add(name)
    return resolved
  })

  return {
    rendered,
    missingRequired,
    appliedKeys: [...appliedKeys],
  }
}
