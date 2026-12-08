import type { LanguageDetectionResult } from '@/lib/prompt-training'

export type PromptWorkspaceTarget =
  | 'chat'
  | 'compare'
  | 'research'
  | 'online-search'
  | 'browser'
  | 'image'
  | 'coding'
  | 'app-builder'
  | 'live-preview'
  | 'workflows'
  | 'projects'
  | 'knowledge'
  | 'data-lab'
  | 'agents'

export type PromptToolMode =
  | 'auto'
  | 'generate'
  | 'enhance'
  | 'debug'
  | 'compress'
  | 'convert'
  | 'reverse'
  | 'variations'
  | 'design'
  | 'motion'

export type PromptTargetFamily =
  | 'general'
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'local-ollama'
  | 'image-diffusion'
  | 'coding-agent'

export type PromptStrategy =
  | 'auto'
  | 'concise'
  | 'structured'
  | 'analytical'
  | 'creative'
  | 'technical'
  | 'minimal'

export interface PromptVariable {
  name: string
  defaultValue: string
  description?: string
  required?: boolean
  type?: 'text' | 'number' | 'enum'
  options?: string[]
}

export type PromptTaskCategory =
  | 'image-generation'
  | 'logo-design'
  | 'research'
  | 'summarization'
  | 'data-analysis'
  | 'translation'
  | 'business-writing'
  | 'workflow-automation'
  | 'code-assistance'
  | 'revision'
  | 'general'

export interface PromptTaskSpec {
  userIntent: string
  taskCategory: PromptTaskCategory
  originalInstruction: string
  relevantContext: string[]
  explicitRequirements: string[]
  constraints: string[]
  targetCapabilityRequirements: string[]
  optimizedInstruction: string
  assumptions: string[]
  unresolvedAmbiguity: string[]
  outputFormat: string
}

export interface PromptDiagnostic {
  id: string
  severity: 'error' | 'warning' | 'info'
  code:
    | 'AMBIGUOUS_INPUT'
    | 'CONTRADICTORY_CONSTRAINTS'
    | 'MISSING_CONTEXT'
    | 'INCOMPATIBLE_OUTPUT'
    | 'UNSUPPORTED_CAPABILITY'
    | 'SENSITIVE_DATA'
    | 'UNRESOLVED_VARIABLE'
    | 'EXCESSIVE_VERBOSITY'
    | 'ROLE_TASK_MISMATCH'
    | 'WORKSPACE_FAMILY_MISMATCH'
    | 'UNSUPPORTED_MODALITY'
    | 'IRRELEVANT_REQUIREMENTS'
    | 'UNSUPPORTED_NEGATIVE_PROMPT'
    | 'UNNECESSARY_CODING_CONSTRAINTS'
    | 'UNREQUESTED_ASSUMPTIONS'
    | 'PROMPT_INJECTION'
    | 'INTENT_DRIFT'
  title: string
  detail: string
  suggestion?: string
}

export interface PromptDiffSegment {
  type: 'unchanged' | 'added' | 'removed'
  text: string
}

export interface PromptEvaluationCriterion {
  id: string
  label: string
  passed: boolean
  evidence: string
}

export interface PromptEvaluationReport {
  criteria: PromptEvaluationCriterion[]
  passedCount: number
  totalCount: number
  tokenDelta: number
  clarityNote: string
}

export interface PromptSection {
  heading: string
  body: string
}

export interface PromptVariation {
  id: string
  label: string
  strategy: PromptStrategy
  rationale: string
  prompt: string
  tokenEstimate: number
}

export interface PromptContextPayload {
  previousOutput?: string
  selectedFile?: string
  errorText?: string
  runtimeState?: string
  referenceExample?: string
  domainNotes?: string
}

export interface PromptCompileRequest {
  prompt: string
  workspace?: PromptWorkspaceTarget
  mode?: PromptToolMode
  targetFamily?: PromptTargetFamily
  strategy?: PromptStrategy
  rawMode?: boolean
  translateToEnglish?: boolean
  variables?: Record<string, string>
  context?: PromptContextPayload
}

export interface PromptCompileResult {
  originalPrompt: string
  optimizedPrompt: string
  passThrough: boolean
  passThroughReason: string | null
  detectedLanguage: LanguageDetectionResult
  workspace: PromptWorkspaceTarget
  mode: PromptToolMode
  targetFamily: PromptTargetFamily
  strategy: PromptStrategy
  assumptions: string[]
  diagnostics: PromptDiagnostic[]
  diff: PromptDiffSegment[]
  tokenEstimateBefore: number
  tokenEstimateAfter: number
  variables: PromptVariable[]
  sections: PromptSection[]
  variations: PromptVariation[]
  evaluation: PromptEvaluationReport
  compatibilityNotes: string[]
  taskCategory: PromptTaskCategory
  taskSpec: PromptTaskSpec
  repairedAutomatically?: boolean
  validationMode: 'deterministic' | 'model-assisted'
  source: 'live-model' | 'deterministic-engine'
  modelUsed?: string | null
  optimizerModel?: string | null
  targetModel?: string | null
}

export interface PromptRevision {
  id: string
  promptId: string
  version: number
  title: string
  originalPrompt: string
  optimizedPrompt: string
  workspace: PromptWorkspaceTarget
  mode: PromptToolMode
  targetFamily: PromptTargetFamily
  strategy: PromptStrategy
  variables: PromptVariable[]
  createdAt: string
  note?: string
}

export interface PromptLibraryTemplate {
  id: string
  title: string
  category: string
  workspace: PromptWorkspaceTarget
  targetFamily: PromptTargetFamily
  strategy: PromptStrategy
  description: string
  prompt: string
  variables: PromptVariable[]
}

export const ACTIVE_WORKSPACE_TARGETS: readonly PromptWorkspaceTarget[] = [
  'chat',
  'research',
  'online-search',
  'browser',
  'image',
  'workflows',
  'projects',
  'knowledge',
  'data-lab',
  'agents',
]

export const WORKSPACE_LABELS: Record<PromptWorkspaceTarget, string> = {
  chat: 'Chat',
  compare: 'AI Studio · Evaluate',
  research: 'Deep Research',
  'online-search': 'Online Search',
  browser: 'Browser Assistant',
  image: 'Image Studio',
  coding: 'Code Assistance (Chat)',
  'app-builder': 'AI Studio',
  'live-preview': 'AI Studio',
  workflows: 'AI Studio · Workflows',
  projects: 'Projects',
  knowledge: 'Knowledge Base',
  'data-lab': 'Data Lab',
  agents: 'Agents',
}

export const ACTIVE_TARGET_FAMILIES: readonly PromptTargetFamily[] = [
  'general',
  'openai',
  'anthropic',
  'gemini',
  'local-ollama',
  'image-diffusion',
]

export function normalizeActiveWorkspaceTarget(
  ws: PromptWorkspaceTarget | string | undefined,
): PromptWorkspaceTarget {
  if (ws && (ACTIVE_WORKSPACE_TARGETS as readonly string[]).includes(ws)) {
    return ws as PromptWorkspaceTarget
  }
  return 'chat'
}

export function normalizeActiveTargetFamily(
  family: PromptTargetFamily | string | undefined,
): PromptTargetFamily {
  if (family && (ACTIVE_TARGET_FAMILIES as readonly string[]).includes(family)) {
    return family as PromptTargetFamily
  }
  return 'general'
}

export const TARGET_FAMILY_LABELS: Record<PromptTargetFamily, string> = {
  general: 'Universal (Model-Agnostic)',
  openai: 'OpenAI (GPT / o-series)',
  anthropic: 'Anthropic (Claude XML)',
  gemini: 'Google Gemini',
  'local-ollama': 'Local Ollama (Compact)',
  'image-diffusion': 'Image Generation',
  'coding-agent': 'Coding & Repo Agent',
}

export const TOOL_MODE_LABELS: Record<PromptToolMode, string> = {
  auto: 'Auto Enhance',
  generate: 'Prompt Generator',
  enhance: 'Refine & Clarify',
  debug: 'Prompt Debugger',
  compress: 'Prompt Compressor',
  convert: 'Model Converter',
  reverse: 'Reverse Prompt',
  variations: 'Prompt Variations',
  design: 'Design Prompt',
  motion: 'Motion Prompt',
}
