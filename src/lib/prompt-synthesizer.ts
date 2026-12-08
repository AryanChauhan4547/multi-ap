/**
 * Deterministic, model-aware Prompt Engineering Synthesizer used when no live
 * LLM provider is reachable (e.g., local Ollama offline and no cloud keys).
 */

type SynthMode = 'generate' | 'improve' | 'expand' | 'shorten'
type SynthPreset = 'video' | 'image' | 'research' | 'coding' | 'chat'

interface ParsedPromptBuilderRequest {
  isPromptBuilder: boolean
  mode: SynthMode
  preset: SynthPreset
  variables: string
  includeNegative: boolean
}

function parsePromptBuilderTemplate(promptTemplate: string, stepId: string, title: string): ParsedPromptBuilderRequest {
  const isPromptBuilder =
    stepId === 'prompt-build' ||
    (/Task:\s*.+\s+for\s+.+\./i.test(promptTemplate) && /User input:/i.test(promptTemplate))

  const source = `${title}\n${promptTemplate}`.toLowerCase()

  let mode: SynthMode = 'generate'
  if (source.includes('improve prompt')) mode = 'improve'
  else if (source.includes('expand detail')) mode = 'expand'
  else if (source.includes('shorten & tighten') || source.includes('shorten')) mode = 'shorten'

  let preset: SynthPreset = 'chat'
  if (source.includes('video prompt')) preset = 'video'
  else if (source.includes('image generation') || source.includes('image prompt')) preset = 'image'
  else if (source.includes('deep research') || source.includes('research')) preset = 'research'
  else if (source.includes('coding & architecture') || source.includes('coding') || source.includes('code')) preset = 'coding'

  const varsMatch = promptTemplate.match(/Include or respect these variables\/constraints:\s*(.+)/i)
  const variables = varsMatch?.[1]?.trim() ?? ''
  const includeNegative = /NEGATIVE_PROMPT:/i.test(promptTemplate)

  return { isPromptBuilder, mode, preset, variables, includeNegative }
}

function cleanIdea(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim()
}

function buildVideoPrompt(idea: string, mode: SynthMode, variables: string, includeNegative: boolean): string {
  const subject = cleanIdea(idea)
  const constraintLine = variables ? ` Constraints & parameters: ${variables}.` : ''

  let main: string
  if (mode === 'shorten') {
    main = `${subject}. Smooth 24fps cinematic tracking shot, 35mm anamorphic lens, dynamic lighting, crisp motion continuity.${constraintLine}`
  } else if (mode === 'improve') {
    main = [
      `Cinematic sequence: ${subject}.`,
      `Camera & Motion: Smooth tracking shot with subtle parallax, steady 24fps cadence, natural motion blur.`,
      `Lighting & Atmosphere: Volumetric key light, rich contrast, atmospheric depth, crisp specular highlights.`,
      `Visual Fidelity: Photorealistic textures, coherent subject anatomy across frames, 4K filmic color grade.${constraintLine}`,
    ].join(' ')
  } else if (mode === 'expand') {
    main = [
      `Opening (0–2s): Establish the scene with ${subject} framed in a wide-to-medium cinematic composition.`,
      `Action & Temporal Progression (2–5s): Subject moves purposefully through the environment with realistic physics, secondary motion (cloth, particles, reflections), and natural pacing.`,
      `Camera & Lens: Slow, stabilized dolly-in on a 35mm anamorphic lens, shallow depth of field, subtle rack focus onto the primary subject.`,
      `Lighting & Mood: Dramatic directional lighting with volumetric haze, rich shadow detail, and cohesive color grading.${constraintLine}`,
    ].join('\n')
  } else {
    main = [
      `[Scene & Action] ${subject}, unfolding with fluid, natural temporal motion and realistic physics.`,
      `[Camera] Stabilized tracking shot transitioning into a medium close-up, 35mm lens, shallow depth of field.`,
      `[Lighting & Atmosphere] Volumetric lighting, rich environmental reflections, cinematic color palette, 24fps filmic motion.${constraintLine}`,
    ].join('\n')
  }

  if (!includeNegative) return main
  return `${main}\nNEGATIVE_PROMPT: static frame, jittery camera, morphing limbs, flicker, frame tearing, overexposed highlights, blurry details, watermark, text overlay`
}

function buildImagePrompt(idea: string, mode: SynthMode, variables: string, includeNegative: boolean): string {
  const subject = cleanIdea(idea)
  const constraintLine = variables ? ` Parameters: ${variables}.` : ''

  let main: string
  if (mode === 'shorten') {
    main = `${subject}, rule-of-thirds composition, 50mm f/1.8 lens, soft directional studio lighting, crisp micro-textures, ultra-detailed.${constraintLine}`
  } else if (mode === 'improve') {
    main = `${subject}, balanced foreground-to-background composition, 50mm prime lens at f/2.0, natural directional key light with subtle rim light, authentic material textures, high dynamic range, sharp focus.${constraintLine}`
  } else if (mode === 'expand') {
    main = [
      `Subject: ${subject}, rendered with intricate surface textures and clear focal hierarchy.`,
      `Composition & Camera: Rule-of-thirds framing, 50mm prime lens, f/2.0 aperture for creamy bokeh, eye-level perspective.`,
      `Lighting & Color: Soft directional key light, subtle warm/cool color contrast, realistic global illumination and micro-shadows.`,
      `Style & Finish: Editorial photography quality, crisp detail, natural grain, zero artificial smoothing.${constraintLine}`,
    ].join('\n')
  } else {
    main = `${subject}, centered editorial composition, 50mm f/1.8 prime lens, soft directional lighting with rich rim highlights, realistic material textures, crisp focus, high dynamic range.${constraintLine}`
  }

  if (!includeNegative) return main
  return `${main}\nNEGATIVE_PROMPT: blurry, low resolution, deformed anatomy, extra fingers, oversaturated, plastic skin, harsh artifacts, watermark, signature, cropped frame`
}

function buildResearchPrompt(idea: string, mode: SynthMode, variables: string): string {
  const topic = cleanIdea(idea)
  const constraints = variables ? `\nConstraints & Scope: ${variables}` : ''

  if (mode === 'shorten') {
    return `Research Objective: ${topic}. Provide a concise, evidence-backed synthesis with primary sources, key metrics, counterarguments, and explicit confidence levels.${constraints}`
  }

  const detailNote =
    mode === 'expand'
      ? '\n- Include a comparative matrix of competing viewpoints, methodology caveats, and a prioritized list of follow-up questions.'
      : mode === 'improve'
        ? '\n- Separate verified facts from inferences and flag any claims lacking primary-source corroboration.'
        : ''

  return [
    `Role: Senior Research Analyst.`,
    `Objective: Conduct a structured deep-research investigation on: ${topic}.${constraints}`,
    `Requirements:`,
    `- Ground all claims in verifiable primary or authoritative secondary sources.`,
    `- Quantify findings with dates, sample sizes, or metrics wherever available.`,
    `- Examine edge cases, counterarguments, and conflicting evidence.${detailNote}`,
    `Output Format:`,
    `1. Executive Summary (3–5 bullet points)`,
    `2. Key Findings & Evidence Table`,
    `3. Risks, Caveats & Open Questions`,
  ].join('\n')
}

function buildCodingPrompt(idea: string, mode: SynthMode, variables: string): string {
  const task = cleanIdea(idea)
  const constraints = variables ? `\nTechnical Constraints: ${variables}` : ''

  if (mode === 'shorten') {
    return `Implement: ${task}. Specify types/interfaces, handle edge cases and errors explicitly, avoid unnecessary dependencies, and include verification tests.${constraints}`
  }

  const detailNote =
    mode === 'expand'
      ? '\n- Provide architecture trade-offs, failure-mode recovery, and step-by-step verification commands.'
      : mode === 'improve'
        ? '\n- Keep functions small and single-purpose, validate all external inputs, and preserve backward compatibility.'
        : ''

  return [
    `Role: Principal Software Engineer.`,
    `Task: ${task}.${constraints}`,
    `Engineering Requirements:`,
    `- Define clear input/output contracts and strict types.`,
    `- Handle boundary conditions, invalid inputs, and failure states explicitly.`,
    `- Follow existing repository patterns without duplicating logic.${detailNote}`,
    `Deliverables:`,
    `1. Minimal, production-ready implementation`,
    `2. Edge-case & error-handling notes`,
    `3. Unit/integration test cases verifying expected behavior`,
  ].join('\n')
}

function buildChatPrompt(idea: string, mode: SynthMode, variables: string): string {
  const topic = cleanIdea(idea)
  const constraints = variables ? `\nConstraints: ${variables}` : ''

  if (mode === 'shorten') {
    return `Respond clearly and directly to: ${topic}. Use concise bullet points, state assumptions upfront, and skip filler.${constraints}`
  }

  if (mode === 'improve') {
    return [
      `Context & Request: ${topic}.${constraints}`,
      `Instructions: Give a structured, accurate, and actionable response. State any assumptions clearly, highlight trade-offs, and keep the explanation concise.`,
    ].join('\n')
  }

  return [
    `Role: Expert Assistant.`,
    `Goal: ${topic}.${constraints}`,
    `Guidelines:`,
    `- Be direct, accurate, and well-structured.`,
    `- State key assumptions and practical next steps.`,
    mode === 'expand' ? `- Include concrete examples and edge-case considerations.` : `- Use short sections or bullet points for readability.`,
  ].join('\n')
}

export function synthesizeWorkflowStepFallback({
  stepId,
  title,
  promptTemplate,
  input,
  previousOutput,
}: {
  stepId: string
  title: string
  promptTemplate: string
  input: string
  previousOutput: string
}): string {
  const parsed = parsePromptBuilderTemplate(promptTemplate, stepId, title)

  if (parsed.isPromptBuilder) {
    switch (parsed.preset) {
      case 'video':
        return buildVideoPrompt(input, parsed.mode, parsed.variables, parsed.includeNegative)
      case 'image':
        return buildImagePrompt(input, parsed.mode, parsed.variables, parsed.includeNegative)
      case 'research':
        return buildResearchPrompt(input, parsed.mode, parsed.variables)
      case 'coding':
        return buildCodingPrompt(input, parsed.mode, parsed.variables)
      case 'chat':
      default:
        return buildChatPrompt(input, parsed.mode, parsed.variables)
    }
  }

  const contextSource = cleanIdea(previousOutput || input)
  const snippet = contextSource.length > 360 ? `${contextSource.slice(0, 357)}...` : contextSource
  return [
    `### ${title}`,
    `**Source Context:** ${snippet}`,
    '',
    `**Structured Output (Offline Synthesizer):**`,
    `- **Core Focus:** ${cleanIdea(input).slice(0, 180)}`,
    `- **Step Deliverable:** Processed "${title}" with clear structure, key takeaways, and next-step readiness.`,
    `- **Next Action:** Review or refine this step output, or connect a live local/cloud text model for generative expansion.`,
  ].join('\n')
}
