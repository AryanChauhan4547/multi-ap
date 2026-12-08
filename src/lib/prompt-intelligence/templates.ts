import type { PromptLibraryTemplate } from './types.ts'

export const PROMPT_LIBRARY_TEMPLATES: readonly PromptLibraryTemplate[] = [
  {
    id: 'tpl-debug-root-cause',
    title: 'Root-Cause Bug Triage',
    category: 'Engineering',
    workspace: 'chat',
    targetFamily: 'general',
    strategy: 'technical',
    description: 'Diagnose a failing behavior from error logs and file context before proposing a minimal patch.',
    prompt:
      'Diagnose and fix {{issue_summary}} in {{file_path}}. Observed error: {{error_message}}. Preserve existing APIs and add a regression test.',
    variables: [
      { name: 'issue_summary', defaultValue: 'the failing request handler', required: true },
      { name: 'file_path', defaultValue: 'src/app/api/example/route.ts', required: true },
      { name: 'error_message', defaultValue: 'TypeError: Cannot read properties of undefined', required: false },
    ],
  },
  {
    id: 'tpl-research-brief',
    title: 'Evidence-First Research Brief',
    category: 'Research',
    workspace: 'research',
    targetFamily: 'general',
    strategy: 'analytical',
    description: 'Structured multi-source investigation separating verified citations from open uncertainties.',
    prompt:
      'Investigate {{topic}} focusing on {{timeframe}}. Compare primary sources, quantify key metrics, and document conflicting evidence.',
    variables: [
      { name: 'topic', defaultValue: 'solid-state battery commercialization', required: true },
      { name: 'timeframe', defaultValue: '2024–2026', required: false },
    ],
  },
  {
    id: 'tpl-image-editorial',
    title: 'Editorial Product Photography',
    category: 'Creative',
    workspace: 'image',
    targetFamily: 'image-diffusion',
    strategy: 'creative',
    description: 'Clean studio composition with controlled lens, lighting, and material fidelity.',
    prompt:
      'Minimalist editorial photograph of {{subject}} resting on {{surface}}, soft window key light, subtle rim highlight, 85mm f/2.0 lens.',
    variables: [
      { name: 'subject', defaultValue: 'matte titanium mechanical watch', required: true },
      { name: 'surface', defaultValue: 'honed dark slate stone', required: false },
    ],
  },
  {
    id: 'tpl-compare-eval',
    title: 'Cross-Model Architecture Comparison',
    category: 'Evaluation',
    workspace: 'research',
    targetFamily: 'general',
    strategy: 'structured',
    description: 'Consistent rubric prompt for evaluating multiple models side-by-side.',
    prompt:
      'Compare {{option_a}} vs {{option_b}} for {{use_case}}. Provide a structured trade-off table covering latency, cost, reliability, and failure modes.',
    variables: [
      { name: 'option_a', defaultValue: 'PostgreSQL with pgvector', required: true },
      { name: 'option_b', defaultValue: 'Dedicated vector database', required: true },
      { name: 'use_case', defaultValue: 'multi-tenant SaaS knowledge retrieval', required: true },
    ],
  },
  {
    id: 'tpl-design-brief',
    title: 'Product UI Design Brief',
    category: 'Design',
    workspace: 'projects',
    targetFamily: 'anthropic',
    strategy: 'structured',
    description: 'Generate a cohesive design specification with neutral surface hierarchy and WCAG AA accessibility.',
    prompt: 'Design a {{surface_type}} for {{product_goal}} targeting {{primary_users}}.',
    variables: [
      { name: 'surface_type', defaultValue: 'desktop analytics workspace', required: true },
      { name: 'product_goal', defaultValue: 'monitoring real-time API latency and error budgets', required: true },
      { name: 'primary_users', defaultValue: 'site reliability engineers', required: false },
    ],
  },
  {
    id: 'tpl-workflow-gate',
    title: 'Guarded Multi-Step Workflow',
    category: 'Automation',
    workspace: 'workflows',
    targetFamily: 'openai',
    strategy: 'structured',
    description: 'Orchestrate a multi-stage workflow with explicit approval gates and rollback handling.',
    prompt:
      'Build a multi-step workflow to {{workflow_goal}} using {{input_source}}, with a human approval gate before {{critical_action}}.',
    variables: [
      { name: 'workflow_goal', defaultValue: 'triage incoming customer bug reports', required: true },
      { name: 'input_source', defaultValue: 'structured support tickets', required: true },
      { name: 'critical_action', defaultValue: 'creating engineering issues', required: true },
    ],
  },
]
