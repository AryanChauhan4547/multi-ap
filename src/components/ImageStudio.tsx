'use client'

import Image from 'next/image'
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import {
  ArrowDownLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Image as ImageIcon,
  Link2,
  Maximize2,
  PanelLeft,
  PanelRight,
  Plus,
  RefreshCw,
  RotateCw,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import styles from './ImageStudio.module.css'
import { consumeMediaStream } from '@/lib/media-stream'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { InlineAutoEnhance } from '@/components/prompt-intelligence/InlineAutoEnhance'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { PixelDissolve } from '@/components/motion/transitions/PixelDissolve'
import { CircularIrisTransition } from '@/components/motion/transitions/CircularIrisTransition'
import { ImageLensZoom } from '@/components/motion/galleries/ImageLensZoom'
import { CursorImageLens } from '@/components/motion/cursor-physics/CursorImageLens'
import { UsageRings } from '@/components/usage-rings'
import { useMotion } from '@/providers/MotionProvider'
import { usePresenceState } from '@/lib/motion/presence'

const FluidShaderDistortion = lazy(() =>
  import('@/components/motion/webgl/FluidShaderDistortion').then((m) => ({
    default: m.FluidShaderDistortion,
  })),
)

interface GeneratedImage {
  url: string
  revisedPrompt?: string
}

type ImageSize = '256x256' | '512x512' | '1024x1024' | '1792x1024' | '1024x1792'
type AspectRatioPreset = '1:1' | '16:9' | '9:16' | '4:3' | '3:4'
type QualityOption = 'standard' | 'hd'
type StyleOption = 'vivid' | 'natural'

interface SessionHistoryItem {
  id: string
  prompt: string
  negativePrompt?: string
  modelName: string
  size: ImageSize
  aspectRatio: AspectRatioPreset
  quality: QualityOption
  style: StyleOption
  seed?: number
  images: GeneratedImage[]
  timestamp: number
}

interface ImageStudioState {
  phase: 'idle' | 'generating' | 'complete' | 'error'
  message: string
  progress: number
  images: GeneratedImage[]
  error: string | null
}

interface Model {
  id: string
  displayName: string
  providerModelId: string
  capabilities: unknown
  provider: { key: string; name: string; costCurrency: string }
}

interface InspectedAsset {
  url: string
  prompt: string
  negativePrompt?: string
  revisedPrompt?: string
  modelName: string
  size: ImageSize
  aspectRatio: AspectRatioPreset
  quality: QualityOption
  style: StyleOption
  seed?: number
  timestamp: number
  index: number
}

interface QuickCanvasEdits {
  cropAspect: 'original' | '1:1' | '16:9' | '9:16' | '4:3'
  rotate: 0 | 90 | 180 | 270
  brightness: number
  contrast: number
  saturation: number
}

const DEFAULT_CANVAS_EDITS: QuickCanvasEdits = {
  cropAspect: 'original',
  rotate: 0,
  brightness: 100,
  contrast: 100,
  saturation: 100,
}

const ASPECT_RATIOS: ReadonlyArray<{
  id: AspectRatioPreset
  label: string
  defaultSize: ImageSize
  hint: string
}> = [
  { id: '1:1', label: '1:1', defaultSize: '1024x1024', hint: 'Square (1024×1024)' },
  { id: '16:9', label: '16:9', defaultSize: '1792x1024', hint: 'Widescreen (1792×1024)' },
  { id: '9:16', label: '9:16', defaultSize: '1024x1792', hint: 'Vertical (1024×1792)' },
  { id: '4:3', label: '4:3', defaultSize: '1792x1024', hint: 'Landscape (maps to 1792×1024)' },
  { id: '3:4', label: '3:4', defaultSize: '1024x1792', hint: 'Portrait (maps to 1024×1792)' },
]

const SIZE_OPTIONS: ReadonlyArray<{ value: ImageSize; label: string; aspect: AspectRatioPreset }> = [
  { value: '1024x1024', label: '1024 × 1024 (Square)', aspect: '1:1' },
  { value: '1792x1024', label: '1792 × 1024 (Landscape)', aspect: '16:9' },
  { value: '1024x1792', label: '1024 × 1792 (Portrait)', aspect: '9:16' },
  { value: '512x512', label: '512 × 512 (Compact)', aspect: '1:1' },
  { value: '256x256', label: '256 × 256 (Draft)', aspect: '1:1' },
]

const STARTERS = [
  {
    label: 'Still life',
    prompt:
      'A matte blue ceramic teapot on a walnut table, soft north-facing window daylight, subtle contact shadows, editorial still-life photography',
  },
  {
    label: 'Architecture',
    prompt:
      'Minimalist brutalist concrete pavilion overlooking calm coastal water at dusk, crisp architectural lines, soft overcast sky, 35mm lens',
  },
  {
    label: 'Product studio',
    prompt:
      'Studio product photograph of an anodized aluminum mechanical keyboard on brushed slate, controlled key light, crisp bevel highlights',
  },
  {
    label: 'Editorial',
    prompt:
      'Editorial still life of an amber glass bottle resting on folded architectural vellum paper, directional studio shadow, neutral palette',
  },
  {
    label: 'Portrait',
    prompt:
      'Intimate medium-format portrait in golden hour rim light, natural skin texture, shallow depth of field, 85mm f/1.4 lens, film grain',
  },
  {
    label: '3D Glass',
    prompt:
      'Abstract iridescent frosted glass sculpture floating in a clean studio void, soft caustics, subtle subsurface scattering, Octane render',
  },
  {
    label: 'Cyberpunk',
    prompt:
      'Rain-slicked Tokyo alley at midnight with glowing neon kanji reflections on wet asphalt, volumetric mist, anamorphic 35mm cinematic frame',
  },
  {
    label: 'Anime',
    prompt:
      'Hand-painted anime background of a quiet hillside train station at sunset, warm cumulous clouds, Makoto Shinkai inspired lighting',
  },
  {
    label: 'Macro',
    prompt:
      'Extreme macro photograph of morning dewdrops on a dark emerald fern leaf, crisp refraction, soft bokeh background, natural morning light',
  },
  {
    label: 'Fashion',
    prompt:
      'High-fashion lookbook shot in a sunlit limestone courtyard, structured tailored trench coat, sharp geometric shadows, Leica M11',
  },
] as const

const STYLE_MODIFIERS = [
  { label: 'Photorealistic', phrase: 'photorealistic', category: 'Aesthetic', swatch: 'from-slate-700 via-zinc-500 to-stone-300' },
  { label: 'Cinematic', phrase: 'cinematic lighting', category: 'Lighting', swatch: 'from-amber-600 via-rose-600 to-indigo-900' },
  { label: 'Golden Hour', phrase: 'golden hour rim light', category: 'Lighting', swatch: 'from-amber-400 via-orange-500 to-rose-500' },
  { label: 'Studio Softbox', phrase: 'studio softbox lighting', category: 'Lighting', swatch: 'from-zinc-200 via-slate-400 to-zinc-700' },
  { label: '35mm Film', phrase: '35mm film grain', category: 'Camera', swatch: 'from-emerald-700 via-teal-600 to-amber-500' },
  { label: '8K Detail', phrase: 'ultra-detailed 8k', category: 'Camera', swatch: 'from-cyan-500 via-blue-600 to-violet-700' },
  { label: 'Volumetric', phrase: 'volumetric atmosphere', category: 'Lighting', swatch: 'from-indigo-500 via-purple-600 to-slate-900' },
  { label: 'Minimalist', phrase: 'clean minimalist composition', category: 'Aesthetic', swatch: 'from-stone-200 via-neutral-300 to-stone-500' },
] as const

type StyleCategory = 'All' | 'Lighting' | 'Camera' | 'Aesthetic'
type InspectorTab = 'history' | 'properties' | 'generation'

const HISTORY_STORAGE_KEY = 'omniai-image-history'

function renderQuickEditsToCanvas(
  img: HTMLImageElement,
  canvas: HTMLCanvasElement,
  edits: QuickCanvasEdits,
) {
  const naturalW = img.naturalWidth || 1024
  const naturalH = img.naturalHeight || 1024

  let cropW = naturalW
  let cropH = naturalH
  if (edits.cropAspect !== 'original') {
    const [rw, rh] = edits.cropAspect.split(':').map(Number)
    const targetRatio = rw / rh
    if (naturalW / naturalH > targetRatio) {
      cropH = naturalH
      cropW = Math.round(naturalH * targetRatio)
    } else {
      cropW = naturalW
      cropH = Math.round(naturalW / targetRatio)
    }
  }

  const sx = Math.round((naturalW - cropW) / 2)
  const sy = Math.round((naturalH - cropH) / 2)
  const rotated = edits.rotate === 90 || edits.rotate === 270
  canvas.width = rotated ? cropH : cropW
  canvas.height = rotated ? cropW : cropH

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.save()
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.filter = `brightness(${edits.brightness}%) contrast(${edits.contrast}%) saturate(${edits.saturation}%)`
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate((edits.rotate * Math.PI) / 180)
  ctx.drawImage(img, sx, sy, cropW, cropH, -cropW / 2, -cropH / 2, cropW, cropH)
  ctx.restore()
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500)
}

async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    if (!src.startsWith('data:')) img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Image could not be loaded for canvas export.'))
    img.src = src
  })
}

export function ImageStudio({ models = [] }: { models?: Model[] }) {
  const [prompt, setPrompt] = useState('')
  const [negativePrompt, setNegativePrompt] = useState('')
  const [modelId, setModelId] = useState('')
  const [aspectRatio, setAspectRatio] = useState<AspectRatioPreset>('1:1')
  const [size, setSize] = useState<ImageSize>('1024x1024')
  const [quality, setQuality] = useState<QualityOption>('standard')
  const [style, setStyle] = useState<StyleOption>('vivid')
  const [n, setN] = useState(1)
  const [seed, setSeed] = useState<number | ''>('')

  const [enhancing, setEnhancing] = useState(false)
  const [enhanceError, setEnhanceError] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [dockOpen, setDockOpen] = useState(true)
  const [inspectorOpen, setInspectorOpen] = useState(true)
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('history')
  const [styleSearch, setStyleSearch] = useState('')
  const [styleCategory, setStyleCategory] = useState<StyleCategory>('All')
  const [canvasZoom, setCanvasZoom] = useState<number>(1)
  const [activeRunMeta, setActiveRunMeta] = useState<Omit<SessionHistoryItem, 'id' | 'images'> | null>(null)

  const [state, setState] = useState<ImageStudioState>({
    phase: 'idle',
    message: '',
    progress: 0,
    images: [],
    error: null,
  })
  const [currentImageIndex, setCurrentImageIndex] = useState(0)

  const [history, setHistory] = useState<SessionHistoryItem[]>([])
  const [historyLoaded, setHistoryLoaded] = useState(false)

  const [inspected, setInspected] = useState<InspectedAsset | null>(null)
  const [fullscreenIndex, setFullscreenIndex] = useState<number | null>(null)
  const [lastFullscreenIndex, setLastFullscreenIndex] = useState<number>(0)
  const { effectiveQuality } = useMotion()
  const isStaticMotion = effectiveQuality === 'static'
  const isFullscreenOpen = fullscreenIndex !== null && Boolean(state.images[fullscreenIndex ?? -1])
  if (fullscreenIndex !== null && fullscreenIndex !== lastFullscreenIndex) {
    setLastFullscreenIndex(fullscreenIndex)
  }
  const fullscreenPresence = usePresenceState(isFullscreenOpen, 220)
  const resolvedFullscreenIndex = fullscreenIndex ?? lastFullscreenIndex
  const [canvasEdits, setCanvasEdits] = useState<QuickCanvasEdits>(DEFAULT_CANVAS_EDITS)
  const [canvasReady, setCanvasReady] = useState(false)
  const [canvasError, setCanvasError] = useState('')
  const inspectCanvasRef = useRef<HTMLCanvasElement>(null)

  const rightRailRef = useRef<HTMLDivElement>(null)
  const promptRef = useRef<HTMLTextAreaElement>(null)
  const abortControllerRef = useRef<AbortController | null>(null)

  const selectedModel = useMemo(
    () =>
      models.find((model) => model.id === modelId) ??
      models.find((model) => model.provider.key === 'local-z-image') ??
      models.find((model) => model.providerModelId === 'sana') ??
      models[0],
    [models, modelId],
  )

  useEffect(() => () => abortControllerRef.current?.abort(), [])

  useEffect(() => {
    try {
      const stored = localStorage.getItem(HISTORY_STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (Array.isArray(parsed)) {
          setHistory(
            parsed.map((item, idx) => ({
              id: typeof item.id === 'string' ? item.id : `legacy-${item.timestamp ?? idx}-${idx}`,
              prompt: String(item.prompt ?? ''),
              negativePrompt: typeof item.negativePrompt === 'string' ? item.negativePrompt : undefined,
              modelName: typeof item.modelName === 'string' ? item.modelName : 'Image Model',
              size: (item.size as ImageSize) || '1024x1024',
              aspectRatio: (item.aspectRatio as AspectRatioPreset) || '1:1',
              quality: (item.quality as QualityOption) || 'standard',
              style: (item.style as StyleOption) || 'vivid',
              seed: typeof item.seed === 'number' ? item.seed : undefined,
              images: Array.isArray(item.images) ? item.images : [],
              timestamp: typeof item.timestamp === 'number' ? item.timestamp : Date.now(),
            })),
          )
        }
      }
    } catch {
      // ignore corrupted localStorage history
    }
    setHistoryLoaded(true)
  }, [])

  useEffect(() => {
    if (!historyLoaded) return
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 40)))
    } catch {
      // ignore quota errors
    }
  }, [history, historyLoaded])

  const drawInspectCanvas = useCallback(async () => {
    if (!inspected || !inspectCanvasRef.current) return
    setCanvasError('')
    try {
      const img = await loadImageElement(inspected.url)
      if (!inspectCanvasRef.current) return
      renderQuickEditsToCanvas(img, inspectCanvasRef.current, canvasEdits)
      setCanvasReady(true)
    } catch {
      setCanvasReady(false)
      setCanvasError('Cross-origin image cannot be previewed on local canvas; direct download remains available.')
    }
  }, [inspected, canvasEdits])

  useEffect(() => {
    if (!inspected) {
      setCanvasReady(false)
      setCanvasError('')
      return
    }
    void drawInspectCanvas()
  }, [inspected, drawInspectCanvas])

  const markCopied = (key: string) => {
    setCopiedId(key)
    window.setTimeout(() => {
      setCopiedId((cur) => (cur === key ? null : cur))
    }, 1800)
  }

  const copyText = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value)
      markCopied(key)
    } catch {
      // ignore clipboard denial
    }
  }

  const selectAspectRatio = (nextAspect: AspectRatioPreset) => {
    setAspectRatio(nextAspect)
    const preset = ASPECT_RATIOS.find((item) => item.id === nextAspect)
    if (preset) {
      if (nextAspect === '1:1' && (size === '256x256' || size === '512x512' || size === '1024x1024')) {
        return
      }
      setSize(preset.defaultSize)
    }
  }

  const selectSize = (nextSize: ImageSize) => {
    setSize(nextSize)
    const match = SIZE_OPTIONS.find((item) => item.value === nextSize)
    if (match) setAspectRatio(match.aspect)
  }

  const applyStarter = (starterPrompt: string) => {
    setPrompt(starterPrompt)
    setEnhanceError('')
    promptRef.current?.focus()
  }

  const surprisePrompt = () => {
    const candidates = STARTERS.filter((s) => s.prompt !== prompt.trim())
    const pool = candidates.length > 0 ? candidates : STARTERS
    const pick = pool[Math.floor(Math.random() * pool.length)]
    if (pick) applyStarter(pick.prompt)
  }

  const hasModifier = (phrase: string) =>
    prompt.toLowerCase().includes(phrase.toLowerCase())

  const toggleModifier = (phrase: string) => {
    setEnhanceError('')
    setPrompt((prev) => {
      const lower = prev.toLowerCase()
      const target = phrase.toLowerCase()
      if (lower.includes(target)) {
        const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        return prev
          .replace(new RegExp(`\\s*,?\\s*${escaped}`, 'ig'), '')
          .replace(/^,\s*/, '')
          .replace(/\s{2,}/g, ' ')
          .trim()
      }
      const trimmed = prev.trim()
      if (!trimmed) return phrase
      return trimmed.endsWith(',') ? `${trimmed} ${phrase}` : `${trimmed}, ${phrase}`
    })
    promptRef.current?.focus()
  }

  const abortGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
    setState((prev) => ({
      ...prev,
      phase: prev.images.length > 0 ? 'complete' : 'idle',
      message: 'Generation cancelled.',
    }))
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!prompt.trim() || !selectedModel || enhancing || abortControllerRef.current) return
    setCurrentImageIndex(0)

    const cleanPrompt = prompt.trim()
    const cleanNeg = negativePrompt.trim()
    const compiledPrompt = cleanNeg
      ? `${cleanPrompt}\n\nAvoid: ${cleanNeg}`.slice(0, 8000)
      : cleanPrompt
    const parsedSeed = seed !== '' && Number.isFinite(Number(seed)) ? Number(seed) : undefined

    const runMeta: Omit<SessionHistoryItem, 'id' | 'images'> = {
      prompt: cleanPrompt,
      negativePrompt: cleanNeg || undefined,
      modelName: selectedModel.displayName,
      size,
      aspectRatio,
      quality,
      style,
      seed: parsedSeed,
      timestamp: Date.now(),
    }
    setActiveRunMeta(runMeta)

    const controller = new AbortController()
    abortControllerRef.current = controller

    setState({
      phase: 'generating',
      message: `Dispatching to ${selectedModel.displayName}…`,
      progress: 0.08,
      images: [],
      error: null,
    })
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('omni:usage-optimistic', {
          detail: {
            modelId: selectedModel.id,
            providerKey: selectedModel.provider.key,
            requests: isLocalModel ? 1 : n,
          },
        }),
      )
      window.dispatchEvent(
        new CustomEvent('omni:telemetry-track', {
          detail: {
            type: 'image_generate',
            label: `Generated image via ${selectedModel.displayName}`,
            metadata: {
              modelName: selectedModel.displayName,
              provider: selectedModel.provider.key,
              aspectRatio,
              size,
              style,
              count: isLocalModel ? 1 : n,
            },
          },
        }),
      )
    }

    try {
      const response = await fetch('/api/image/generate', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          prompt: compiledPrompt,
          modelId: selectedModel.id,
          size,
          quality,
          style,
          n: selectedModel.provider.key === 'local-z-image' ? 1 : n,
          ...(parsedSeed !== undefined ? { seed: parsedSeed } : {}),
        }),
      })

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: 'Generation failed' }))
        throw new Error(err.error || 'Generation request failed')
      }

      await consumeMediaStream(response, (data) => {
        setState((prev) => {
          switch (data.type) {
            case 'phase':
              return { ...prev, message: data.message, progress: data.progress ?? prev.progress }
            case 'complete':
              return {
                ...prev,
                phase: 'complete',
                progress: 1,
                message: 'Generation complete',
                images: data.images,
              }
            case 'error':
              return { ...prev, phase: 'error', error: data.message }
            default:
              return prev
          }
        })

        if (data.type === 'complete' && Array.isArray(data.images) && data.images.length > 0) {
          const resolvedModelId = typeof (data as { modelId?: unknown }).modelId === 'string'
            ? (data as { modelId: string }).modelId
            : null
          const resolvedModelName = typeof (data as { model?: unknown }).model === 'string'
            ? (data as { model: string }).model
            : runMeta.modelName
          if (resolvedModelId && resolvedModelId !== selectedModel.id) {
            setModelId(resolvedModelId)
          }
          const item: SessionHistoryItem = {
            id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}`,
            ...runMeta,
            modelName: resolvedModelName,
            images: data.images,
          }
          setHistory((prev) => [item, ...prev].slice(0, 40))
        }
      })
    } catch (error) {
      if (controller.signal.aborted) return
      setState((prev) => ({
        ...prev,
        phase: 'error',
        error: error instanceof Error ? error.message : 'Generation failed',
      }))
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null
    }
  }

  const clearResults = () => {
    setState({
      phase: 'idle',
      message: '',
      progress: 0,
      images: [],
      error: null,
    })
    setPrompt('')
    setNegativePrompt('')
    setEnhanceError('')
    setCurrentImageIndex(0)
    setActiveRunMeta(null)
  }

  const enhancePrompt = async () => {
    if (!prompt.trim() || enhancing) return
    setEnhanceError('')
    setEnhancing(true)
    const snapshot = prompt
    try {
      const response = await fetch('/api/chat/enhance', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt: snapshot, context: 'image' }),
      })
      const result = await response.json()
      if (!response.ok || typeof result.enhanced !== 'string') {
        throw new Error(result.error || 'Could not enhance the prompt.')
      }
      setPrompt((current) => (current === snapshot ? result.enhanced.slice(0, 8000) : current))
    } catch (error) {
      setEnhanceError(error instanceof Error ? error.message : 'Could not enhance the prompt.')
    } finally {
      setEnhancing(false)
    }
  }

  const downloadImageAs = async (
    url: string,
    format: 'png' | 'webp',
    filenameBase: string,
    useCanvas?: HTMLCanvasElement | null,
  ) => {
    const filename = `${filenameBase}.${format}`
    try {
      if (useCanvas && canvasReady) {
        const blob = await new Promise<Blob | null>((resolve) =>
          useCanvas.toBlob(resolve, `image/${format}`, format === 'webp' ? 0.92 : undefined),
        )
        if (blob) {
          triggerBlobDownload(blob, filename)
          return
        }
      }

      if (format === 'webp' || !url.startsWith(`data:image/${format}`)) {
        try {
          const img = await loadImageElement(url)
          const offscreen = document.createElement('canvas')
          offscreen.width = img.naturalWidth || 1024
          offscreen.height = img.naturalHeight || 1024
          const ctx = offscreen.getContext('2d')
          if (ctx) {
            ctx.drawImage(img, 0, 0)
            const blob = await new Promise<Blob | null>((resolve) =>
              offscreen.toBlob(resolve, `image/${format}`, format === 'webp' ? 0.92 : undefined),
            )
            if (blob) {
              triggerBlobDownload(blob, filename)
              return
            }
          }
        } catch {
          // Fall back to direct blob/data download below
        }
      }

      if (url.startsWith('data:image/')) {
        const link = document.createElement('a')
        link.href = url
        link.download = filename
        document.body.append(link)
        link.click()
        link.remove()
        return
      }

      const response = await fetch(url)
      if (!response.ok) throw new Error('Download failed')
      triggerBlobDownload(await response.blob(), filename)
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer')
    }
  }

  const openInspectModal = (
    image: GeneratedImage,
    index: number,
    meta?: {
      prompt: string
      negativePrompt?: string
      modelName: string
      size: ImageSize
      aspectRatio: AspectRatioPreset
      quality: QualityOption
      style: StyleOption
      seed?: number
      timestamp: number
    },
  ) => {
    setCanvasEdits(DEFAULT_CANVAS_EDITS)
    setInspected({
      url: image.url,
      revisedPrompt: image.revisedPrompt,
      prompt: meta?.prompt ?? activeRunMeta?.prompt ?? prompt,
      negativePrompt: meta?.negativePrompt ?? activeRunMeta?.negativePrompt,
      modelName: meta?.modelName ?? activeRunMeta?.modelName ?? selectedModel?.displayName ?? 'Image Model',
      size: meta?.size ?? activeRunMeta?.size ?? size,
      aspectRatio: meta?.aspectRatio ?? activeRunMeta?.aspectRatio ?? aspectRatio,
      quality: meta?.quality ?? activeRunMeta?.quality ?? quality,
      style: meta?.style ?? activeRunMeta?.style ?? style,
      seed: meta?.seed ?? activeRunMeta?.seed,
      timestamp: meta?.timestamp ?? activeRunMeta?.timestamp ?? Date.now(),
      index,
    })
  }

  const openFullscreenViewer = (index: number) => {
    if (index < 0 || index >= state.images.length) return
    setFullscreenIndex(index)
  }

  const isGenerating = state.phase === 'generating'
  const currentImage = state.images[currentImageIndex]
  const isLocalModel = selectedModel?.provider.key === 'local-z-image'

  const sessionTiles = useMemo(
    () =>
      history.flatMap((entry) =>
        entry.images.map((img, idx) => ({
          entry,
          img,
          idx,
          key: `${entry.id}-${idx}`,
        })),
      ),
    [history],
  )

  const removeHistoryImage = useCallback((targetKey: string, targetUrl: string) => {
    setHistory((prev) =>
      prev
        .map((entry) => ({
          ...entry,
          images: entry.images.filter((img, idx) => `${entry.id}-${idx}` !== targetKey && img.url !== targetUrl),
        }))
        .filter((entry) => entry.images.length > 0),
    )
    setState((prev) => {
      if (!prev.images.some((img) => img.url === targetUrl)) return prev
      const remaining = prev.images.filter((img) => img.url !== targetUrl)
      if (remaining.length === 0) {
        return { phase: 'idle', message: '', progress: 0, images: [], error: null }
      }
      return { ...prev, images: remaining }
    })
    setInspected((prev) => (prev?.url === targetUrl ? null : prev))
  }, [])

  const hasAdvancedOverrides =
    Boolean(negativePrompt.trim()) ||
    quality !== 'standard' ||
    style !== 'vivid' ||
    n > 1 ||
    seed !== ''

  return (
    <div className={styles.studio} data-section="image-studio">
      <div className={styles.frame}>
        <div className={styles.toolbar}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--omni-border)] bg-[var(--omni-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--omni-text)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--omni-section-accent)]" aria-hidden="true" />
              {selectedModel ? selectedModel.displayName : 'No model selected'}
            </span>
            <span className="rounded-full border border-[var(--omni-border)] bg-[var(--omni-surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--omni-text-muted)]">
              {aspectRatio} · {size}
            </span>
            <span className="hidden rounded-full border border-[var(--omni-border)] bg-[var(--omni-surface)] px-2.5 py-1 text-[11px] capitalize text-[var(--omni-text-muted)] sm:inline-flex">
              {quality} · {style}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <UsageRings
              mode="image"
              selectedModel={selectedModel ?? null}
              allModels={models}
              refreshKey={`${state.phase}-${state.images.length}`}
            />
            <button
              type="button"
              onClick={() => setDockOpen((v) => !v)}
              aria-pressed={dockOpen}
              title={dockOpen ? 'Collapse creation dock' : 'Expand creation dock'}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] px-2.5 text-xs font-medium text-[var(--omni-text-muted)] transition-colors hover:border-[var(--omni-section-border)] hover:text-[var(--omni-text)]"
            >
              <PanelLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{dockOpen ? 'Hide Dock' : 'Creation Dock'}</span>
            </button>
            <button
              type="button"
              onClick={() => setInspectorOpen((v) => !v)}
              aria-pressed={inspectorOpen}
              title={inspectorOpen ? 'Collapse inspector' : 'Expand inspector'}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] px-2.5 text-xs font-medium text-[var(--omni-text-muted)] transition-colors hover:border-[var(--omni-section-border)] hover:text-[var(--omni-text)]"
            >
              <PanelRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{inspectorOpen ? 'Hide Inspector' : 'Inspector'}</span>
            </button>
            {history.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isGenerating}
                onClick={() => setHistory([])}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear Session ({sessionTiles.length})
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isGenerating || enhancing}
              onClick={() => {
                clearResults()
                promptRef.current?.focus()
              }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New Canvas
            </Button>
          </div>
        </div>

        <div
          className={`${styles.workspace} ${
            !dockOpen && !inspectorOpen
              ? styles.workspaceCanvasOnly
              : !dockOpen
                ? styles.workspaceNoLeft
                : !inspectorOpen
                  ? styles.workspaceNoRight
                  : ''
          }`}
        >
          {/* Left Pane: Control Rail */}
          {dockOpen && (
          <form className={`${styles.workbench} omni-ambient-panel`} onSubmit={handleSubmit}>
            <div className="omni-top-hairline" aria-hidden="true" />
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--omni-border)] pb-3">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--omni-section-border)] bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)]">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold tracking-tight text-[var(--omni-text)]">
                      Creative Prompt
                    </p>
                    <p className="text-[11px] text-[var(--omni-text-muted)]">
                      {selectedModel ? selectedModel.provider.name : 'Select a model below'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={surprisePrompt}
                    disabled={isGenerating || enhancing}
                    title="Load a random creative prompt"
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-2 py-1 text-[11px] font-medium text-[var(--omni-text-muted)] transition-colors hover:border-[var(--omni-section-border)] hover:text-[var(--omni-text)] disabled:pointer-events-none disabled:opacity-45"
                  >
                    <Shuffle className="h-3 w-3" aria-hidden="true" />
                    Surprise
                  </button>
                  <button
                    type="button"
                    onClick={enhancePrompt}
                    disabled={!prompt.trim() || isGenerating || enhancing}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--omni-section-border)] bg-[var(--omni-section-accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--omni-section-accent)] transition-all hover:brightness-110 disabled:pointer-events-none disabled:opacity-45"
                  >
                    <Wand2 className="h-3 w-3" aria-hidden="true" />
                    {enhancing ? 'Enhancing…' : 'Enhance'}
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <Label htmlFor="image-studio-prompt" className="text-xs font-semibold text-[var(--omni-text)]">
                    Describe your image
                  </Label>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--omni-text-subtle)]">
                    {prompt.length.toLocaleString()} / 8,000
                  </span>
                </div>
                <textarea
                  ref={promptRef}
                  id="image-studio-prompt"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      e.preventDefault()
                      e.currentTarget.form?.requestSubmit()
                    }
                  }}
                  placeholder="Describe subject, lighting, lens, materials, and composition…"
                  disabled={isGenerating}
                  maxLength={8000}
                  rows={state.phase === 'idle' ? 5 : 4}
                  className="omni-recessed-input w-full resize-y rounded-2xl p-3.5 text-sm leading-relaxed focus:border-rose-400/70 focus:ring-rose-500/20 disabled:opacity-50"
                />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <InlineAutoEnhance
                    value={prompt}
                    onApply={(next) => setPrompt(next.slice(0, 8000))}
                    workspace="image"
                    targetFamily="image-diffusion"
                    maxLength={8000}
                    disabled={isGenerating}
                    compact
                  />
                  <span className="text-[11px] text-[var(--omni-text-subtle)]">⌘/Ctrl + Enter</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {STARTERS.map((starter) => (
                    <button
                      key={starter.label}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => applyStarter(starter.prompt)}
                      className="inline-flex items-center rounded-full border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--omni-text-muted)] transition-all hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-300 disabled:opacity-50"
                    >
                      {starter.label}
                    </button>
                  ))}
                </div>
                {enhanceError && (
                  <p className="mt-1.5 text-xs text-[var(--omni-danger)]" role="alert">
                    {enhanceError}
                  </p>
                )}

                <div className="mt-2.5 border-t border-[var(--omni-border)]/70 pt-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[var(--omni-text)]">
                      Visual Style Browser
                    </span>
                    <div className="flex items-center gap-1">
                      {(['All', 'Lighting', 'Camera', 'Aesthetic'] as const).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setStyleCategory(cat)}
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                            styleCategory === cat
                              ? 'bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)]'
                              : 'text-[var(--omni-text-subtle)] hover:text-[var(--omni-text)]'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="relative mb-2">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--omni-text-subtle)]" aria-hidden="true" />
                    <input
                      type="search"
                      value={styleSearch}
                      onChange={(e) => setStyleSearch(e.target.value)}
                      placeholder="Filter styles (e.g. film, lighting)…"
                      aria-label="Filter visual styles"
                      className="h-7 w-full rounded-lg border border-[var(--omni-border)] bg-[var(--omni-canvas)] pl-7 pr-2 text-[11px] text-[var(--omni-text)] outline-none placeholder:text-[var(--omni-text-subtle)] focus:border-[var(--omni-section-accent)]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {STYLE_MODIFIERS.filter((mod) => {
                      const matchesCat = styleCategory === 'All' || mod.category === styleCategory
                      const q = styleSearch.trim().toLowerCase()
                      const matchesQuery = !q || mod.label.toLowerCase().includes(q) || mod.phrase.toLowerCase().includes(q)
                      return matchesCat && matchesQuery
                    }).map((mod) => {
                      const active = hasModifier(mod.phrase)
                      return (
                        <button
                          key={mod.label}
                          type="button"
                          disabled={isGenerating}
                          aria-pressed={active}
                          onClick={() => toggleModifier(mod.phrase)}
                          className={`group flex cursor-pointer items-center gap-2 rounded-lg border p-1.5 text-left transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 active:scale-[0.97] disabled:opacity-50 ${
                            active
                              ? 'border-[var(--omni-section-accent)] bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)]'
                              : 'border-[var(--omni-border)] bg-[var(--omni-canvas)] text-[var(--omni-text-muted)] hover:border-[var(--omni-section-border)] hover:text-[var(--omni-text)]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`h-5 w-5 shrink-0 rounded-md bg-gradient-to-br ${mod.swatch} ring-1 ring-inset ring-white/15`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11px] font-medium leading-tight">{mod.label}</p>
                            <p className="truncate text-[9px] opacity-70">{mod.category}</p>
                          </div>
                          {active && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>

              {/* Model Selector */}
              <div data-motion-id="MOTION-000413" data-motion-tier="S">
                <Select
                  id="image-model"
                  label="Model"
                  value={selectedModel?.id ?? ''}
                  onChange={(e) => setModelId(e.target.value)}
                  disabled={isGenerating || !selectedModel}
                  className="h-9 text-xs"
                >
                  {!selectedModel && <option value="">No image models configured</option>}
                  {models.map((model) => {
                    const caps =
                      typeof model.capabilities === 'object' &&
                      model.capabilities !== null &&
                      !Array.isArray(model.capabilities)
                        ? (model.capabilities as Record<string, unknown>)
                        : null
                    const isFlagged = caps?.flagged === true
                    const suffix =
                      model.provider.key === 'gemini-vector-image'
                        ? ' [SVG Vector]'
                        : isFlagged
                          ? ' [Quota/Key]'
                          : ''
                    return (
                      <option key={model.id} value={model.id}>
                        {model.displayName} ({model.provider.name}){suffix}
                      </option>
                    )
                  })}
                </Select>
                {isLocalModel && (
                  <p className="mt-1 text-[11px] text-[var(--omni-text-muted)]">
                    Runs locally on this machine · Single image per request
                  </p>
                )}
                {!isLocalModel &&
                  typeof selectedModel?.capabilities === 'object' &&
                  selectedModel.capabilities !== null &&
                  !Array.isArray(selectedModel.capabilities) &&
                  typeof (selectedModel.capabilities as Record<string, unknown>).dailyLimit === 'number' && (
                    <p className="mt-1 text-[11px] text-[var(--omni-text-muted)]">
                      Daily limit: {String((selectedModel.capabilities as Record<string, unknown>).dailyLimit)} images / day
                    </p>
                  )}
                {typeof selectedModel?.capabilities === 'object' &&
                  selectedModel.capabilities !== null &&
                  !Array.isArray(selectedModel.capabilities) &&
                  typeof (selectedModel.capabilities as Record<string, unknown>).flagReason === 'string' && (
                    <p className="mt-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-1 text-[11px] leading-snug text-amber-700 dark:text-amber-300">
                      {String((selectedModel.capabilities as Record<string, unknown>).flagReason)}
                    </p>
                  )}
                {!selectedModel && (
                  <p className="mt-1.5 text-xs text-[var(--omni-danger)]" role="status">
                    An administrator must configure an image model before you can generate.
                  </p>
                )}
              </div>

              {/* Visual Aspect Ratio Chips */}
              <div data-motion-id="MOTION-000414" data-motion-tier="S+">
                <div className="mb-1.5 flex items-center justify-between">
                  <Label className="text-xs font-medium">Aspect Ratio</Label>
                  <span className="font-mono text-[11px] text-[var(--omni-text-subtle)]">{size}</span>
                </div>
                <div
                  role="group"
                  aria-label="Aspect ratio"
                  data-motion-id="MOTION-000178"
                  className="grid grid-cols-5 gap-1.5"
                >
                  {ASPECT_RATIOS.map((ratio) => {
                    const active = aspectRatio === ratio.id
                    const boxDims =
                      ratio.id === '1:1'
                        ? 'h-3.5 w-3.5'
                        : ratio.id === '16:9'
                          ? 'h-2.5 w-4'
                          : ratio.id === '9:16'
                            ? 'h-4 w-2.5'
                            : ratio.id === '4:3'
                              ? 'h-3 w-4'
                              : 'h-4 w-3'
                    return (
                      <button
                        key={ratio.id}
                        type="button"
                        disabled={isGenerating}
                        aria-pressed={active}
                        title={ratio.hint}
                        onClick={() => selectAspectRatio(ratio.id)}
                        className={`flex flex-col items-center justify-center gap-1 rounded-lg border py-1.5 font-mono text-[11px] font-medium transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omni-section-accent)] ${
                          active
                            ? 'border-[var(--omni-section-accent)] bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)] shadow-[0_0_0_1px_var(--omni-section-border)]'
                            : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 text-[var(--omni-text-muted)] hover:border-[var(--omni-section-border)] hover:bg-[var(--omni-section-accent-soft)]/40 hover:text-[var(--omni-text)]'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`rounded-[2px] border ${boxDims} ${
                            active ? 'border-[var(--omni-section-accent)] bg-[var(--omni-section-accent)]/20' : 'border-current opacity-60'
                          }`}
                        />
                        <span>{ratio.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Collapsible Advanced Settings */}
              <details className={`${styles.disclosure} rounded-lg border border-[var(--omni-border)] bg-[var(--omni-canvas)] px-3 py-2`}>
                <summary className="text-xs font-medium text-[var(--omni-text-muted)]">
                  <span>Advanced Settings</span>
                  {hasAdvancedOverrides && (
                    <span className="rounded bg-[var(--omni-section-accent-soft)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--omni-section-accent)]">
                      Custom
                    </span>
                  )}
                </summary>
                <div className="mt-3 space-y-3 pb-1">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <Select
                        id="image-quality"
                        label="Quality"
                        value={quality}
                        onChange={(e) => setQuality(e.target.value as QualityOption)}
                        disabled={isGenerating}
                        className="h-9 text-xs"
                      >
                        <option value="standard">Standard</option>
                        <option value="hd">HD</option>
                      </Select>
                    </div>

                    <div>
                      <Select
                        id="image-style"
                        label="Style"
                        value={style}
                        onChange={(e) => setStyle(e.target.value as StyleOption)}
                        disabled={isGenerating}
                        className="h-9 text-xs"
                      >
                        <option value="vivid">Vivid</option>
                        <option value="natural">Natural</option>
                      </Select>
                    </div>

                    <div className="col-span-2">
                      <Select
                        id="image-size"
                        label="Resolution"
                        value={size}
                        onChange={(e) => selectSize(e.target.value as ImageSize)}
                        disabled={isGenerating}
                        className="h-9 text-xs"
                      >
                        {SIZE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div>
                      <Select
                        id="image-count"
                        label="Images"
                        value={String(isLocalModel ? 1 : n)}
                        onChange={(e) => setN(Number(e.target.value))}
                        disabled={isGenerating || isLocalModel}
                        className="h-9 text-xs"
                      >
                        {[1, 2, 3, 4].map((count) => (
                          <option key={count} value={count}>
                            {count} {count === 1 ? 'image' : 'images'}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div>
                      <Label htmlFor="image-seed" className="mb-1.5 block text-xs font-medium">
                        Seed
                      </Label>
                      <div className="flex gap-1">
                        <Input
                          id="image-seed"
                          type="number"
                          min={0}
                          max={2147483647}
                          value={seed}
                          placeholder="Random"
                          onChange={(e) =>
                            setSeed(e.target.value === '' ? '' : Math.max(0, Math.min(2147483647, Number(e.target.value))))
                          }
                          disabled={isGenerating}
                          className="h-9 px-2.5 font-mono text-xs"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          disabled={isGenerating}
                          aria-label="Randomize seed"
                          title="Randomize seed"
                          onClick={() => setSeed(Math.floor(Math.random() * 2147483647))}
                          className="h-9 w-9 shrink-0"
                        >
                          <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="image-studio-negative-prompt" className="mb-1 block text-xs font-medium">
                      Negative Prompt
                    </Label>
                    <textarea
                      id="image-studio-negative-prompt"
                      aria-label="Negative prompt"
                      value={negativePrompt}
                      onChange={(e) => setNegativePrompt(e.target.value)}
                      placeholder="Elements to exclude (e.g., text, watermark, blurry background)…"
                      disabled={isGenerating}
                      maxLength={1000}
                      rows={2}
                      className="omni-recessed-input w-full resize-none rounded-lg p-2 text-xs"
                    />
                  </div>
                </div>
              </details>

              {/* Prominent Rose Primary CTA (always visible above the fold at 1440x900) */}
              <div className="pt-0.5">
                {isGenerating ? (
                  <Button type="button" variant="outline" onClick={abortGeneration} className="w-full">
                    <X className="h-4 w-4" aria-hidden="true" />
                    Cancel Generation
                  </Button>
                ) : (
                      <button
                        type="submit"
                        disabled={enhancing || !prompt.trim() || !selectedModel}
                        className="omni-gradient-btn h-10 w-full cursor-pointer rounded-xl py-0 text-sm font-semibold shadow-[0_6px_20px_-6px_var(--omni-section-accent)] transition-all duration-200 hover:-translate-y-[1px] hover:shadow-[0_10px_26px_-6px_var(--omni-section-accent)] active:translate-y-0 disabled:translate-y-0 disabled:cursor-not-allowed disabled:shadow-none"
                      >
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                        {n === 1 || isLocalModel ? 'Generate Image' : `Generate ${n} Images`}
                      </button>
                )}
              </div>
            </div>
          </form>
          )}

          {/* Center Pane: Dominant Preview Canvas (always visible with live aspect-ratio stage) */}
          <section className={styles.canvasColumn} aria-label="Image canvas">
            <div data-motion-id="MOTION-000179" className={`${styles.stageCard} omni-ambient-panel`}>
              <div className="omni-top-hairline" aria-hidden="true" />
              {/* Stage Header Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--omni-border)] px-4 py-2.5">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--omni-text)]">
                  <ImageIcon className="h-3.5 w-3.5 text-[var(--omni-section-accent)]" aria-hidden="true" />
                  <span>
                    {state.phase === 'complete' && state.images.length > 0
                      ? state.images.length === 1
                        ? 'Preview Stage'
                        : `Preview Stage (${currentImageIndex + 1} of ${state.images.length})`
                      : isGenerating
                        ? 'Generating'
                        : state.phase === 'error'
                          ? 'Generation Error'
                          : 'Canvas Stage'}
                  </span>
                </div>

                {state.phase === 'idle' && (
                  <span className="font-mono text-[11px] text-[var(--omni-text-subtle)]">
                    Live frame · {aspectRatio} ({size})
                  </span>
                )}

                {state.phase === 'complete' && state.images.length > 1 && (
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setCurrentImageIndex((i) => Math.max(0, i - 1))}
                      disabled={currentImageIndex === 0}
                      aria-label="Previous image"
                      className="h-7 w-7"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    <span className="w-10 text-center font-mono text-[11px] text-[var(--omni-text-muted)]">
                      {currentImageIndex + 1}/{state.images.length}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setCurrentImageIndex((i) => Math.min(state.images.length - 1, i + 1))}
                      disabled={currentImageIndex === state.images.length - 1}
                      aria-label="Next image"
                      className="h-7 w-7"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>

              {/* Idle Stage Body: Live Aspect-Ratio Frame + Quick-Start Prompts */}
              {state.phase === 'idle' && (
                <div className={styles.stageSurface}>
                  <div className={`${styles.stageReveal} flex w-full max-w-xl flex-col items-center gap-6 py-3`}>
                    <div
                      className={`relative flex w-full items-center justify-center overflow-hidden rounded-2xl border border-dashed border-[var(--omni-border-strong)] bg-[var(--omni-surface)]/70 p-6 text-center shadow-[0_12px_40px_-16px_rgba(0,0,0,0.45)] backdrop-blur-sm transition-all duration-300 ${
                        aspectRatio === '16:9'
                          ? 'aspect-video max-w-md'
                          : aspectRatio === '9:16'
                            ? 'aspect-[9/16] max-h-[300px] max-w-[180px]'
                            : aspectRatio === '4:3'
                              ? 'aspect-[4/3] max-w-sm'
                              : aspectRatio === '3:4'
                                ? 'aspect-[3/4] max-h-[300px] max-w-[230px]'
                                : 'aspect-square max-h-[280px] max-w-[280px]'
                      }`}
                    >
                      <div
                        data-motion-id="MOTION-000238"
                        className="absolute inset-0 overflow-hidden"
                        aria-hidden="true"
                      >
                        {state.images.length === 0 && (
                          <Suspense fallback={null}>
                            <FluidShaderDistortion
                              intensity={0.65}
                              className="h-full w-full min-h-0 rounded-none border-0 opacity-60 dark:opacity-70"
                            />
                          </Suspense>
                        )}
                      </div>
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[var(--omni-section-accent)]/8 via-transparent to-indigo-500/8" aria-hidden="true" />
                      <div className="pointer-events-none relative z-10 flex flex-col items-center gap-2.5 rounded-xl bg-[var(--omni-surface)]/70 px-4 py-3 backdrop-blur-xs">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--omni-section-border)] bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)] shadow-sm">
                          <Sparkles className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <p className="font-mono text-xs font-semibold tracking-tight text-[var(--omni-text)]">
                          {aspectRatio} · {size}
                        </p>
                        <p className="max-w-[215px] text-[11px] leading-relaxed text-[var(--omni-text-muted)]">
                          Describe your scene on the left or pick a starter below to render here.
                        </p>
                      </div>
                    </div>

                    <div className="w-full space-y-2.5">
                      <p className="text-center font-mono text-[10px] font-semibold uppercase tracking-widest text-[var(--omni-text-subtle)]">
                        Quick-Start Ideas
                      </p>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {STARTERS.slice(0, 6).map((starter) => (
                          <button
                            key={starter.label}
                            type="button"
                            disabled={isGenerating}
                            onClick={() => {
                              applyStarter(starter.prompt)
                              promptRef.current?.focus()
                            }}
                            className="group flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface)]/85 p-3 text-left backdrop-blur-sm transition-all duration-200 hover:-translate-y-[1px] hover:border-[var(--omni-section-accent)]/70 hover:bg-[var(--omni-surface-2)] hover:shadow-[0_8px_24px_-12px_var(--omni-section-accent)] disabled:opacity-50"
                          >
                            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)] transition-transform duration-200 group-hover:scale-105">
                              <Sparkles className="h-3 w-3" aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[var(--omni-text)]">{starter.label}</p>
                              <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-[var(--omni-text-muted)]">
                                {starter.prompt}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Stage Body */}
              {state.phase === 'complete' && currentImage && (
                <>
                  <div className={styles.stageSurface}>
                    <CircularIrisTransition open>
                    <PixelDissolve activeKey={`${currentImage.url}-${currentImageIndex}`}>
                    <ImageLensZoom>
                    <div className={`${styles.stageReveal} group relative max-w-full`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={currentImage.url}
                        alt={`Generated image ${currentImageIndex + 1}`}
                        decoding="async"
                        onClick={() => openFullscreenViewer(currentImageIndex)}
                        title="View image full screen"
                        style={{ transform: `scale(${canvasZoom})` }}
                        className="max-h-[60vh] max-w-full cursor-zoom-in rounded-xl border border-[var(--omni-border-strong)] bg-[var(--omni-surface)] object-contain shadow-[0_20px_50px_-15px_rgba(0,0,0,0.65)] transition-transform duration-300"
                      />
                      {/* Floating Contextual Canvas Toolbar */}
                      <div className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/15 bg-black/75 px-2 py-1 text-white shadow-xl backdrop-blur-md">
                        <button
                          type="button"
                          onClick={() => setCanvasZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                          aria-label="Zoom out"
                          title="Zoom out"
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/15"
                        >
                          <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setCanvasZoom(1)}
                          title="Reset zoom to Fit"
                          className="rounded-full px-2 font-mono text-[10px] hover:bg-white/15"
                        >
                          {Math.round(canvasZoom * 100)}%
                        </button>
                        <button
                          type="button"
                          onClick={() => setCanvasZoom((z) => Math.min(1.75, Number((z + 0.25).toFixed(2))))}
                          aria-label="Zoom in"
                          title="Zoom in"
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/15"
                        >
                          <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <span className="mx-0.5 h-3.5 w-[1px] bg-white/20" aria-hidden="true" />
                        <button
                          type="button"
                          onClick={() => openInspectModal(currentImage, currentImageIndex)}
                          aria-label="Canvas edit"
                          title="Inspect & Edit"
                          className="inline-flex h-6 items-center gap-1 rounded-full px-2 text-[10px] font-medium hover:bg-white/15"
                        >
                          <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openFullscreenViewer(currentImageIndex)}
                          aria-label="Quick full screen"
                          title="Full screen"
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/15"
                        >
                          <Maximize2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    </ImageLensZoom>
                    </PixelDissolve>
                    </CircularIrisTransition>
                  </div>

                  {currentImage.revisedPrompt && (
                    <div className="border-t border-[var(--omni-border)] bg-[var(--omni-canvas)] px-4 py-2.5 text-xs text-[var(--omni-text-muted)]">
                      <span className="font-medium text-[var(--omni-text)]">Revised prompt: </span>
                      {currentImage.revisedPrompt}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--omni-border)] px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openFullscreenViewer(currentImageIndex)}
                        aria-label="View generated image full screen"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--omni-section-accent)] px-3 text-xs font-semibold text-white transition-opacity hover:opacity-95"
                      >
                        <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                        View Full Screen
                      </button>
                      <button
                        type="button"
                        onClick={() => openInspectModal(currentImage, currentImageIndex)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] px-3 text-xs font-medium text-[var(--omni-text)] transition-colors hover:bg-[var(--omni-surface-2)]"
                      >
                        Inspect &amp; Canvas Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const basePrompt = activeRunMeta?.prompt ?? prompt
                          if (basePrompt) setPrompt(basePrompt)
                          if (activeRunMeta?.aspectRatio) selectAspectRatio(activeRunMeta.aspectRatio)
                          if (activeRunMeta?.quality) setQuality(activeRunMeta.quality)
                          if (activeRunMeta?.style) setStyle(activeRunMeta.style)
                          promptRef.current?.focus()
                        }}
                        title="Load this image's prompt and settings into the editor"
                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] px-3 text-xs font-medium text-[var(--omni-text-muted)] transition-colors hover:border-[var(--omni-section-border)] hover:text-[var(--omni-text)]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Remix
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          void downloadImageAs(
                            currentImage.url,
                            'png',
                            `omniai-${Date.now()}-${currentImageIndex + 1}`,
                          )
                        }
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        PNG
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          void downloadImageAs(
                            currentImage.url,
                            'webp',
                            `omniai-${Date.now()}-${currentImageIndex + 1}`,
                          )
                        }
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        WebP
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void copyText(activeRunMeta?.prompt ?? prompt, 'stage-prompt')}
                      >
                        {copiedId === 'stage-prompt' ? (
                          <Check className="h-3.5 w-3.5 text-[var(--omni-success)]" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {copiedId === 'stage-prompt' ? 'Copied' : 'Copy Prompt'}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void copyText(currentImage.url, 'stage-url')}
                      >
                        {copiedId === 'stage-url' ? (
                          <Check className="h-3.5 w-3.5 text-[var(--omni-success)]" aria-hidden="true" />
                        ) : (
                          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {copiedId === 'stage-url' ? 'Copied' : 'Copy URL'}
                      </Button>
                    </div>
                  </div>

                  {state.images.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto border-t border-[var(--omni-border)] bg-[var(--omni-canvas)] px-4 py-3">
                      {state.images.map((img, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setCurrentImageIndex(idx)}
                          aria-label={`View image ${idx + 1}`}
                          aria-current={idx === currentImageIndex ? 'true' : 'false'}
                          className={`h-14 w-14 flex-shrink-0 overflow-hidden rounded-lg border-2 transition-opacity ${
                            idx === currentImageIndex
                              ? 'border-[var(--omni-section-accent)] opacity-100'
                              : 'border-transparent opacity-65 hover:opacity-100'
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={img.url} alt={`Result thumbnail ${idx + 1}`} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}

              {isGenerating && (
                <div
                  key="stage-generating"
                  className={`flex min-h-[360px] flex-col items-center justify-center gap-3 p-8 text-center ${isStaticMotion ? '' : 'omni-tab-enter'}`}
                >
                  <div className="relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl border border-[var(--omni-border)] bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)]">
                    <Sparkles className="h-5 w-5 animate-pulse" aria-hidden="true" />
                    {!isStaticMotion && (
                      <span
                        aria-hidden="true"
                        className="omni-spectral-sweep pointer-events-none absolute inset-0 opacity-45"
                      />
                    )}
                  </div>
                  <h2 className="text-base font-semibold text-[var(--omni-text)]">Generating image</h2>
                  <p role="status" className="max-w-sm text-xs text-[var(--omni-text-muted)]">
                    {state.message || 'Connecting to image provider…'}
                  </p>
                  <div className="relative w-full max-w-xs overflow-hidden rounded-full">
                    <progress
                      aria-label="Image generation progress"
                      value={state.progress}
                      max={1}
                      className={styles.progressBar}
                    />
                    {!isStaticMotion && (
                      <span
                        aria-hidden="true"
                        className="omni-progress-silk pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                      />
                    )}
                  </div>
                  <span className="font-mono text-xs tabular-nums text-[var(--omni-text-subtle)]">
                    {Math.round(state.progress * 100)}%
                  </span>
                  <Button type="button" variant="outline" size="sm" onClick={abortGeneration} className="mt-1">
                    Cancel generation
                  </Button>
                </div>
              )}

              {state.phase === 'error' && (
                <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 p-8 text-center">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--omni-danger)]/30 bg-[var(--omni-danger)]/10 text-[var(--omni-danger)]">
                    <X className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h2 className="text-base font-semibold text-[var(--omni-text)]">Generation failed</h2>
                  <p className="max-w-md text-xs text-[var(--omni-danger)]" role="alert">
                    {state.error}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setState((prev) => ({ ...prev, phase: 'idle', error: null }))
                      promptRef.current?.focus()
                    }}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Try Again
                  </Button>
                </div>
              )}
            </div>
          </section>

          {/* Right Pane: Contextual Inspector */}
          {inspectorOpen && (
          <aside ref={rightRailRef} className={`${styles.rightRail} omni-ambient-panel`} aria-label="Contextual inspector">
            <div className="omni-top-hairline" aria-hidden="true" />
            <div className="flex items-center justify-between gap-1 border-b border-[var(--omni-border)] bg-[var(--omni-surface-2)]/50 px-2.5 py-2">
              {([
                { id: 'history', label: `History (${sessionTiles.length})` },
                { id: 'properties', label: 'Properties' },
                { id: 'generation', label: 'Generation' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setInspectorTab(tab.id)}
                  className={`flex-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                    inspectorTab === tab.id
                      ? 'bg-[var(--omni-surface)] text-[var(--omni-section-accent)] shadow-xs'
                      : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="max-h-[calc(100vh-11rem)] space-y-3 overflow-y-auto p-3.5">
              {inspectorTab === 'properties' && (
                <div className="space-y-2.5 text-xs">
                  <div className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-canvas)] p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--omni-text-muted)]">Model</span>
                      <span className="font-medium text-[var(--omni-text)]">{activeRunMeta?.modelName ?? selectedModel?.displayName ?? 'None'}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--omni-text-muted)]">Aspect Ratio</span>
                      <span className="font-mono text-[var(--omni-text)]">{activeRunMeta?.aspectRatio ?? aspectRatio}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--omni-text-muted)]">Resolution</span>
                      <span className="font-mono text-[var(--omni-text)]">{activeRunMeta?.size ?? size}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--omni-text-muted)]">Quality / Style</span>
                      <span className="capitalize text-[var(--omni-text)]">{activeRunMeta?.quality ?? quality} · {activeRunMeta?.style ?? style}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--omni-text-muted)]">Seed</span>
                      <span className="font-mono text-[var(--omni-text)]">{activeRunMeta?.seed ?? (seed || 'Random')}</span>
                    </div>
                  </div>
                </div>
              )}

              {inspectorTab === 'generation' && (
                <div className="space-y-2.5 text-xs">
                  <div className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-canvas)] p-3 space-y-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--omni-text-subtle)]">Active Prompt</p>
                    <p className="whitespace-pre-wrap text-[11px] leading-relaxed text-[var(--omni-text)]">
                      {activeRunMeta?.prompt || prompt || 'Enter a prompt in the Creation Dock to inspect generation details.'}
                    </p>
                    {(activeRunMeta?.negativePrompt || negativePrompt) && (
                      <>
                        <p className="pt-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--omni-text-subtle)]">Negative Prompt</p>
                        <p className="text-[11px] text-[var(--omni-text-muted)]">{activeRunMeta?.negativePrompt || negativePrompt}</p>
                      </>
                    )}
                  </div>
                </div>
              )}

              {inspectorTab === 'history' && (
                <>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">
                    Session Gallery
                  </h2>
                  {sessionTiles.length > 0 && (
                    <span className="text-[11px] text-[var(--omni-text-subtle)]">Click to inspect</span>
                  )}
                </div>

                {sessionTiles.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--omni-border)] bg-[var(--omni-canvas)] px-3 py-8 text-center text-xs text-[var(--omni-text-subtle)]">
                    Generated images from this session will appear here.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {sessionTiles.slice(0, 24).map(({ entry, img, idx, key }) => (
                      <div key={key} className="group relative">
                        <button
                          type="button"
                          onClick={() => {
                            setState({
                              phase: 'complete',
                              progress: 1,
                              message: 'Loaded from session gallery',
                              images: entry.images,
                              error: null,
                            })
                            setCurrentImageIndex(idx)
                            setActiveRunMeta({
                              prompt: entry.prompt,
                              negativePrompt: entry.negativePrompt,
                              modelName: entry.modelName,
                              size: entry.size,
                              aspectRatio: entry.aspectRatio,
                              quality: entry.quality,
                              style: entry.style,
                              seed: entry.seed,
                              timestamp: entry.timestamp,
                            })
                            openInspectModal(img, idx, entry)
                          }}
                          className="omni-tinted-card w-full overflow-hidden text-left hover:border-[var(--omni-section-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omni-section-accent)]"
                        >
                          <div className="relative aspect-square w-full overflow-hidden bg-[var(--omni-surface-2)]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={img.url}
                              alt={entry.prompt}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                            />
                          </div>
                          <div className="space-y-0.5 p-1.5">
                            <p className="truncate text-[11px] font-medium text-[var(--omni-text)]">{entry.prompt}</p>
                            <p className="truncate font-mono text-[10px] text-[var(--omni-text-subtle)]">
                              {entry.aspectRatio} · {entry.modelName}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            removeHistoryImage(key, img.url)
                          }}
                          aria-label={`Remove ${entry.prompt || 'generated image'} from history`}
                          title="Remove from history and editor"
                          className="absolute right-1.5 top-1.5 z-10 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/75 text-white opacity-0 shadow-sm transition-all group-hover:opacity-100 focus-visible:opacity-100 hover:border-rose-400 hover:bg-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                </>
              )}
              </div>
          </aside>
          )}
        </div>
      </div>

      {/* Click-to-Inspect & Client-Side Canvas Quick-Edit Modal */}
      <Dialog
        isOpen={Boolean(inspected)}
        onClose={() => setInspected(null)}
        title="Inspect & Quick Edit"
        className="max-w-4xl"
      >
        {inspected && (
          <div className="grid gap-5 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <div className="space-y-3">
              <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 overflow-hidden rounded-xl border border-[var(--omni-border)] bg-[var(--omni-canvas)] p-3">
                {canvasError ? (
                  <CursorImageLens
                    src={inspected.url}
                    alt="Inspected asset"
                    zoom={1.75}
                    className="max-h-[420px] max-w-full rounded-lg"
                  />
                ) : (
                  <canvas
                    ref={inspectCanvasRef}
                    className="max-h-[420px] max-w-full rounded-lg object-contain"
                    aria-label="Client-side image edit canvas"
                  />
                )}
              </div>
              {canvasError && (
                <p className="text-[11px] text-[var(--omni-text-muted)]">{canvasError}</p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    void downloadImageAs(
                      inspected.url,
                      'png',
                      `omniai-inspect-${inspected.index + 1}`,
                      inspectCanvasRef.current,
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download PNG
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    void downloadImageAs(
                      inspected.url,
                      'webp',
                      `omniai-inspect-${inspected.index + 1}`,
                      inspectCanvasRef.current,
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download WebP
                </Button>
              </div>
            </div>

            <div className="space-y-4">
              {/* Prompt Metadata */}
              <div className="space-y-2 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-canvas)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">
                    Prompt Metadata
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void copyText(inspected.prompt, 'modal-prompt')}
                    className="h-7 shrink-0 whitespace-nowrap px-2.5 text-xs"
                  >
                    {copiedId === 'modal-prompt' ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-[var(--omni-success)]" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{copiedId === 'modal-prompt' ? 'Copied' : 'Copy Prompt'}</span>
                  </Button>
                </div>
                <p className="max-h-24 overflow-y-auto text-xs leading-relaxed text-[var(--omni-text)]">
                  {inspected.prompt}
                </p>
                {inspected.negativePrompt && (
                  <p className="text-[11px] text-[var(--omni-text-muted)]">
                    <span className="font-medium text-[var(--omni-text)]">Avoid: </span>
                    {inspected.negativePrompt}
                  </p>
                )}
                {inspected.revisedPrompt && (
                  <p className="text-[11px] text-[var(--omni-text-muted)]">
                    <span className="font-medium text-[var(--omni-text)]">Revised: </span>
                    {inspected.revisedPrompt}
                  </p>
                )}
                <div className="flex flex-wrap gap-1.5 pt-1 font-mono text-[10px] text-[var(--omni-text-subtle)]">
                  <span className="omni-badge">{inspected.modelName}</span>
                  <span className="omni-badge">{inspected.size}</span>
                  <span className="omni-badge">{inspected.quality}</span>
                  <span className="omni-badge">{inspected.style}</span>
                  {inspected.seed !== undefined && <span className="omni-badge">seed:{inspected.seed}</span>}
                </div>
              </div>

              {/* Client-side Canvas Crop & Adjustments */}
              <div className="space-y-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-canvas)] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">
                    Canvas Crop &amp; Adjustments
                  </span>
                  <button
                    type="button"
                    onClick={() => setCanvasEdits(DEFAULT_CANVAS_EDITS)}
                    className="text-xs font-medium text-[var(--omni-section-accent)] hover:underline"
                  >
                    Reset
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(['original', '1:1', '16:9', '9:16', '4:3'] as const).map((crop) => (
                    <button
                      key={crop}
                      type="button"
                      onClick={() => setCanvasEdits((prev) => ({ ...prev, cropAspect: crop }))}
                      className={`rounded-md border px-2 py-1 font-mono text-[11px] transition-colors ${
                        canvasEdits.cropAspect === crop
                          ? 'border-[var(--omni-section-accent)] bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)]'
                          : 'border-[var(--omni-border)] bg-[var(--omni-surface)] text-[var(--omni-text-muted)]'
                      }`}
                    >
                      {crop === 'original' ? 'Original' : crop}
                    </button>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setCanvasEdits((prev) => ({
                        ...prev,
                        rotate: ((prev.rotate + 90) % 360) as QuickCanvasEdits['rotate'],
                      }))
                    }
                    className="ml-auto h-7 shrink-0 whitespace-nowrap px-2.5 text-xs"
                  >
                    <RotateCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{canvasEdits.rotate}°</span>
                  </Button>
                </div>

                {(
                  [
                    { key: 'brightness', label: 'Brightness', min: 50, max: 150 },
                    { key: 'contrast', label: 'Contrast', min: 50, max: 150 },
                    { key: 'saturation', label: 'Saturation', min: 0, max: 200 },
                  ] as const
                ).map((slider) => (
                  <div key={slider.key} className="space-y-1">
                    <div className="flex justify-between text-[11px] text-[var(--omni-text-muted)]">
                      <span>{slider.label}</span>
                      <span className="font-mono">{canvasEdits[slider.key]}%</span>
                    </div>
                    <input
                      type="range"
                      min={slider.min}
                      max={slider.max}
                      step={5}
                      value={canvasEdits[slider.key]}
                      onChange={(e) =>
                        setCanvasEdits((prev) => ({ ...prev, [slider.key]: Number(e.target.value) }))
                      }
                      className="w-full accent-[var(--omni-section-accent)]"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Dialog>

      <Dialog
        isOpen={fullscreenPresence.rendered && Boolean(state.images[resolvedFullscreenIndex])}
        onClose={() => setFullscreenIndex(null)}
        title="Full-screen preview"
        className={`!mt-0 !h-[calc(100vh-2rem)] !max-w-none !p-0 sm:!w-[calc(100vw-2rem)] ${
          isStaticMotion
            ? ''
            : 'transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]'
        } ${fullscreenPresence.phase === 'entered' ? 'opacity-100 scale-100' : 'opacity-0 scale-[0.96]'}`}
      >
        {state.images[resolvedFullscreenIndex] && (
          <div data-motion-id="MOTION-000177" className="flex h-full min-h-0 flex-col">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--omni-border)] px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--omni-text)]">Full-screen preview</p>
                <p className="truncate text-xs text-[var(--omni-text-muted)]">
                  {activeRunMeta?.prompt ?? prompt}
                </p>
              </div>
              <span className="shrink-0 font-mono text-xs text-[var(--omni-text-muted)]">
                {resolvedFullscreenIndex + 1} / {state.images.length}
              </span>
            </div>

            <div className="relative flex h-[calc(100vh-13rem)] min-h-0 flex-none items-center justify-center overflow-hidden bg-[var(--omni-canvas)] p-3 sm:p-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={state.images[resolvedFullscreenIndex].url}
                alt={`Generated image ${resolvedFullscreenIndex + 1} full-screen preview`}
                decoding="async"
                className="h-full w-full object-contain"
              />
              {state.images.length > 1 && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Previous full-screen image"
                    disabled={resolvedFullscreenIndex === 0}
                    onClick={() => setFullscreenIndex((index) => index === null ? null : Math.max(0, index - 1))}
                    className="absolute left-3 top-1/2 -translate-y-1/2 bg-[var(--omni-surface)]/95 shadow-md"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Next full-screen image"
                    disabled={resolvedFullscreenIndex === state.images.length - 1}
                    onClick={() => setFullscreenIndex((index) => index === null ? null : Math.min(state.images.length - 1, index + 1))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 bg-[var(--omni-surface)]/95 shadow-md"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--omni-border)] px-4 py-3">
              <p className="min-w-0 flex-1 truncate text-xs text-[var(--omni-text-muted)]">
                {state.images[resolvedFullscreenIndex].revisedPrompt || activeRunMeta?.prompt || prompt}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void downloadImageAs(state.images[resolvedFullscreenIndex].url, 'png', `omniai-${Date.now()}-${resolvedFullscreenIndex + 1}`)}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download PNG
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  )
}
