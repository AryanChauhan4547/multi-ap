import { LOCAL_MOTION_SIZES, localMotionRenderSize, type LocalMotionSize } from '@/lib/local-motion-options'

const resolutions = [...LOCAL_MOTION_SIZES].sort((first, second) => pixelCount(second) - pixelCount(first))

function pixelCount(size: LocalMotionSize) {
  const [width, height] = dimensions(size)
  return width * height
}

function dimensions(size: LocalMotionSize) {
  return size.split('x').map(Number)
}

function resolutionLabel(size: LocalMotionSize) {
  const [width, height] = dimensions(size)
  const shortEdge = Math.min(width, height)
  const tier = width === height || shortEdge < 360 ? '' : shortEdge === 2160 ? '4K · ' : `${shortEdge}p · `
  return `${tier}${width} × ${height}`
}

function resolutionGroup(size: LocalMotionSize) {
  const [width, height] = dimensions(size)
  if (localMotionRenderSize(size) === size) return 'preview'
  if (width === height) return 'square'
  return width > height ? 'landscape' : 'portrait'
}

const sections = [
  { id: 'landscape', label: 'Landscape · 16:9', use: 'Widescreen video for monitors, TVs, and presentations.' },
  { id: 'portrait', label: 'Portrait · 9:16', use: 'Vertical video for mobile viewing, Shorts, and Reels.' },
  { id: 'square', label: 'Square · 1:1', use: 'Square video for feeds and layouts that need equal width and height.' },
  { id: 'preview', label: 'Native previews', use: 'Check the prompt and motion at the model’s render size before exporting a larger clip.' },
] as const

export function LocalMotionResolution({ value, onChange, disabled }: {
  value: LocalMotionSize
  onChange: (value: LocalMotionSize) => void
  disabled: boolean
}) {
  const renderSize = localMotionRenderSize(value)
  const section = sections.find(section => section.id === resolutionGroup(value))
  const [width, height] = dimensions(value)
  const [renderWidth, renderHeight] = dimensions(renderSize)
  const padded = width * renderHeight !== height * renderWidth

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <label className="block text-sm font-medium">
        Export resolution
        <select
          className="mt-2 block w-full rounded-lg border border-border bg-background p-2"
          value={value}
          onChange={event => onChange(event.target.value as LocalMotionSize)}
          disabled={disabled}
        >
          {sections.map(section => (
            <optgroup key={section.id} label={section.label}>
              {resolutions.filter(size => resolutionGroup(size) === section.id).map(size => (
                <option key={size} value={size}>{resolutionLabel(size)}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="mt-3 space-y-1 text-xs text-text-secondary" aria-live="polite">
        <p className="text-sm font-medium text-text-primary">{section?.label} · {resolutionLabel(value)}</p>
        <p>{section?.use}</p>
        <p>
          About 1 second · 16 fps · MP4 · {renderSize === value
            ? 'Rendered at export resolution'
            : `Upscaled from ${renderSize.replace('x', ' × ')}`}
        </p>
        {padded && <p>Black bars fill the canvas where needed to preserve the original proportions.</p>}
      </div>
    </div>
  )
}
