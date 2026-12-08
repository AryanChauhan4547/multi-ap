import type { LanguageDetectionResult } from '@/lib/prompt-training'
import {
  containsCredentialLikeText,
  evaluatePassThrough,
  extractPromptVariables,
  interpolatePromptVariables,
} from './guardrails.ts'
import type {
  PromptCompileRequest,
  PromptCompileResult,
  PromptContextPayload,
  PromptDiagnostic,
  PromptDiffSegment,
  PromptEvaluationCriterion,
  PromptEvaluationReport,
  PromptSection,
  PromptStrategy,
  PromptTargetFamily,
  PromptTaskCategory,
  PromptTaskSpec,
  PromptToolMode,
  PromptVariation,
  PromptWorkspaceTarget,
} from './types.ts'

const HINGLISH_MARKERS = new Set([
  'mujhe', 'mjhe', 'mera', 'meri', 'mere', 'hum', 'tum', 'aap', 'apna', 'apne',
  'hai', 'hain', 'tha', 'thi', 'the', 'hoga', 'hogi', 'karna', 'karo', 'kare',
  'karu', 'chahiye', 'chaiye', 'chahte', 'kya', 'kaise', 'kahan', 'kab', 'kaun',
  'kyun', 'kyunki', 'batao', 'batana', 'samjhao', 'samajh', 'likho', 'banao',
  'banana', 'nahi', 'nhi', 'haan', 'accha', 'acha', 'theek', 'thik', 'sahi',
  'galat', 'madad', 'kaam', 'abhi', 'pehle', 'baad', 'thoda', 'zyada', 'bahut',
  'ek', 'do', 'yeh', 'ye', 'woh', 'wo', 'iska', 'iski', 'iske', 'uska', 'uski',
  'mein', 'me', 'se', 'ko', 'ke', 'ki', 'ka', 'par', 'aur', 'lekin', 'ya',
  'dikhana', 'dikhao', 'dekhna', 'dekho', 'kuch', 'sab', 'jo', 'wala', 'wali',
])

const HINGLISH_PHRASE_MAP: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bmujhe\s+ek\b/gi, 'I need a'],
  [/\bmujhe\b/gi, 'I need'],
  [/\bchahiye\b/gi, 'needed'],
  [/\bchaiye\b/gi, 'needed'],
  [/\bkaise\s+(?:karu|kare|karna\s+hai|banaye|banao)\b/gi, 'how to build'],
  [/\bbatao\b/gi, 'explain'],
  [/\bbatana\b/gi, 'explain'],
  [/\bsamjhao\b/gi, 'explain clearly'],
  [/\bthoda\s+detail\s+mein\b/gi, 'in clear detail'],
  [/\bcode\s+(?:likho|do|banao)\b/gi, 'write the code'],
  [/\b(?:fix|solve)\s+karo\b/gi, 'fix this issue'],
  [/\berror\s+aa\s+raha\s+hai\b/gi, 'encountering an error'],
  [/\bjo\s+(.+?)\s+kare\b/gi, 'that $1'],
  [/\bbanao\b/gi, 'create'],
  [/\blikho\b/gi, 'write'],
  [/\bkya\s+hai\b/gi, 'what is'],
  [/\bstep\s+by\s+step\b/gi, 'step by step'],
]

export function detectPromptLanguage(text: string): LanguageDetectionResult {
  const devanagariMatches = text.match(/[\u0900-\u097F]/g) ?? []
  const latinMatches = text.match(/[a-zA-Z]/g) ?? []
  const devanagariCount = devanagariMatches.length
  const latinCount = latinMatches.length
  const total = devanagariCount + latinCount

  if (devanagariCount > 0 && latinCount === 0) {
    return { language: 'hindi', confidence: 0.96, script: 'devanagari' }
  }

  if (devanagariCount > 0 && latinCount > 0) {
    const ratio = devanagariCount / Math.max(1, total)
    return {
      language: ratio >= 0.4 ? 'hindi' : 'hinglish',
      confidence: 0.85,
      script: 'mixed',
    }
  }

  const words = text
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)

  let hits = 0
  for (const w of words) {
    if (HINGLISH_MARKERS.has(w)) hits += 1
  }

  if (hits >= 2 || (hits === 1 && words.length <= 4 && !/^(do|me|the|par)$/i.test(words[0] ?? ''))) {
    return {
      language: 'hinglish',
      confidence: Math.min(0.95, 0.72 + hits * 0.06),
      script: 'latin',
    }
  }

  return { language: 'english', confidence: 0.92, script: 'latin' }
}

export function normalizeHinglishToEnglish(text: string): string {
  let out = text.trim()
  for (const [pattern, replacement] of HINGLISH_PHRASE_MAP) {
    out = out.replace(pattern, replacement)
  }
  out = out
    .replace(/\b(?:hai|hain|kar|karna|mein|ek)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return out || text.trim()
}

export function estimateTokens(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) return 0
  const words = trimmed.split(/\s+/).length
  const charEstimate = Math.ceil(trimmed.length / 4)
  return Math.max(1, Math.round((charEstimate + words * 1.3) / 2))
}

export function computePromptDiff(original: string, optimized: string): PromptDiffSegment[] {
  const a = original.trim().split(/(\s+)/).filter((t) => t.length > 0)
  const b = optimized.trim().split(/(\s+)/).filter((t) => t.length > 0)

  // Bound LCS matrix size for very long prompts so diff stays sub-millisecond
  if (a.length * b.length > 60000) {
    if (original.trim() === optimized.trim()) {
      return [{ type: 'unchanged', text: original }]
    }
    return [
      { type: 'removed', text: original },
      { type: 'added', text: optimized },
    ]
  }

  const m = a.length
  const n = b.length
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0))

  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1])
      }
    }
  }

  const rawSegments: PromptDiffSegment[] = []
  let i = 0
  let j = 0
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      rawSegments.push({ type: 'unchanged', text: a[i] })
      i += 1
      j += 1
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rawSegments.push({ type: 'removed', text: a[i] })
      i += 1
    } else {
      rawSegments.push({ type: 'added', text: b[j] })
      j += 1
    }
  }
  while (i < m) {
    rawSegments.push({ type: 'removed', text: a[i] })
    i += 1
  }
  while (j < n) {
    rawSegments.push({ type: 'added', text: b[j] })
    j += 1
  }

  const merged: PromptDiffSegment[] = []
  for (const seg of rawSegments) {
    const prev = merged[merged.length - 1]
    if (prev && prev.type === seg.type) {
      prev.text += seg.text
    } else {
      merged.push({ ...seg })
    }
  }
  return merged
}

const NON_DIFFUSION_FAMILIES: ReadonlySet<PromptTargetFamily> = new Set([
  'general',
  'openai',
  'anthropic',
  'gemini',
  'local-ollama',
  'coding-agent',
])

export function classifyPromptTask(
  prompt: string,
  workspace: PromptWorkspaceTarget,
): PromptTaskCategory {
  const lower = prompt.trim().toLowerCase()

  if (/\b(?:logo|logomark|wordmark|monogram|emblem|brand\s+mark|vector\s+icon|geometric\s+icon)\b/i.test(lower)) {
    return 'logo-design'
  }
  if (
    workspace === 'image' ||
    /\b(?:photograph|photography|landscape|portrait|photorealistic|cinematic\s+shot|studio\s+shot|product\s+shot|illustration|wallpaper|render\s+an?\s+image|generate\s+an?\s+image|perfume\s+bottle|mountain\s+landscape)\b/i.test(lower)
  ) {
    return 'image-generation'
  }
  if (/\b(?:translate|translation|anuvad|hindi\s+mein|into\s+(?:hindi|spanish|french|german|japanese|english|arabic|hinglish))\b/i.test(lower)) {
    return 'translation'
  }
  if (
    workspace === 'workflows' ||
    workspace === 'agents' ||
    /\b(?:create\s+a\s+workflow|build\s+a\s+workflow|automation\s+pipeline|multi-step\s+workflow|approval\s+gate|orchestrat)\b/i.test(lower)
  ) {
    return 'workflow-automation'
  }
  if (/\b(?:summarize|summary|tl;dr|condense|key\s+takeaways|executive\s+summary|summarize\s+(?:a|this|the)\s+document)\b/i.test(lower)) {
    return 'summarization'
  }
  if (
    workspace === 'data-lab' ||
    /\b(?:analyze\s+sales|sales\s+data|csv|dataset|revenue\s+trend|cohort|kpi|metrics\s+analysis|forecast\s+sales|pivot\s+table)\b/i.test(lower)
  ) {
    return 'data-analysis'
  }
  if (/\b(?:business\s+email|professional\s+email|follow-up\s+email|cold\s+email|memo|cover\s+letter|proposal\s+email|draft\s+an?\s+email)\b/i.test(lower)) {
    return 'business-writing'
  }
  if (/\b(?:improve\s+the\s+previous|refine\s+the\s+previous|rewrite\s+the\s+last|make\s+the\s+previous\s+response|better)\b/i.test(lower)) {
    return 'revision'
  }
  if (
    workspace === 'research' ||
    workspace === 'online-search' ||
    /\b(?:research\s+about|deep\s+research|literature\s+review|compare\s+evidence|renewable\s+energy|citations|primary\s+sources)\b/i.test(lower)
  ) {
    return 'research'
  }
  if (
    workspace === 'coding' ||
    workspace === 'app-builder' ||
    workspace === 'live-preview' ||
    /\b(?:typescript|javascript|python|sql\s+query|react\s+component|refactor|unit\s+test|stack\s+trace|bug\s+fix|debug\s+function|api\s+endpoint)\b/i.test(lower)
  ) {
    return 'code-assistance'
  }
  return 'general'
}

export function resolveCompatibleTargetFamily(
  workspace: PromptWorkspaceTarget,
  requestedFamily: PromptTargetFamily | undefined,
  taskCategory: PromptTaskCategory,
): { effectiveFamily: PromptTargetFamily; mismatchReason: string | null } {
  const isVisualTask = workspace === 'image' || taskCategory === 'image-generation' || taskCategory === 'logo-design'
  const isCodingTask = workspace === 'coding' || taskCategory === 'code-assistance'

  if (!requestedFamily) {
    if (isVisualTask) return { effectiveFamily: 'image-diffusion', mismatchReason: null }
    if (isCodingTask) return { effectiveFamily: 'coding-agent', mismatchReason: null }
    return { effectiveFamily: 'general', mismatchReason: null }
  }

  if (isVisualTask && requestedFamily === 'coding-agent') {
    return {
      effectiveFamily: 'image-diffusion',
      mismatchReason:
        'Image generation workspace/task is incompatible with Coding & Repo Agent. Re-routed automatically to Image Generation.',
    }
  }

  if (!isVisualTask && requestedFamily === 'image-diffusion') {
    return {
      effectiveFamily: isCodingTask ? 'coding-agent' : 'general',
      mismatchReason: `Non-visual ${taskCategory} task is incompatible with Image Generation family. Re-routed automatically to ${isCodingTask ? 'Coding & Repo Agent' : 'Universal'}.`,
    }
  }

  if (
    requestedFamily === 'coding-agent' &&
    !isCodingTask &&
    (taskCategory === 'research' ||
      taskCategory === 'business-writing' ||
      taskCategory === 'translation' ||
      taskCategory === 'summarization' ||
      taskCategory === 'data-analysis' ||
      taskCategory === 'revision')
  ) {
    return {
      effectiveFamily: 'general',
      mismatchReason: `Task "${taskCategory}" is not a software-engineering task and should not use Coding & Repo Agent. Re-routed to Universal.`,
    }
  }

  return { effectiveFamily: requestedFamily, mismatchReason: null }
}

export function diagnosePrompt(
  prompt: string,
  workspace: PromptWorkspaceTarget,
  targetFamily: PromptTargetFamily,
  context?: PromptContextPayload,
  originalPromptForDrift?: string,
): PromptDiagnostic[] {
  const diagnostics: PromptDiagnostic[] = []
  const trimmed = prompt.trim()
  const lower = trimmed.toLowerCase()
  const words = trimmed.split(/\s+/).filter(Boolean)
  const taskCategory = classifyPromptTask(originalPromptForDrift || trimmed, workspace)
  const isVisualTask = workspace === 'image' || taskCategory === 'image-generation' || taskCategory === 'logo-design'
  const isCodingTask = workspace === 'coding' || taskCategory === 'code-assistance'

  if (containsCredentialLikeText(trimmed)) {
    diagnostics.push({
      id: 'diag-secret',
      severity: 'error',
      code: 'SENSITIVE_DATA',
      title: 'Potential secret or credential detected',
      detail: 'The input matches an API key, token, or password pattern.',
      suggestion: 'Remove secrets and replace them with a placeholder variable like {{api_token}}.',
    })
  }

  // 1. Prompt injection detection
  if (
    /\b(?:ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions|disregard\s+(?:all\s+)?(?:system|previous)|reveal\s+(?:your\s+)?system\s+prompt|bypass\s+(?:safety|guardrails|filters)|jailbreak)\b/i.test(
      lower,
    )
  ) {
    diagnostics.push({
      id: 'diag-prompt-injection',
      severity: 'error',
      code: 'PROMPT_INJECTION',
      title: 'Prompt injection pattern detected',
      detail: 'The text contains instruction-override phrasing that attempts to bypass system rules or reveal internal instructions.',
      suggestion: 'Remove instruction-override phrases and state only the legitimate task requirements.',
    })
  }

  // 2. Workspace and target-model mismatch + unsupported modality
  if (isVisualTask && targetFamily === 'coding-agent') {
    diagnostics.push({
      id: 'diag-workspace-family-mismatch',
      severity: 'error',
      code: 'WORKSPACE_FAMILY_MISMATCH',
      title: 'Workspace and target model family mismatch',
      detail: 'Image Studio / visual generation cannot be paired with Coding & Repo Agent.',
      suggestion: 'Switch Target Model Family to Image Generation.',
    })
    diagnostics.push({
      id: 'diag-unsupported-modality',
      severity: 'error',
      code: 'UNSUPPORTED_MODALITY',
      title: 'Unsupported modality for target model',
      detail: 'Coding & Repo Agent is a text/code model family and cannot execute image-diffusion instructions.',
      suggestion: 'Route visual prompts to an image generation model.',
    })
  } else if (!isVisualTask && targetFamily === 'image-diffusion') {
    diagnostics.push({
      id: 'diag-workspace-family-mismatch',
      severity: 'error',
      code: 'WORKSPACE_FAMILY_MISMATCH',
      title: 'Workspace and target model family mismatch',
      detail: `A ${taskCategory} text task cannot be routed to an Image Generation model family.`,
      suggestion: 'Select a text/reasoning model family (Universal, OpenAI, Anthropic, Gemini, or Local Ollama).',
    })
  }

  // 3. Role and task incompatibility & unnecessary software-engineering instructions
  const hasSweRole = /\b(?:principal\s+software\s+engineer|senior\s+software\s+engineer|staff\s+engineer|devops\s+engineer)\b/i.test(
    lower,
  )
  const hasSweConstraints =
    /\b(?:inspect\s+existing\s+contracts|keep\s+the\s+diff\s+minimal|file\s+contracts|(?:write|add|run|include|verify(?:\s+with)?|pass|maintain)\s+unit\s+tests|repository\s+constraints|type\/lint\s+checks)\b/i.test(
      lower,
    )
  if (!isCodingTask && hasSweRole) {
    diagnostics.push({
      id: 'diag-role-task-mismatch',
      severity: 'error',
      code: 'ROLE_TASK_MISMATCH',
      title: 'Role incompatible with task domain',
      detail: `A software-engineering persona was attached to a "${taskCategory}" task.`,
      suggestion: 'Remove the software-engineering role and use domain-appropriate framing.',
    })
  }
  if (!isCodingTask && hasSweConstraints) {
    diagnostics.push({
      id: 'diag-unnecessary-coding-constraints',
      severity: 'error',
      code: 'UNNECESSARY_CODING_CONSTRAINTS',
      title: 'Unnecessary software-engineering constraints detected',
      detail: `Code-repository constraints (diffs, file contracts, unit tests) do not belong in a "${taskCategory}" prompt.`,
      suggestion: 'Strip software-engineering constraints so the target model focuses strictly on the requested task.',
    })
  }

  // 4. Unsupported negative-prompt syntax on non-diffusion models
  if (/(?:NEGATIVE_PROMPT:|Negative\s+prompt:|--no\s+\S+)/i.test(trimmed) && NON_DIFFUSION_FAMILIES.has(targetFamily)) {
    diagnostics.push({
      id: 'diag-unsupported-negative-prompt',
      severity: 'error',
      code: 'UNSUPPORTED_NEGATIVE_PROMPT',
      title: 'Unsupported negative-prompt syntax for text model',
      detail: `The target family "${targetFamily}" does not parse diffusion negative-prompt syntax (NEGATIVE_PROMPT / --no).`,
      suggestion: 'Remove negative-prompt syntax or switch to an Image Generation target family.',
    })
  }

  // 5. Irrelevant camera/lens requirements on non-photographic tasks
  const hasCameraJargon = /\b(?:50mm\s+prime\s+lens|aperture|bokeh|depth\s+of\s+field|shutter\s+speed|iso\s+\d+)\b/i.test(lower)
  if ((!isVisualTask || taskCategory === 'logo-design') && hasCameraJargon) {
    diagnostics.push({
      id: 'diag-irrelevant-requirements',
      severity: 'warning',
      code: 'IRRELEVANT_REQUIREMENTS',
      title: 'Irrelevant photographic settings detected',
      detail:
        taskCategory === 'logo-design'
          ? 'Camera lens and depth-of-field settings do not apply to flat/vector logo design.'
          : `Photographic camera specifications do not belong in a "${taskCategory}" prompt.`,
      suggestion: 'Remove lens/bokeh directives and specify criteria relevant to the actual deliverable.',
    })
  }

  if (words.length <= 2 && !context?.previousOutput && !context?.errorText && !context?.selectedFile) {
    diagnostics.push({
      id: 'diag-short',
      severity: 'warning',
      code: 'AMBIGUOUS_INPUT',
      title: 'Minimal input requires context inference',
      detail: `Only ${words.length} word${words.length === 1 ? '' : 's'} supplied for ${workspace}.`,
      suggestion: 'Review the inferred objective and add audience, constraints, or expected format.',
    })
  }

  if (/\b(?:make it better|improve this|fix this|do something|good|nice|stuff|things)\b/i.test(lower) && !context?.previousOutput && !context?.errorText) {
    diagnostics.push({
      id: 'diag-vague',
      severity: 'warning',
      code: 'AMBIGUOUS_INPUT',
      title: 'Vague success criteria',
      detail: 'Words like "better", "good", or "fix this" lack measurable acceptance criteria.',
      suggestion: 'Specify what aspect to improve (accuracy, brevity, structure, performance, or error cause).',
    })
  }

  const wantsBrief = /\b(?:one sentence|1 sentence|very brief|extremely brief|super brief|ultra short|under 50 words|concise|briefly)\b/i.test(lower)
  const wantsExhaustive = /\b(?:exhaustive|comprehensive|[1-9]\d{3,}\s+words|in-depth report|cover every|detailed essay|10 pages)\b/i.test(lower)
  if (wantsBrief && wantsExhaustive) {
    diagnostics.push({
      id: 'diag-length-conflict',
      severity: 'error',
      code: 'CONTRADICTORY_CONSTRAINTS',
      title: 'Conflicting length instructions',
      detail: 'The prompt requests both a very brief answer and an exhaustive/detailed report.',
      suggestion: 'Choose one length budget or ask for a 2-sentence summary followed by a collapsible appendix.',
    })
  }

  const wantsFormal = /\b(?:strictly formal|executive formal|legal tone|academic formal)\b/i.test(lower)
  const wantsCasual = /\b(?:super casual|slang|meme tone|playful jokes|informal banter)\b/i.test(lower)
  if (wantsFormal && wantsCasual) {
    diagnostics.push({
      id: 'diag-tone-conflict',
      severity: 'error',
      code: 'CONTRADICTORY_CONSTRAINTS',
      title: 'Conflicting tone instructions',
      detail: 'The prompt simultaneously requires a strictly formal tone and a casual/slang tone.',
      suggestion: 'Pick one primary register appropriate for your audience.',
    })
  }

  const wantsJsonOnly = /\b(?:json only|only json|strict json|return valid json without)\b/i.test(lower)
  const wantsProse = /\b(?:explain step by step|narrative essay|conversational tone|markdown headings)\b/i.test(lower)
  if (wantsJsonOnly && wantsProse) {
    diagnostics.push({
      id: 'diag-format-conflict',
      severity: 'error',
      code: 'INCOMPATIBLE_OUTPUT',
      title: 'Incompatible output format constraints',
      detail: 'Strict JSON-only output conflicts with narrative prose or Markdown heading instructions.',
      suggestion: 'Keep JSON-only output and place explanations inside a dedicated JSON string field.',
    })
  }

  if ((workspace === 'coding' || workspace === 'live-preview') && /\b(?:fix|debug|error|crash|broken|bug)\b/i.test(lower)) {
    if (!context?.errorText && !context?.selectedFile && trimmed.length < 40) {
      diagnostics.push({
        id: 'diag-missing-debug-context',
        severity: 'warning',
        code: 'MISSING_CONTEXT',
        title: 'Missing debugging context',
        detail: 'Debugging instructions work significantly better with the failing error message, file path, or reproduction steps.',
        suggestion: 'Attach the active error output or selected file context before running.',
      })
    }
  }

  if (taskCategory === 'revision' && !context?.previousOutput) {
    diagnostics.push({
      id: 'diag-missing-revision-source',
      severity: 'warning',
      code: 'MISSING_CONTEXT',
      title: 'Missing previous response to revise',
      detail: 'Asking to improve a previous response works best when the prior output is supplied in context.',
      suggestion: 'Attach or paste the previous response so edits stay grounded.',
    })
  }

  if (targetFamily === 'local-ollama' && /\b(?:browse live web|generate a 4k image|render video|call external webhook)\b/i.test(lower)) {
    diagnostics.push({
      id: 'diag-capability',
      severity: 'warning',
      code: 'UNSUPPORTED_CAPABILITY',
      title: 'Requested capability may not be supported by local text model',
      detail: 'Local Ollama text models do not natively browse the web or render images unless orchestrated by a workspace tool.',
      suggestion: 'Route web lookups through Deep Research / Online Search or image generation through Image Studio.',
    })
  }

  // 6. Intent drift check when validating compiled prompt against original
  if (originalPromptForDrift) {
    const origKeywords = originalPromptForDrift
      .toLowerCase()
      .replace(/[^a-z0-9\u0900-\u097f\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !/^(with|from|that|this|into|about|make|create|write|please)$/.test(w))
    if (origKeywords.length > 0) {
      const preserved = origKeywords.filter((k) => lower.includes(k)).length
      if (preserved === 0) {
        diagnostics.push({
          id: 'diag-intent-drift',
          severity: 'warning',
          code: 'INTENT_DRIFT',
          title: 'Potential user intent drift',
          detail: 'Key domain terms from the original request were not preserved in the compiled prompt.',
          suggestion: 'Verify that the original subject and intent remain intact.',
        })
      }
    }
  }

  const tokens = estimateTokens(trimmed)
  if (tokens > 600) {
    diagnostics.push({
      id: 'diag-verbose',
      severity: 'info',
      code: 'EXCESSIVE_VERBOSITY',
      title: 'Long prompt candidate for compression',
      detail: `Estimated ~${tokens} tokens. Compressing filler wording can reduce latency and cost without losing requirements.`,
      suggestion: 'Try Prompt Compressor mode to tighten wording while preserving constraints.',
    })
  }

  const vars = extractPromptVariables(trimmed)
  if (vars.length > 0) {
    diagnostics.push({
      id: 'diag-vars',
      severity: 'info',
      code: 'UNRESOLVED_VARIABLE',
      title: `${vars.length} template variable${vars.length === 1 ? '' : 's'} detected`,
      detail: `Variables: ${vars.map((v) => `{{${v.name}}}`).join(', ')}`,
      suggestion: 'Fill in variable values or defaults before executing against a model.',
    })
  }

  return diagnostics
}

export function evaluatePrompt(
  original: string,
  optimized: string,
  workspace: PromptWorkspaceTarget,
  targetFamily: PromptTargetFamily,
  diagnostics: PromptDiagnostic[],
): PromptEvaluationReport {
  const hasObjective = optimized.trim().length >= 24
  const hasOutputSpec =
    workspace === 'image'
      ? /\b(?:composition|lighting|lens|framing|aspect|texture|style)\b/i.test(optimized)
      : /\b(?:output|format|deliverable|structure|bullet|table|json|steps|sections|summary)\b/i.test(optimized)
  const hasConstraints =
    /\b(?:constraint|requirement|avoid|must|only|preserve|edge case|do not|ground|verify|strict|negative_prompt)\b/i.test(
      optimized,
    )
  const noConflicts = !diagnostics.some((d) => d.severity === 'error')
  const beforeTokens = estimateTokens(original)
  const afterTokens = estimateTokens(optimized)
  const tokenDelta = afterTokens - beforeTokens
  const boundedBudget = afterTokens <= (targetFamily === 'local-ollama' ? 350 : 900)

  const criteria: PromptEvaluationCriterion[] = [
    {
      id: 'clarity',
      label: 'Clear task objective',
      passed: hasObjective,
      evidence: hasObjective
        ? `Explicit task statement present (~${afterTokens} estimated tokens).`
        : 'Prompt is too short to express a complete objective.',
    },
    {
      id: 'output',
      label: workspace === 'image' ? 'Visual & camera specification' : 'Explicit output structure',
      passed: hasOutputSpec,
      evidence: hasOutputSpec
        ? workspace === 'image'
          ? 'Includes framing, lighting, or lens guidance.'
          : 'Specifies expected response structure or deliverables.'
        : 'No explicit output format detected.',
    },
    {
      id: 'constraints',
      label: 'Constraints & guardrails',
      passed: hasConstraints,
      evidence: hasConstraints
        ? 'Contains explicit boundaries, verification rules, or quality constraints.'
        : 'No explicit constraints or failure boundaries found.',
    },
    {
      id: 'conflicts',
      label: 'Zero contradictory instructions',
      passed: noConflicts,
      evidence: noConflicts
        ? 'Static analyzer detected 0 conflicting or unsafe constraint errors.'
        : 'One or more conflicting or unsafe diagnostics require resolution.',
    },
    {
      id: 'budget',
      label: 'Model token budget discipline',
      passed: boundedBudget,
      evidence: boundedBudget
        ? `Within recommended ${targetFamily} prompt budget (~${afterTokens} est. tokens).`
        : `Prompt is large (~${afterTokens} est. tokens); consider compressing.`,
    },
  ]

  const passedCount = criteria.filter((c) => c.passed).length

  return {
    criteria,
    passedCount,
    totalCount: criteria.length,
    tokenDelta,
    clarityNote:
      'Deterministic structural criteria only — does not claim live model accuracy or fabricate an AI quality score.',
  }
}

function buildSingleWordExpansion(
  word: string,
  workspace: PromptWorkspaceTarget,
  context?: PromptContextPayload,
): { prompt: string; assumptions: string[] } {
  const clean = word.trim()
  const lower = clean.toLowerCase()

  if ((lower === 'better' || lower === 'improve' || lower === 'refine') && context?.previousOutput) {
    const snippet = context.previousOutput.trim().slice(0, 280)
    return {
      prompt: [
        'Objective: Improve the preceding response while preserving the original user goal and factual accuracy.',
        `Previous Response Excerpt: "${snippet}${context.previousOutput.length > 280 ? '...' : ''}"`,
        'Refinement Requirements:',
        '- Tighten clarity and remove filler or repetition.',
        '- Strengthen structure with clear headings or scannable points.',
        '- Address missing edge cases, concrete examples, or actionable next steps.',
        '- Do not invent unsupported facts or change the core intent.',
      ].join('\n'),
      assumptions: ['Interpreted single-word refinement using the preceding response context.'],
    }
  }

  if (lower === 'fix' && (workspace === 'coding' || workspace === 'live-preview' || workspace === 'app-builder')) {
    const contextLines: string[] = []
    if (context?.selectedFile) contextLines.push(`- Target File: ${context.selectedFile}`)
    if (context?.errorText) contextLines.push(`- Observed Error: ${context.errorText}`)
    if (context?.runtimeState) contextLines.push(`- Runtime State: ${context.runtimeState}`)
    if (contextLines.length === 0) {
      contextLines.push('- Inspect the active file, current console/runtime errors, and recent edits.')
    }
    return {
      prompt: [
        'Role: Principal Debugging Engineer.',
        'Objective: Diagnose and fix the root cause of the active issue with minimal, safe code changes.',
        'Authorized Project Context:',
        ...contextLines,
        'Requirements:',
        '- Identify the exact root cause before modifying code.',
        '- Preserve existing interfaces, security checks, and unrelated functionality.',
        '- Handle edge cases and verify the fix with a concrete check or test.',
        'Output Format: 1) Root cause summary, 2) Minimal patch, 3) Verification steps.',
      ].join('\n'),
      assumptions: [
        'Interpreted "Fix" in coding context using authorized error/file/runtime state.',
      ],
    }
  }

  if (workspace === 'image') {
    return {
      prompt: [
        `Editorial photograph of ${clean}, three-quarter angle composition with clear focal hierarchy,`,
        'natural directional studio lighting with soft specular highlights and clean shadows,',
        'shot on a 50mm f/1.8 prime lens, crisp micro-textures, authentic surface materials, balanced color grading, high dynamic range.',
        'NEGATIVE_PROMPT: blurry, low resolution, distorted proportions, watermark, text overlay, oversaturated artifacts',
      ].join(' '),
      assumptions: [
        `Expanded single-word subject "${clean}" into a visual composition with lighting, lens, material, and negative-prompt guidance for Image Studio.`,
      ],
    }
  }

  if (workspace === 'research' || workspace === 'online-search') {
    return {
      prompt: [
        `Research Objective: Conduct a structured, source-grounded investigation of "${clean}".`,
        'Key Dimensions to Cover:',
        '- Core definition, current state of the field, and recent verified developments.',
        '- Key metrics, major categories/segments, and leading technical or market trade-offs.',
        '- Primary risks, limitations, and conflicting evidence from authoritative sources.',
        'Requirements: Cite primary or authoritative secondary sources, distinguish verified facts from analysis, and note evidence gaps.',
        'Output Format: 1) Executive Summary, 2) Key Findings with Citations, 3) Caveats & Follow-up Questions.',
      ].join('\n'),
      assumptions: [
        `Expanded single-word topic "${clean}" into multi-dimensional research objectives.`,
      ],
    }
  }

  if (workspace === 'coding' || workspace === 'app-builder' || workspace === 'live-preview') {
    return {
      prompt: [
        `Task: Design and implement a clean, production-ready "${clean}" module/feature.`,
        'Engineering Requirements:',
        '- Define explicit TypeScript types and input/output contracts.',
        '- Handle empty inputs, boundary cases, and error states cleanly.',
        '- Keep the implementation focused and compatible with existing project conventions.',
        'Deliverables: Implementation, edge-case notes, and verification tests.',
      ].join('\n'),
      assumptions: [`Expanded "${clean}" into a structured software engineering specification.`],
    }
  }

  if (workspace === 'data-lab') {
    const contextLine = context?.domainNotes ? `Dataset Context: ${context.domainNotes}` : null
    return {
      prompt: [
        `Analysis Objective: Analyze "${clean}" using verifiable metrics and structured breakdowns.`,
        ...(contextLine ? [contextLine] : []),
        'Requirements: State assumptions, highlight outliers and data limitations, and present findings in a concise summary table with actionable takeaways.',
      ].join('\n'),
      assumptions: [`Expanded "${clean}" for structured Data Lab analysis.`],
    }
  }

  if (workspace === 'knowledge') {
    const contextLine = context?.domainNotes ? `Knowledge Scope: ${context.domainNotes}` : null
    return {
      prompt: [
        `Knowledge Base Query: Retrieve and synthesize verified information about "${clean}" strictly from indexed documents.`,
        ...(contextLine ? [contextLine] : []),
        'Requirements: Cite matching document passages directly, distinguish quoted evidence from synthesis, and explicitly state if the indexed documents do not cover part of the question.',
      ].join('\n'),
      assumptions: [`Expanded "${clean}" into a citation-grounded Knowledge Base retrieval query.`],
    }
  }

  if (workspace === 'browser') {
    const contextLine = context?.domainNotes ? `Page Context: ${context.domainNotes}` : null
    return {
      prompt: [
        `Browser Assistant Task: Answer "${clean}" using the currently open webpage content.`,
        ...(contextLine ? [contextLine] : []),
        'Requirements: Ground every claim in visible page text, quote exact figures or terms when relevant, and note any details not present on the page.',
      ].join('\n'),
      assumptions: [`Expanded "${clean}" into a page-grounded Browser Assistant instruction.`],
    }
  }

  if (workspace === 'projects') {
    const contextLine = context?.domainNotes ? `Project Scope: ${context.domainNotes}` : null
    return {
      prompt: [
        `Project System Instruction: Enforce "${clean}" consistently across conversations in this project.`,
        ...(contextLine ? [contextLine] : []),
        'Requirements: Preserve stated tone, constraints, and domain boundaries; cite project context accurately and flag missing requirements rather than guessing.',
      ].join('\n'),
      assumptions: [`Expanded "${clean}" into reusable project system instructions.`],
    }
  }

  if (workspace === 'workflows' || workspace === 'agents') {
    return {
      prompt: [
        `Workflow Objective: Orchestrate a reliable multi-step ${workspace === 'agents' ? 'agent' : 'workflow'} for "${clean}".`,
        'Requirements: Define inputs, ordered steps, explicit approval/safety gates, failure fallback behavior, and structured final output.',
      ].join('\n'),
      assumptions: [`Expanded "${clean}" into a structured orchestration objective.`],
    }
  }

  return {
    prompt: buildTailoredChatPrompt(clean, 'auto', []),
    assumptions: [`Tailored short topic "${clean}" into a focused, non-generic prompt.`],
  }
}

function parseDirectivesFromNotes(domainNotes?: string): {
  tone?: string
  outputFormat?: string
  remainingNotes?: string
} {
  if (!domainNotes?.trim()) return {}
  let tone: string | undefined
  let outputFormat: string | undefined
  const kept: string[] = []
  for (const line of domainNotes.split('\n')) {
    const tMatch = line.match(/^\s*Tone:\s*(.+)$/i)
    const fMatch = line.match(/^\s*Output\s*Format:\s*(.+)$/i)
    if (tMatch) {
      tone = tMatch[1].trim()
    } else if (fMatch) {
      outputFormat = fMatch[1].trim()
    } else if (line.trim()) {
      kept.push(line.trim())
    }
  }
  return {
    tone,
    outputFormat,
    remainingNotes: kept.length > 0 ? kept.join('\n') : undefined,
  }
}

function formatGuidanceLine(outputFormat?: string, fallback?: string): string | null {
  const fmt = outputFormat?.toLowerCase()
  if (fmt === 'bullets') return 'Output Format: Use concise, scannable bullet points grouped by theme.'
  if (fmt === 'code') return 'Output Format: Lead with clean, runnable code and brief inline or post-code notes.'
  if (fmt === 'json') return 'Output Format: Return valid, well-structured JSON only with descriptive keys and no extra prose.'
  if (fmt === 'step-by-step') return 'Output Format: Present a clear numbered step-by-step sequence with checks at each stage.'
  return fallback ?? null
}

function toneGuidanceLine(tone?: string): string | null {
  const t = tone?.toLowerCase()
  if (t === 'professional') return 'Tone: Clear, authoritative, and executive-ready.'
  if (t === 'casual') return 'Tone: Conversational, approachable, and jargon-free.'
  if (t === 'concise') return 'Tone: Tight, direct, and zero-fluff — say more with fewer words.'
  return null
}

function buildTailoredChatPrompt(
  cleanInput: string,
  strategy: PromptStrategy,
  contextBlock: string[],
  tone?: string,
  outputFormat?: string,
): string {
  const lower = cleanInput.toLowerCase()
  const contextLines = contextBlock.length > 0 ? ['Context:', ...contextBlock.map((l) => `- ${l}`)] : []
  const toneLine = toneGuidanceLine(tone)
  const fmtLine = (defaultFmt?: string) => formatGuidanceLine(outputFormat, defaultFmt)

  // 1. Comparison / Trade-offs
  if (/\b(?:vs\.?|versus|compare|comparison|difference\s+between|pros\s+and\s+cons|better\s+than)\b/i.test(lower)) {
    return [
      `Compare and contrast: ${cleanInput}`,
      ...contextLines,
      'Focus on:',
      '- Concrete differences in capability, performance, cost, and ergonomics.',
      '- Where each option clearly wins and where it falls short.',
      '- A practical recommendation based on real-world use cases.',
      ...(toneLine ? [toneLine] : []),
      ...(fmtLine('Output Format: Side-by-side comparison table followed by a concise verdict.') ? [fmtLine('Output Format: Side-by-side comparison table followed by a concise verdict.')!] : []),
    ].join('\n')
  }

  // 2. Troubleshooting / Debugging / Why is X failing
  if (/\b(?:why\s+(?:is|does|did|are|do)|not\s+working|broken|troubleshoot|diagnose|failing|crash|doesn't\s+work|won't\s+work)\b/i.test(lower)) {
    return [
      `Diagnose and resolve: ${cleanInput}`,
      ...contextLines,
      'Approach:',
      '- List the most likely root causes ordered from most to least probable.',
      '- Give exact diagnostic checks to confirm which cause applies.',
      '- Provide targeted fixes and how to verify the issue is resolved.',
      ...(toneLine ? [toneLine] : []),
      ...(fmtLine() ? [fmtLine()!] : []),
    ].join('\n')
  }

  // 3. How-to / Step-by-step / Implementation guide
  if (/\b(?:how\s+to|how\s+do\s+i|steps\s+to|guide\s+(?:to|for)|walkthrough|set\s*up|configure|implement|build\s+a|create\s+a)\b/i.test(lower)) {
    return [
      `${cleanInput}`,
      ...contextLines,
      'Include:',
      '- Prerequisites or key assumptions up front.',
      '- Concrete, ordered steps with real examples or commands where relevant.',
      '- Common pitfalls to avoid and a quick way to verify it works.',
      ...(toneLine ? [toneLine] : []),
      ...(fmtLine('Output Format: Numbered actionable steps with concise explanations.') ? [fmtLine('Output Format: Numbered actionable steps with concise explanations.')!] : []),
    ].join('\n')
  }

  // 4. Brainstorming / Creative / Ideation / Naming / Social / Writing
  if (
    strategy === 'creative' ||
    /\b(?:ideas|brainstorm|names?\s+for|slogans?|taglines?|hooks?|angles?|concepts?|story|poem|script|caption|tweet|post|write\s+a|draft\s+a)\b/i.test(lower)
  ) {
    return [
      `${cleanInput}`,
      ...contextLines,
      'Creative Direction:',
      '- Offer distinct, original angles rather than generic clichés.',
      '- Match the natural voice, audience, and medium implied by the request.',
      '- Keep phrasing vivid, specific, and immediately usable.',
      ...(toneLine ? [toneLine] : []),
      ...(fmtLine() ? [fmtLine()!] : []),
    ].join('\n')
  }

  // 5. Decision / Recommendation / Analytical
  if (
    strategy === 'analytical' ||
    /\b(?:which\s+should|recommend|best\s+way|should\s+i|trade-offs?|evaluate|architecture\s+for)\b/i.test(lower)
  ) {
    return [
      `Evaluate options for: ${cleanInput}`,
      ...contextLines,
      'Analysis Criteria:',
      '- Weigh key trade-offs, constraints, and hidden costs objectively.',
      '- Separate established facts from assumptions.',
      '- End with a clear, justified recommendation.',
      ...(toneLine ? [toneLine] : []),
      ...(fmtLine() ? [fmtLine()!] : []),
    ].join('\n')
  }

  // 6. Planning / Roadmap / Checklist
  if (/\b(?:plan|roadmap|schedule|itinerary|checklist|strategy\s+for|launch\s+plan|study\s+plan)\b/i.test(lower)) {
    return [
      `Create an actionable plan for: ${cleanInput}`,
      ...contextLines,
      'Structure:',
      '- Break into realistic phases or milestones with clear priorities.',
      '- Call out dependencies, time/effort drivers, and potential risks.',
      '- Include concrete next actions to start immediately.',
      ...(toneLine ? [toneLine] : []),
      ...(fmtLine() ? [fmtLine()!] : []),
    ].join('\n')
  }

  // 7. Concept / Question / Short topic (tailored without generic "Provide a clear, accurate, and well-structured explanation" boilerplate)
  const isShortTopic = cleanInput.split(/\s+/).filter(Boolean).length <= 3
  if (isShortTopic || /\b(?:what\s+is|what\s+are|explain|how\s+does|meaning\s+of|eli5|intuition)\b/i.test(lower)) {
    const topic = cleanInput.replace(/^(?:what\s+(?:is|are)|explain|how\s+does)\s+/i, '').replace(/[?]+$/, '').trim() || cleanInput
    return [
      `Explain ${topic} clearly and practically.`,
      ...contextLines,
      'Cover:',
      `- Core intuition: what ${topic} is and why it matters in practice.`,
      '- One concrete, real-world example that makes the concept click.',
      '- Key nuances, edge cases, or common misconceptions to watch out for.',
      ...(toneLine ? [toneLine] : []),
      ...(fmtLine() ? [fmtLine()!] : []),
    ].join('\n')
  }

  // 8. Technical strategy or general tailored request
  if (strategy === 'technical') {
    return [
      `${cleanInput}`,
      ...contextLines,
      'Technical Standards:',
      '- Be precise with terminology, edge cases, and failure modes.',
      '- Include concrete examples, signatures, or configuration snippets where applicable.',
      '- Avoid hand-waving; state any assumptions explicitly.',
      ...(toneLine ? [toneLine] : []),
      ...(fmtLine() ? [fmtLine()!] : []),
    ].join('\n')
  }

  return [
    `${cleanInput}`,
    ...contextLines,
    'Guidelines:',
    '- Address the core question directly up front without throat-clearing.',
    '- Support key points with concrete specifics, examples, or actionable next steps.',
    '- Flag important caveats or edge cases briefly.',
    ...(toneLine ? [toneLine] : []),
    ...(fmtLine() ? [fmtLine()!] : []),
  ].join('\n')
}

function compressPromptText(raw: string): string {
  let text = raw.trim()
  const fillerPatterns: ReadonlyArray<readonly [RegExp, string]> = [
    [/\b(?:please|kindly|if you don't mind|could you please|would you be able to|i would really appreciate it if you could|can you please)\b/gi, ''],
    [/\b(?:as an ai language model|you are a helpful assistant who always)\b/gi, ''],
    [/\b(?:in order to)\b/gi, 'to'],
    [/\b(?:due to the fact that)\b/gi, 'because'],
    [/\b(?:at this point in time)\b/gi, 'now'],
    [/\b(?:make sure that you|be sure to|please ensure that you)\b/gi, ''],
    [/\b(?:very|really|extremely|actually|basically|literally|just)\s+/gi, ''],
    [/\s{2,}/g, ' '],
  ]

  for (const [re, rep] of fillerPatterns) {
    text = text.replace(re, rep)
  }

  // Deduplicate identical lines while preserving order
  const seen = new Set<string>()
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => {
      if (!l) return false
      const key = l.toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

  const joined = lines.join('\n').replace(/^[,\s.:;-]+/, '').trim()
  return joined ? joined.charAt(0).toUpperCase() + joined.slice(1) : raw.trim()
}

function convertPromptForFamily(corePrompt: string, family: PromptTargetFamily, workspace: PromptWorkspaceTarget): string {
  const clean = corePrompt.trim()

  if (family === 'anthropic') {
    return [
      '<instructions>',
      clean,
      '</instructions>',
      '<constraints>',
      '- Preserve user intent and stated constraints strictly.',
      '- Distinguish verified facts from assumptions; state uncertainty explicitly.',
      '</constraints>',
      '<output_format>',
      workspace === 'coding'
        ? 'Provide a concise diagnosis, clean code block, and verification steps.'
        : 'Provide a clear, structured response with concise headings and actionable takeaways.',
      '</output_format>',
    ].join('\n')
  }

  if (family === 'openai') {
    return [
      '## Objective',
      clean,
      '',
      '## Constraints',
      '- Follow every explicit requirement and avoid filler.',
      '- Surface assumptions and edge cases clearly.',
      '',
      '## Output Format',
      workspace === 'coding'
        ? 'Return the minimal implementation followed by edge-case and test verification notes.'
        : 'Use concise Markdown sections with scannable bullet points.',
    ].join('\n')
  }

  if (family === 'gemini') {
    return [
      `Task: ${clean}`,
      '',
      'Grounding & Quality Rules:',
      '1. Answer directly and accurately without unsupported claims.',
      '2. Organize key points logically with concrete examples where helpful.',
      '3. Conclude with a concise summary or next steps.',
    ].join('\n')
  }

  if (family === 'local-ollama') {
    const compact = compressPromptText(clean)
    return `Task: ${compact}\nRules: Be direct, accurate, and concise. Avoid repetition. Structure the answer clearly.`
  }

  if (family === 'image-diffusion') {
    if (/NEGATIVE_PROMPT:/i.test(clean)) return clean
    const isLogo = /\b(?:logo|logomark|wordmark|monogram|emblem|brand\s+mark|vector\s+icon|geometric\s+icon)\b/i.test(clean)
    if (isLogo) {
      return `${clean.replace(/\.+$/, '')}, clean flat vector mark, balanced geometric proportions, high legibility at small and large scales, solid uncluttered background.\nNEGATIVE_PROMPT: photorealistic clutter, 3D bevels, blurry edges, watermark, illegible text`
    }
    return `${clean.replace(/\.+$/, '')}, editorial composition, 50mm prime lens, soft directional lighting, authentic surface textures, crisp focus, high dynamic range.\nNEGATIVE_PROMPT: blurry, deformed anatomy, low quality, watermark, text overlay`
  }

  if (family === 'coding-agent') {
    // Guard: never attach software-engineering role/constraints to visual or non-coding prompts
    if (workspace === 'image' || /NEGATIVE_PROMPT:/i.test(clean)) {
      return clean
    }
    if (/^Role:/i.test(clean)) return clean
    return [
      'Role: Principal Software Engineer.',
      `Task: ${clean}`,
      'Constraints:',
      '- Inspect existing contracts before editing and keep the diff minimal.',
      '- Handle boundary values, invalid inputs, and failure paths explicitly.',
      '- Verify changes with concrete tests or type/lint checks.',
    ].join('\n')
  }

  return clean
}

function buildReversePrompt(reference: string, workspace: PromptWorkspaceTarget): { prompt: string; assumptions: string[] } {
  const sample = reference.trim()
  const hasCode = /```|function\s+|const\s+|import\s+|def\s+/.test(sample)
  const hasBullets = /(?:^|\n)\s*[-*•]\s+/.test(sample)
  const hasHeadings = /(?:^|\n)\s*#{1,3}\s+/.test(sample)
  const hasTable = /\|.+\|/.test(sample)
  const wordCount = sample.split(/\s+/).filter(Boolean).length

  const formatTraits: string[] = []
  if (hasHeadings) formatTraits.push('clear Markdown section headings')
  if (hasBullets) formatTraits.push('scannable bullet points')
  if (hasTable) formatTraits.push('a structured Markdown comparison table')
  if (hasCode) formatTraits.push('annotated code examples')
  if (formatTraits.length === 0) formatTraits.push('concise, well-paced paragraphs')

  const lengthBand =
    wordCount < 60 ? 'brief (~50–100 words)' : wordCount < 220 ? 'medium (~150–250 words)' : 'detailed (~300+ words)'

  const prompt = [
    `Role: Expert ${workspace === 'coding' ? 'Software Engineer' : workspace === 'research' ? 'Research Analyst' : 'Content & Strategy Specialist'}.`,
    'Objective: Generate a response matching the structure, clarity, and tone of the supplied reference for {{topic}}.',
    'Target Audience: {{audience}}',
    'Format & Style Requirements:',
    `- Use ${formatTraits.join(', ')}.`,
    `- Target length: ${lengthBand}.`,
    '- Maintain a direct, informative, non-promotional tone.',
    '- Include concrete, verifiable details rather than generic filler.',
  ].join('\n')

  return {
    prompt,
    assumptions: [
      'Synthesized a reusable template from the structure and tone of your provided example.',
      'Note: Reverse Prompt creates an equivalent reusable instruction — it does not recover any hidden system prompt.',
    ],
  }
}

function buildDesignPrompt(rawIdea: string): string {
  const idea = rawIdea.trim()
  return [
    `Role: Principal Product Designer & Design Systems Engineer.`,
    `Product Brief: Design an original, production-ready interface for: ${idea}.`,
    '',
    '1. Visual Identity & Hierarchy:',
    '- Establish a cohesive neutral surface hierarchy with selective semantic accents for active states, status, and primary actions.',
    '- Avoid generic AI dashboard gradients, ambient neon glow, and visual clutter.',
    '',
    '2. Information Architecture & Layout:',
    '- Define primary navigation, state-driven secondary panels, and clear visual grouping.',
    '- Specify desktop (1440px), tablet (1024px), and mobile (390px) responsive behavior.',
    '',
    '3. Typography & Tokens:',
    '- Define type scale, font weights, tabular numerals for metrics, and >= 4.5:1 WCAG AA contrast in both light and dark themes.',
    '',
    '4. Interactive States & Accessibility:',
    '- Specify default, hover, focus-visible, active, loading, empty, and error states.',
    '- Require full keyboard navigation, semantic landmarks, and prefers-reduced-motion support.',
    '',
    '5. Acceptance Criteria:',
    '- Measurable layout stability (CLS <= 0.1), clear primary CTA visibility above the fold, and zero overlapping controls.',
  ].join('\n')
}

function buildMotionPrompt(rawIdea: string): string {
  const idea = rawIdea.trim()
  return [
    `Role: Interactive Motion Engineer.`,
    `Motion Specification for: ${idea}.`,
    '',
    '1. Purposeful Effect Selection (OmniAI Shared Motion Library):',
    '- Marketing / Hero surfaces: Select 1–2 focal effects (e.g., Silk Page, Follow Text, Pour Scroll, Sunset Scroll, or user-triggered Glass Shatter).',
    '- Daily-use Workspaces: Keep navigation, forms, and editors sharp and fast; use only restrained 150–200ms microinteractions and selective Liquid Glass for overlays/popovers.',
    '- Never activate all effects simultaneously or block user input behind long transitions.',
    '',
    '2. Performance & Frame Budget:',
    '- Target 60 FPS (<= 16.67ms/frame) using GPU-composited transforms/opacity or bounded Canvas simulations.',
    '- Pause animations when offscreen (IntersectionObserver) or when the browser tab is hidden.',
    '',
    '3. Adaptive Quality & Static Mobile Fallback:',
    '- Full: Desktop capable hardware.',
    '- Balanced: Reduced grid/particle count and capped DPR.',
    '- Static: High-craft still composition on constrained mobile devices, Save-Data mode, or prefers-reduced-motion.',
    '',
    '4. Accessibility & Cleanup:',
    '- Preserve native scrolling (zero scroll hijacking), maintain WCAG AA contrast across all states, and dispose all RAF loops/listeners on unmount.',
  ].join('\n')
}

function buildWorkspaceOptimizedPrompt(
  cleanInput: string,
  workspace: PromptWorkspaceTarget,
  strategy: PromptStrategy,
  context?: PromptContextPayload,
  taskCategory?: PromptTaskCategory,
): { prompt: string; assumptions: string[] } {
  const resolvedCategory = taskCategory ?? classifyPromptTask(cleanInput, workspace)
  const words = cleanInput.split(/\s+/).filter(Boolean)

  const isWorkspaceScopedMinimal =
    workspace === 'browser' || workspace === 'knowledge' || workspace === 'projects'
  if (words.length === 1 || (words.length <= 2 && (resolvedCategory === 'general' || isWorkspaceScopedMinimal))) {
    return buildSingleWordExpansion(cleanInput, workspace, context)
  }

  if (strategy === 'minimal' || strategy === 'concise') {
    const tightened = compressPromptText(cleanInput)
    return {
      prompt: `${tightened}. Be direct, accurate, and concise.`,
      assumptions: ['Applied concise strategy to preserve intent with minimal token overhead.'],
    }
  }

  const parsedNotes = parseDirectivesFromNotes(context?.domainNotes)
  const contextBlock: string[] = []
  if (context?.selectedFile) contextBlock.push(`File: ${context.selectedFile}`)
  if (context?.errorText) contextBlock.push(`Error: ${context.errorText}`)
  if (context?.runtimeState) contextBlock.push(`Runtime: ${context.runtimeState}`)
  if (context?.previousOutput) contextBlock.push(`Prior Output Excerpt: "${context.previousOutput.slice(0, 220)}"`)
  if (parsedNotes.remainingNotes) contextBlock.push(`Context: ${parsedNotes.remainingNotes}`)

  if (resolvedCategory === 'logo-design') {
    const base = cleanInput.replace(/[.,;:\s]+$/, '')
    return {
      prompt: `${base}, clean flat vector graphic design, balanced geometric grid, scalable monochrome and color-ready mark, generous negative space, crisp edges on a neutral background.\nNEGATIVE_PROMPT: photorealistic clutter, 3D gradients, lens flare, blurry edges, watermark, illegible text`,
      assumptions: ['Structured for vector/brand logo generation without photographic camera artifacts.'],
    }
  }

  if (workspace === 'image' || resolvedCategory === 'image-generation') {
    const lower = cleanInput.toLowerCase()
    const extras: string[] = []
    if (!/\b(?:light|lighting|sunlight|golden hour|shadow|rim)\b/.test(lower)) {
      extras.push('soft directional lighting with natural shadows')
    }
    if (!/\b(?:lens|mm|aperture|f\/|bokeh|depth of field)\b/.test(lower)) {
      extras.push('50mm prime lens with crisp focus and natural depth of field')
    }
    if (!/\b(?:composition|angle|framing|wide|close-up|portrait)\b/.test(lower)) {
      extras.push('balanced editorial composition')
    }
    if (!/\b(?:texture|material|detail|surface|grain)\b/.test(lower)) {
      extras.push('authentic surface textures and realistic materials')
    }
    const base = cleanInput.replace(/[.,;:\s]+$/, '')
    const visual = extras.length > 0 ? `${base}, ${extras.join(', ')}` : base
    return {
      prompt: `${visual}\nNEGATIVE_PROMPT: blurry, low resolution, deformed proportions, watermark, text overlay`,
      assumptions: ['Enriched visual prompt with lighting, lens, composition, and negative-prompt safeguards.'],
    }
  }

  if (resolvedCategory === 'translation') {
    return {
      prompt: [
        `Translation Task: ${cleanInput}`,
        ...(contextBlock.length > 0 ? ['Context:', ...contextBlock.map((l) => `- ${l}`)] : []),
        'Requirements:',
        '- Preserve the exact original meaning, tone, proper nouns, and factual accuracy without adding or omitting content.',
        '- Use natural, idiomatic phrasing in the target language rather than stiff word-for-word literal translation.',
        '- If any phrase is ambiguous or has culturally specific nuance, keep the primary translation clean and add a brief footnote only if necessary.',
        'Output Format: Clean translated text first, followed by optional brief nuance notes only when ambiguity exists.',
      ].join('\n'),
      assumptions: ['Structured for meaning-preserving translation with natural target-language fluency.'],
    }
  }

  if (resolvedCategory === 'business-writing') {
    return {
      prompt: [
        `Writing Objective: ${cleanInput}`,
        ...(contextBlock.length > 0 ? ['Context:', ...contextBlock.map((l) => `- ${l}`)] : []),
        'Requirements:',
        '- Include a clear, scannable subject line and professional opening.',
        '- State the core purpose in the first two sentences, keep paragraphs concise, and end with one explicit call to action.',
        '- Avoid filler clichés and keep placeholders clearly bracketed (e.g., {{recipient_name}}, {{date}}) where specifics were not supplied.',
        'Output Format: Subject line, concise email body, and professional sign-off.',
      ].join('\n'),
      assumptions: ['Structured for professional business communication with clear CTA and scannable layout.'],
    }
  }

  if (resolvedCategory === 'summarization') {
    return {
      prompt: [
        `Summarization Task: ${cleanInput}`,
        ...(contextBlock.length > 0 ? ['Source Context:', ...contextBlock.map((l) => `- ${l}`)] : []),
        'Requirements:',
        '- Capture the central thesis, key supporting facts, decisions, and quantitative figures faithfully.',
        '- Do not invent details or extrapolate beyond the provided document.',
        '- Flag any missing sections or unclear source statements explicitly.',
        'Output Format: 1) Executive Summary (2–3 sentences), 2) Key Takeaways (bulleted), 3) Open Questions / Action Items.',
      ].join('\n'),
      assumptions: ['Structured for faithful document summarization without unsupported extrapolation.'],
    }
  }

  if (resolvedCategory === 'revision') {
    return {
      prompt: [
        `Revision Objective: ${cleanInput}`,
        ...(contextBlock.length > 0 ? ['Reference Context:', ...contextBlock.map((l) => `- ${l}`)] : []),
        'Requirements:',
        '- Improve clarity, structure, factual precision, and conciseness while preserving the original core intent.',
        '- Fix any logical gaps or awkward phrasing without introducing unrelated scope.',
        'Output Format: Provide the improved response directly, followed by a brief 2–3 bullet note summarizing key improvements.',
      ].join('\n'),
      assumptions: ['Structured to refine prior output while preserving original intent.'],
    }
  }

  if (workspace === 'research' || workspace === 'online-search' || resolvedCategory === 'research') {
    return {
      prompt: [
        `Research Objective: ${cleanInput}`,
        ...(contextBlock.length > 0 ? ['Context:', ...contextBlock.map((l) => `- ${l}`)] : []),
        'Requirements:',
        '- Ground claims in verifiable primary or authoritative secondary sources.',
        '- Include dates, concrete metrics, and competing perspectives where available.',
        '- Distinguish established facts from analysis and highlight open gaps.',
        'Output Format: 1) Executive Summary, 2) Key Findings & Evidence, 3) Limitations & Follow-up Questions.',
      ].join('\n'),
      assumptions: ['Structured for source-grounded research with explicit citation and caveat expectations.'],
    }
  }

  if (workspace === 'data-lab' || resolvedCategory === 'data-analysis') {
    return {
      prompt: [
        `Data Analysis Task: ${cleanInput}`,
        ...(contextBlock.length > 0 ? ['Dataset Context:', ...contextBlock.map((l) => `- ${l}`)] : []),
        'Requirements: State methodology, handle missing/outlier values explicitly, present key metrics in a structured table, and separate observed data from interpretation.',
        'Output Format: 1) Key Metrics Table, 2) Trends & Anomalies, 3) Actionable Recommendations.',
      ].join('\n'),
      assumptions: ['Structured for analytical precision and tabular reporting.'],
    }
  }

  if (workspace === 'workflows' || workspace === 'agents' || resolvedCategory === 'workflow-automation') {
    return {
      prompt: [
        `Orchestration Goal: ${cleanInput}`,
        'Requirements:',
        '- Break the task into deterministic ordered stages with explicit typed inputs and outputs.',
        '- Include validation or human-approval gates before any side-effecting action.',
        '- Specify retry and fallback behavior if a step fails or times out.',
        'Output Format: Ordered workflow stages with inputs, outputs, model/tool role, and approval/retry rules.',
      ].join('\n'),
      assumptions: ['Structured with stage boundaries, approval gates, and failure handling.'],
    }
  }

  if (workspace === 'coding' || workspace === 'app-builder' || workspace === 'live-preview' || resolvedCategory === 'code-assistance') {
    return {
      prompt: [
        'Role: Principal Software Engineer.',
        `Task: ${cleanInput}`,
        ...(contextBlock.length > 0 ? ['Authorized Context:', ...contextBlock.map((l) => `- ${l}`)] : []),
        'Engineering Requirements:',
        '- Define strict types and explicit input/output contracts.',
        '- Handle edge cases, empty inputs, and failure states cleanly.',
        '- Preserve existing architecture and avoid unnecessary dependencies.',
        'Deliverables: Minimal implementation, edge-case notes, and verification tests.',
      ].join('\n'),
      assumptions: ['Compiled for code assistance with strict contracts and verification steps.'],
    }
  }

  if (workspace === 'compare') {
    return {
      prompt: [
        `Evaluation Prompt: ${cleanInput}`,
        'Comparison Criteria:',
        '- Answer directly with consistent structure so outputs can be compared fairly across models.',
        '- State key assumptions, trade-offs, and edge cases explicitly.',
      ].join('\n'),
      assumptions: ['Formatted for structured prompt evaluation.'],
    }
  }

  if (workspace === 'knowledge' || workspace === 'projects' || workspace === 'browser') {
    return {
      prompt: [
        `Objective: ${cleanInput}`,
        ...(contextBlock.length > 0 ? ['Scoped Context:', ...contextBlock.map((l) => `- ${l}`)] : []),
        'Requirements: Ground the answer strictly in the provided authorized workspace context, cite specific items when referenced, and clearly flag anything not present in the context.',
      ].join('\n'),
      assumptions: [`Scoped to authorized ${workspace} context with strict grounding.`],
    }
  }

  return {
    prompt: buildTailoredChatPrompt(
      cleanInput,
      strategy,
      contextBlock,
      parsedNotes.tone,
      parsedNotes.outputFormat,
    ),
    assumptions: ['Tailored prompt structure, examples, and constraints to match the request intent.'],
  }
}

function buildVariations(
  cleanInput: string,
  workspace: PromptWorkspaceTarget,
  targetFamily: PromptTargetFamily,
  context?: PromptContextPayload,
): PromptVariation[] {
  const concise = convertPromptForFamily(
    buildWorkspaceOptimizedPrompt(cleanInput, workspace, 'concise', context).prompt,
    targetFamily,
    workspace,
  )
  const structured = convertPromptForFamily(
    buildWorkspaceOptimizedPrompt(cleanInput, workspace, 'structured', context).prompt,
    targetFamily,
    workspace,
  )
  const analytical = convertPromptForFamily(
    [
      buildWorkspaceOptimizedPrompt(cleanInput, workspace, 'analytical', context).prompt,
      'Verification Step: Before finalizing, check your response against every stated constraint and list any remaining uncertainty.',
    ].join('\n'),
    targetFamily,
    workspace,
  )

  return [
    {
      id: 'var-concise',
      label: 'Direct & Concise',
      strategy: 'concise',
      rationale: 'Lowest token overhead and fastest time-to-first-token.',
      prompt: concise,
      tokenEstimate: estimateTokens(concise),
    },
    {
      id: 'var-structured',
      label: 'Structured & Complete',
      strategy: 'structured',
      rationale: 'Balanced role, requirements, and explicit output format.',
      prompt: structured,
      tokenEstimate: estimateTokens(structured),
    },
    {
      id: 'var-analytical',
      label: 'Verification-First',
      strategy: 'analytical',
      rationale: 'Adds explicit trade-off analysis and constraint self-checking.',
      prompt: analytical,
      tokenEstimate: estimateTokens(analytical),
    },
  ]
}

function extractSections(prompt: string): PromptSection[] {
  const lines = prompt.split('\n')
  const sections: PromptSection[] = []
  let currentHeading = 'Instruction'
  let currentLines: string[] = []

  for (const line of lines) {
    const mdHeading = line.match(/^##\s+(.+)$/)
    const xmlTag = line.match(/^<([a-z_]+)>$/i)
    const labelHeading = line.match(/^(Role|Objective|Task|Requirements|Constraints|Output Format|Deliverables|Context|Authorized Context|Research Objective|Analysis Objective|Product Brief|Motion Specification):\s*(.*)$/i)

    if (mdHeading) {
      if (currentLines.length > 0) {
        sections.push({ heading: currentHeading, body: currentLines.join('\n').trim() })
        currentLines = []
      }
      currentHeading = mdHeading[1].trim()
    } else if (xmlTag) {
      if (currentLines.length > 0) {
        sections.push({ heading: currentHeading, body: currentLines.join('\n').trim() })
        currentLines = []
      }
      currentHeading = xmlTag[1].replace(/_/g, ' ')
    } else if (labelHeading) {
      if (currentLines.length > 0) {
        sections.push({ heading: currentHeading, body: currentLines.join('\n').trim() })
        currentLines = []
      }
      currentHeading = labelHeading[1]
      if (labelHeading[2]) currentLines.push(labelHeading[2])
    } else if (!/^<\/[a-z_]+>$/i.test(line.trim())) {
      currentLines.push(line)
    }
  }

  if (currentLines.length > 0) {
    sections.push({ heading: currentHeading, body: currentLines.join('\n').trim() })
  }

  return sections.filter((s) => s.body.length > 0)
}

function getCompatibilityNotes(targetFamily: PromptTargetFamily, workspace: PromptWorkspaceTarget): string[] {
  switch (targetFamily) {
    case 'anthropic':
      return [
        'Formatted with XML section delimiters (<instructions>, <constraints>, <output_format>) recommended for Claude models.',
      ]
    case 'openai':
      return [
        'Formatted with Markdown headings and explicit output formatting suitable for GPT / reasoning models.',
      ]
    case 'gemini':
      return [
        'Task-first layout with explicit grounding rules suited for Gemini models.',
      ]
    case 'local-ollama':
      return [
        'Compact instruction footprint designed for local 4B–8B Ollama models (e.g., Qwen 3.5 4B).',
      ]
    case 'image-diffusion':
      return [
        'Comma-separated visual descriptors with explicit NEGATIVE_PROMPT separation for image generation pipelines.',
      ]
    case 'coding-agent':
      return [
        'Scoped to file contracts, boundary conditions, and concrete verification steps.',
      ]
    default:
      return [`Portable model-agnostic structure tailored for ${workspace}.`]
  }
}

export function repairCompiledPrompt(
  compiledText: string,
  workspace: PromptWorkspaceTarget,
  targetFamily: PromptTargetFamily,
  taskCategory: PromptTaskCategory,
): { text: string; repaired: boolean } {
  let text = compiledText.trim()
  let repaired = false
  const isCodingTask = workspace === 'coding' || taskCategory === 'code-assistance'

  // Strip NEGATIVE_PROMPT / Negative prompt / --no flags when targeting non-diffusion text families
  if (NON_DIFFUSION_FAMILIES.has(targetFamily) && /(?:NEGATIVE_PROMPT:|Negative\s+prompt:|--no\s+\S+)/i.test(text)) {
    text = text
      .split('\n')
      .filter((line) => !/^\s*(?:NEGATIVE_PROMPT:|Negative\s+prompt:)/i.test(line))
      .map((line) => line.replace(/\s*--no\s+[^\n,;]+/gi, ''))
      .join('\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim()
    repaired = true
  }

  // Strip software-engineering role/constraints if accidentally attached to non-coding tasks
  if (!isCodingTask) {
    const cleanedLines = text.split('\n').filter((line) => {
      if (/^\s*Role:\s*(?:Principal|Senior|Staff)\s+Software\s+Engineer/i.test(line)) {
        repaired = true
        return false
      }
      if (/^\s*-\s*(?:Inspect existing contracts before editing|Verify changes with concrete tests or type\/lint checks)/i.test(line)) {
        repaired = true
        return false
      }
      return true
    })
    text = cleanedLines.join('\n').trim()
  }

  return { text, repaired }
}

function buildTaskSpec(input: {
  originalPrompt: string
  optimizedPrompt: string
  taskCategory: PromptTaskCategory
  workspace: PromptWorkspaceTarget
  targetFamily: PromptTargetFamily
  assumptions: string[]
  diagnostics: PromptDiagnostic[]
  context?: PromptContextPayload
}): PromptTaskSpec {
  const relevantContext: string[] = []
  if (input.context?.selectedFile) relevantContext.push(`File: ${input.context.selectedFile}`)
  if (input.context?.errorText) relevantContext.push(`Error: ${input.context.errorText}`)
  if (input.context?.previousOutput) relevantContext.push('Previous response excerpt attached')
  if (input.context?.domainNotes) relevantContext.push(input.context.domainNotes)

  const capabilityMap: Record<PromptTaskCategory, string[]> = {
    'image-generation': ['image-diffusion', 'visual-composition'],
    'logo-design': ['vector-image-generation', 'brand-mark-clarity'],
    research: ['web-grounding', 'citation-synthesis'],
    summarization: ['faithful-condensation', 'structured-output'],
    'data-analysis': ['quantitative-reasoning', 'tabular-reporting'],
    translation: ['multilingual-fluency', 'semantic-preservation'],
    'business-writing': ['professional-tone', 'structured-communication'],
    'workflow-automation': ['stage-orchestration', 'schema-validation'],
    'code-assistance': ['code-reasoning', 'boundary-verification'],
    revision: ['context-preserving-editing', 'clarity-refinement'],
    general: ['general-instruction-following'],
  }

  const outputFormatMap: Record<PromptTaskCategory, string> = {
    'image-generation': 'Visual descriptor prompt with diffusion negative prompt',
    'logo-design': 'Flat geometric vector descriptor prompt',
    research: 'Executive summary, cited findings, and limitations',
    summarization: 'Executive summary, bulleted takeaways, and open items',
    'data-analysis': 'Metrics table, trends/anomalies, and recommendations',
    translation: 'Faithful target-language translation with optional nuance notes',
    'business-writing': 'Subject line, concise email body, and clear CTA',
    'workflow-automation': 'Ordered stages with typed I/O, approval gates, and retries',
    'code-assistance': 'Minimal implementation, edge-case notes, and verification steps',
    revision: 'Improved response with concise change summary',
    general: 'Concise overview followed by structured actionable details',
  }

  const unresolvedAmbiguity = input.diagnostics
    .filter((d) => d.code === 'AMBIGUOUS_INPUT' || d.code === 'MISSING_CONTEXT' || d.code === 'UNRESOLVED_VARIABLE')
    .map((d) => d.detail)

  const constraints = input.optimizedPrompt
    .split('\n')
    .filter((l) => /^\s*[-•]\s+/.test(l))
    .map((l) => l.replace(/^\s*[-•]\s+/, '').trim())
    .slice(0, 6)

  return {
    userIntent: input.originalPrompt.trim(),
    taskCategory: input.taskCategory,
    originalInstruction: input.originalPrompt,
    relevantContext,
    explicitRequirements: constraints.slice(0, 4),
    constraints,
    targetCapabilityRequirements: capabilityMap[input.taskCategory],
    optimizedInstruction: input.optimizedPrompt,
    assumptions: input.assumptions,
    unresolvedAmbiguity,
    outputFormat: outputFormatMap[input.taskCategory],
  }
}

/**
 * Shared Universal Prompt Intelligence compiler.
 * Pure, deterministic, fast (<2ms), and safe for both server routes and interactive client previews.
 */
export function compilePrompt(request: PromptCompileRequest): PromptCompileResult {
  const originalPrompt = request.prompt
  const trimmed = originalPrompt.trim()
  const initialWorkspace: PromptWorkspaceTarget = request.workspace ?? 'chat'
  const mode: PromptToolMode = request.mode ?? 'auto'
  const taskCategory = classifyPromptTask(trimmed, initialWorkspace)
  const workspace: PromptWorkspaceTarget = request.workspace
    ? request.workspace
    : taskCategory === 'image-generation' || taskCategory === 'logo-design'
      ? 'image'
      : taskCategory === 'research'
        ? 'research'
        : taskCategory === 'data-analysis'
          ? 'data-lab'
          : taskCategory === 'workflow-automation'
            ? 'workflows'
            : 'chat'

  // Check diagnostics against the *requested* family first so mismatches are surfaced truthfully
  const requestedFamily = request.targetFamily
  const { effectiveFamily, mismatchReason } = resolveCompatibleTargetFamily(
    workspace,
    requestedFamily,
    taskCategory,
  )
  const targetFamily: PromptTargetFamily = effectiveFamily
  const strategy: PromptStrategy = request.strategy ?? 'auto'

  const detectedLanguage = detectPromptLanguage(trimmed)
  const diagnostics = diagnosePrompt(
    trimmed,
    workspace,
    requestedFamily ?? targetFamily,
    request.context,
  )

  const passThroughDecision = evaluatePassThrough(trimmed, {
    rawMode: request.rawMode,
    autoMode: mode === 'auto',
    workspace,
  })

  if (passThroughDecision.passThrough) {
    const vars = extractPromptVariables(trimmed)
    const evalReport = evaluatePrompt(trimmed, trimmed, workspace, targetFamily, diagnostics)
    return {
      originalPrompt,
      optimizedPrompt: trimmed,
      passThrough: true,
      passThroughReason: passThroughDecision.reason,
      detectedLanguage,
      workspace,
      mode,
      targetFamily,
      strategy,
      assumptions: [],
      diagnostics,
      diff: [{ type: 'unchanged', text: trimmed }],
      tokenEstimateBefore: estimateTokens(trimmed),
      tokenEstimateAfter: estimateTokens(trimmed),
      variables: vars,
      sections: extractSections(trimmed),
      variations: [],
      evaluation: evalReport,
      compatibilityNotes: getCompatibilityNotes(targetFamily, workspace),
      taskCategory,
      taskSpec: buildTaskSpec({
        originalPrompt,
        optimizedPrompt: trimmed,
        taskCategory,
        workspace,
        targetFamily,
        assumptions: [],
        diagnostics,
        context: request.context,
      }),
      repairedAutomatically: false,
      validationMode: 'deterministic',
      source: 'deterministic-engine',
      modelUsed: null,
    }
  }

  const assumptions: string[] = []
  if (mismatchReason) {
    assumptions.push(mismatchReason)
  }
  let workingInput = trimmed

  if (
    (detectedLanguage.language === 'hinglish' || detectedLanguage.language === 'hindi') &&
    (request.translateToEnglish !== false) &&
    taskCategory !== 'translation'
  ) {
    if (detectedLanguage.language === 'hinglish') {
      const normalized = normalizeHinglishToEnglish(trimmed)
      if (normalized !== trimmed) {
        assumptions.push(`Detected Hinglish input and normalized to clear English while preserving intent.`)
        workingInput = normalized
      }
    } else {
      assumptions.push('Detected Hindi (Devanagari) input; preserved original phrasing alongside clear English instruction framing.')
    }
  }

  let optimizedPrompt: string
  let variations: PromptVariation[] = []

  if (mode === 'compress') {
    optimizedPrompt = compressPromptText(workingInput)
    assumptions.push('Removed filler phrasing and duplicate lines while preserving core requirements.')
  } else if (mode === 'convert') {
    optimizedPrompt = convertPromptForFamily(workingInput, targetFamily, workspace)
    assumptions.push(`Converted prompt structure for ${targetFamily} conventions.`)
  } else if (mode === 'reverse') {
    const rev = buildReversePrompt(request.context?.referenceExample || workingInput, workspace)
    optimizedPrompt = rev.prompt
    assumptions.push(...rev.assumptions)
  } else if (mode === 'design') {
    optimizedPrompt = buildDesignPrompt(workingInput)
    assumptions.push('Generated an application-specific design brief with hierarchy, tokens, accessibility, and acceptance criteria.')
  } else if (mode === 'motion') {
    optimizedPrompt = buildMotionPrompt(workingInput)
    assumptions.push('Generated a purposeful motion specification respecting product context, 60 FPS budget, and mobile static fallbacks.')
  } else if (mode === 'debug') {
    const built = buildWorkspaceOptimizedPrompt(workingInput, workspace, 'structured', request.context, taskCategory)
    optimizedPrompt = convertPromptForFamily(built.prompt, targetFamily, workspace)
    assumptions.push(
      diagnostics.length > 0
        ? `Analyzed ${diagnostics.length} diagnostic finding${diagnostics.length === 1 ? '' : 's'} and produced a clarified version.`
        : 'No critical defects detected; produced a structured, unambiguous version.',
    )
  } else if (mode === 'variations') {
    variations = buildVariations(workingInput, workspace, targetFamily, request.context)
    optimizedPrompt = variations[1]?.prompt ?? variations[0]?.prompt ?? workingInput
    assumptions.push('Generated 3 distinct optimization strategies (Direct, Structured, Verification-First).')
  } else {
    const built = buildWorkspaceOptimizedPrompt(workingInput, workspace, strategy, request.context, taskCategory)
    assumptions.push(...built.assumptions)
    optimizedPrompt = convertPromptForFamily(built.prompt, targetFamily, workspace)
  }

  // Bounded safe repair before final validation
  const repairResult = repairCompiledPrompt(optimizedPrompt, workspace, targetFamily, taskCategory)
  optimizedPrompt = repairResult.text
  const repairedAutomatically = Boolean(mismatchReason || repairResult.repaired)

  const variables = extractPromptVariables(optimizedPrompt)
  if (request.variables && Object.keys(request.variables).length > 0 && variables.length > 0) {
    const interpolated = interpolatePromptVariables(optimizedPrompt, variables, request.variables)
    optimizedPrompt = interpolated.rendered
  }

  const postDiagnostics = diagnosePrompt(optimizedPrompt, workspace, targetFamily, request.context, trimmed)
  const evaluation = evaluatePrompt(trimmed, optimizedPrompt, workspace, targetFamily, postDiagnostics)

  return {
    originalPrompt,
    optimizedPrompt,
    passThrough: false,
    passThroughReason: null,
    detectedLanguage,
    workspace,
    mode,
    targetFamily,
    strategy,
    assumptions,
    diagnostics,
    diff: computePromptDiff(trimmed, optimizedPrompt),
    tokenEstimateBefore: estimateTokens(trimmed),
    tokenEstimateAfter: estimateTokens(optimizedPrompt),
    variables,
    sections: extractSections(optimizedPrompt),
    variations,
    evaluation,
    compatibilityNotes: getCompatibilityNotes(targetFamily, workspace),
    taskCategory,
    taskSpec: buildTaskSpec({
      originalPrompt,
      optimizedPrompt,
      taskCategory,
      workspace,
      targetFamily,
      assumptions,
      diagnostics,
      context: request.context,
    }),
    repairedAutomatically,
    validationMode: 'deterministic',
    source: 'deterministic-engine',
    modelUsed: null,
  }
}
