import type { ImageProviderAdapter, ImageGenerationInput, ImageGenerationResult } from '../image-providers'

const REQUEST_TIMEOUT_MS = 45_000

function sizeToViewBox(size?: string): { width: number; height: number } {
  switch (size) {
    case '256x256':
    case '512x512':
      return { width: 512, height: 512 }
    case '1792x1024':
      return { width: 1280, height: 720 }
    case '1024x1792':
      return { width: 720, height: 1280 }
    case '1024x1024':
    default:
      return { width: 1024, height: 1024 }
  }
}

function combineSignals(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  return signal ? AbortSignal.any([signal, timeout]) : timeout
}

function extractAndSanitizeSvg(rawText: string, width: number, height: number): string | null {
  const cleaned = rawText
    .replace(/^```(?:svg|xml|html)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim()
  const match = /<svg[\s\S]*?<\/svg>/i.exec(cleaned)
  if (!match) return null

  let svg = match[0]
  // Strip any active scripting, foreignObject, event handlers, or external network references
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:xlink:)?href\s*=\s*(?:"(?:javascript:|https?:|\/\/)[^"]*"|'(?:javascript:|https?:|\/\/)[^']*')/gi, '')

  if (!/xmlns=/.test(svg)) {
    svg = svg.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"')
  }
  if (!/viewBox=/i.test(svg)) {
    svg = svg.replace(/^<svg/i, `<svg viewBox="0 0 ${width} ${height}"`)
  }
  return svg
}

/**
 * Generates crisp, multi-layered studio vector artwork (SVG) using the user's
 * configured GEMINI_API_KEY (gemini-3.5-flash), providing high daily quota and
 * reliable artwork generation without requiring Billing Tier 1.
 */
export class GeminiVectorImageAdapter implements ImageProviderAdapter {
  readonly providerKey = 'gemini-vector-image' as const
  private readonly apiKey: string

  constructor(apiKey: string) {
    this.apiKey = apiKey
  }

  async generateImage(input: ImageGenerationInput, signal?: AbortSignal): Promise<ImageGenerationResult> {
    const { prompt, size = '1024x1024', style = 'vivid', n = 1, onProgress } = input
    const { width, height } = sizeToViewBox(size)
    const count = Math.min(Math.max(n, 1), 2)
    const urls: string[] = []

    const candidateModels = [
      'gemini-3-flash-preview',
      'gemini-3.1-flash-lite',
      'gemini-3.1-flash-lite-preview',
      'gemini-3.5-flash-lite',
    ]

    for (let i = 0; i < count; i += 1) {
      onProgress?.({ progress: 0.25, message: 'Composing high-precision Gemini vector artwork…' })
      const systemInstruction = [
        `You are an elite editorial vector illustrator. Output ONLY a single valid standalone <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">...</svg> with zero markdown fences and zero commentary.`,
        `Craft rich, gallery-grade layered vector artwork with atmospheric <defs> linearGradient/radialGradient stops, depth lighting, shadows, highlights, organic paths, and crisp composition (${style} palette).`,
        `Never include <script>, <foreignObject>, external URLs, or text watermarks.`,
      ].join(' ')

      let svg: string | null = null
      let lastErr: Error | null = null
      for (const candidateModel of candidateModels) {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${candidateModel}:generateContent?key=${encodeURIComponent(this.apiKey)}`
        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [{ text: `${systemInstruction}\n\nArtwork prompt: ${prompt}${count > 1 ? ` (variation ${i + 1})` : ''}` }],
                },
              ],
              generationConfig: {
                temperature: 0.75,
                maxOutputTokens: 4096,
              },
            }),
            signal: combineSignals(signal),
          })

          if (!res.ok) {
            const errBody = await res.text().catch(() => '')
            lastErr = new Error(`Gemini Vector Studio (${candidateModel}) returned HTTP ${res.status}: ${errBody.slice(0, 140)}`)
            continue
          }

          onProgress?.({ progress: 0.75, message: 'Rasterizing & sanitizing SVG layers…' })
          const data = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
          }
          const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('\n') ?? ''
          svg = extractAndSanitizeSvg(text, width, height)
          if (svg) break
          lastErr = new Error('Gemini Vector Studio did not return a valid SVG illustration.')
        } catch (err) {
          if (signal?.aborted) throw err
          lastErr = err instanceof Error ? err : new Error('Gemini Vector Studio failed.')
        }
      }

      if (!svg) {
        throw lastErr ?? new Error('Gemini Vector Studio did not return a valid SVG illustration.')
      }

      urls.push(`data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`)
    }

    onProgress?.({ progress: 0.92, message: 'Finalizing canvas…' })
    return { urls }
  }
}
