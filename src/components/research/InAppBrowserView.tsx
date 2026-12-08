'use client'

import { BROWSER_VIEWPORT } from '@/lib/browser-viewport'
import { InlineAutoEnhance } from '@/components/prompt-intelligence/InlineAutoEnhance'

import { Suspense, lazy, useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent, type WheelEvent } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { usePresenceState } from '@/lib/motion/presence'

const ProceduralMotionSurface = lazy(() =>
  import('@/components/motion/ProceduralMotionSurface').then((m) => ({
    default: m.ProceduralMotionSurface,
  })),
)
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Compass,
  ExternalLink,
  FileText,
  History,
  Home,
  Image as ImageIcon,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  RotateCw,
  Search,
  Shield,
  ShieldAlert,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import type {
  BrowserHistoryEntry,
  BrowserPerfMode,
  BrowserTabInfo,
} from '@/lib/browser-session-manager'

interface InAppBrowserViewProps {
  initialUrl?: string
  embedded?: boolean
  suspended?: boolean
  onStartDeepResearch: (topic: string, sourceUrl?: string) => void
  onFindRelatedImages: (query: string) => void
  onBackToResearch?: () => void
}

const QUICK_BOOKMARKS = [
  { title: 'Wikipedia', url: 'https://en.wikipedia.org' },
  { title: 'arXiv', url: 'https://arxiv.org' },
  { title: 'PubMed', url: 'https://pubmed.ncbi.nlm.nih.gov' },
  { title: 'NIST CSRC', url: 'https://csrc.nist.gov' },
]

export function InAppBrowserView({
  initialUrl,
  embedded = false,
  suspended = false,
  onStartDeepResearch,
  onFindRelatedImages,
}: InAppBrowserViewProps) {
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'

  const [tabs, setTabs] = useState<BrowserTabInfo[]>([])
  const [activeTabId, setActiveTabId] = useState<string | null>(null)
  const [pinnedTabIds, setPinnedTabIds] = useState<string[]>([])
  const [closingTabIds, setClosingTabIds] = useState<string[]>([])
  const [reloadingSpin, setReloadingSpin] = useState(false)
  const [closedTabs, setClosedTabs] = useState<Array<{ title: string; url: string }>>([])
  const [historyLog, setHistoryLog] = useState<BrowserHistoryEntry[]>([])
  const [bookmarks, setBookmarks] = useState<Array<{ title: string; url: string }>>(QUICK_BOOKMARKS)
  const [addressInput, setAddressInput] = useState('')
  const [perfMode, setPerfMode] = useState<BrowserPerfMode>('smooth')
  const [privateMode, setPrivateMode] = useState(false)
  const [loadingSession, setLoadingSession] = useState(true)
  const [navigating, setNavigating] = useState(false)
  const [browserError, setBrowserError] = useState('')
  const [fullscreen, setFullscreen] = useState(false)
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [moreMenuOpen, setMoreMenuOpen] = useState(false)
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false)
  const [sidePanelTab, setSidePanelTab] = useState<'assistant' | 'history'>('assistant')
  const [typeDraft, setTypeDraft] = useState('')
  const [editingHistoryUrl, setEditingHistoryUrl] = useState<string | null>(null)
  const [editHistoryTitle, setEditHistoryTitle] = useState('')
  const [editHistoryUrl, setEditHistoryUrl] = useState('')
  const [historyActionBusy, setHistoryActionBusy] = useState(false)
  const [historyError, setHistoryError] = useState('')

  const [diagSnapshot, setDiagSnapshot] = useState({
    capturedFps: 0,
    displayedFps: 0,
    droppedFrames: 0,
    frameLatencyMs: 0,
    resolution: '2560×1600 (2x Retina)',
  })

  // AI Browser Assistant state
  const [assistantAuthorized, setAssistantAuthorized] = useState(false)
  const [assistantLoading, setAssistantLoading] = useState(false)
  const [assistantOutput, setAssistantOutput] = useState('')
  const [assistantProvenance, setAssistantProvenance] = useState<'ai' | 'deterministic' | null>(null)
  const [assistantQuestion, setAssistantQuestion] = useState('')
  const [assistantError, setAssistantError] = useState('')

  // High-frequency refs isolated from React state
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null)
  const addressInputRef = useRef<HTMLInputElement>(null)
  const viewportContainerRef = useRef<HTMLDivElement>(null)
  const moreMenuRef = useRef<HTMLDivElement>(null)
  const streamAbortRef = useRef<AbortController | null>(null)
  const lastSeqRef = useRef<number>(-1)
  const pendingImageRef = useRef<ImageBitmap | HTMLImageElement | null>(null)
  const rafIdRef = useRef<number | null>(null)
  const diagStatsRef = useRef({
    capturedFps: 0,
    displayedFramesCount: 0,
    displayedFps: 0,
    droppedFrames: 0,
    clientDroppedFrames: 0,
    frameLatencyMs: 0,
    resolution: `${BROWSER_VIEWPORT.width}×${BROWSER_VIEWPORT.height}`,
    lastFpsWindowAt: 0,
  })
  const wheelQueueRef = useRef<{ send?: () => void; dx: number; dy: number; x?: number; y?: number; raf: number | null }>({
    dx: 0,
    dy: 0,
    raf: null,
  })
  const wheelInFlightRef = useRef(false)
  const moveQueueRef = useRef<{ x: number; y: number; raf: number | null } | null>(null)
  const moveInFlightRef = useRef(false)
  const lastMoveSentRef = useRef<{ x: number; y: number; ts: number }>({ x: -1, y: -1, ts: 0 })
  const audioCtxRef = useRef<AudioContext | null>(null)
  const nextAudioTimeRef = useRef<number>(0)
  const lastNavUrlRef = useRef<string | undefined>(undefined)
  const [sessionAttempt, setSessionAttempt] = useState(0)
  const pendingNavRef = useRef<string | null>(null)

  const moreMenuPresence = usePresenceState(moreMenuOpen, 180)
  const assistantPresence = usePresenceState(assistantOpen, 200)
  const reloadSpinTimerRef = useRef<number>(0)

  useEffect(() => {
    return () => {
      if (reloadSpinTimerRef.current) window.clearTimeout(reloadSpinTimerRef.current)
    }
  }, [])

  const triggerReloadSpin = useCallback(() => {
    if (isStatic) return
    setReloadingSpin(true)
    if (reloadSpinTimerRef.current) window.clearTimeout(reloadSpinTimerRef.current)
    reloadSpinTimerRef.current = window.setTimeout(() => {
      setReloadingSpin(false)
    }, 520)
  }, [isStatic])

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0] ?? null

  const updateTabInList = useCallback((updated: BrowserTabInfo) => {
    setTabs((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
  }, [])

  const navigateTab = useCallback(
    async (tabId: string, input: string) => {
      const clean = input.trim()
      if (!clean) return
      setNavigating(true)
      setBrowserError('')
      try {
        let res = await fetch('/api/browser/navigate', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ tabId, input: clean, searchEngine: 'duckduckgo' }),
        })
        let data = (await res.json()) as { tab?: BrowserTabInfo; error?: string }

        // Auto-recover if server session restarted or tab expired
        if (!res.ok && (res.status === 404 || data.error?.toLowerCase().includes('tab not found'))) {
          const createRes = await fetch('/api/browser/session', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'createTab' }),
          })
          const createData = (await createRes.json()) as {
            tabs?: BrowserTabInfo[]
            activeTabId?: string | null
            createdTabId?: string
          }
          const freshId = createData.createdTabId || createData.activeTabId
          if (createRes.ok && freshId) {
            if (createData.tabs) setTabs(createData.tabs)
            setActiveTabId(freshId)
            res = await fetch('/api/browser/navigate', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ tabId: freshId, input: clean, searchEngine: 'duckduckgo' }),
            })
            data = (await res.json()) as { tab?: BrowserTabInfo; error?: string }
          }
        }

        if (!res.ok) throw new Error(data.error || 'Navigation failed.')
        if (data.tab) {
          updateTabInList(data.tab)
          setAddressInput(data.tab.url === 'about:blank' ? '' : data.tab.url)
          if (data.tab.error) setBrowserError(data.tab.error)
          if (!privateMode && data.tab.url && data.tab.url !== 'about:blank' && !data.tab.error) {
            const entry: BrowserHistoryEntry = {
              url: data.tab.url,
              title: data.tab.title || data.tab.url,
              visitedAt: new Date().toISOString(),
            }
            setHistoryLog((prev) => [entry, ...prev.filter((h) => h.url !== entry.url)].slice(0, 60))
            void fetch('/api/research/browser-history', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(entry),
            }).catch(() => {})
          }
        }
      } catch (err) {
        setBrowserError(err instanceof Error ? err.message : 'Navigation failed.')
      } finally {
        setNavigating(false)
      }
    },
    [privateMode, updateTabInList],
  )

  // Initialize isolated user session once
  useEffect(() => {
    let active = true
    ;(async () => {
      setLoadingSession(true)
      setBrowserError('')
      try {
        const res = await fetch(`/api/browser/session?private=${privateMode ? '1' : '0'}`, {
          cache: 'no-store',
        })
        const data = (await res.json()) as {
          tabs?: BrowserTabInfo[]
          activeTabId?: string | null
          history?: BrowserHistoryEntry[]
          error?: string
        }
        if (!active) return
        if (!res.ok) throw new Error(data.error || 'Could not initialize browser session.')
        const list = data.tabs ?? []
        setTabs(list)
        const targetId = data.activeTabId ?? list[0]?.id ?? null
        setActiveTabId(targetId)
        let mergedHistory = data.history ?? []
        if (!privateMode) {
          try {
            const histRes = await fetch('/api/research/browser-history', { cache: 'no-store' })
            if (histRes.ok) {
              const histData = (await histRes.json()) as { history?: BrowserHistoryEntry[] }
              if (Array.isArray(histData.history)) {
                const seen = new Set<string>()
                mergedHistory = [...histData.history, ...mergedHistory].filter((item) => {
                  if (seen.has(item.url)) return false
                  seen.add(item.url)
                  return true
                })
              }
            }
          } catch {
            // Fall back to session history if persistent history fetch fails
          }
        }
        if (active) setHistoryLog(mergedHistory)
        if (initialUrl && targetId && lastNavUrlRef.current !== initialUrl) {
          lastNavUrlRef.current = initialUrl
          void navigateTab(targetId, initialUrl)
        } else if (pendingNavRef.current && targetId) {
          const queued = pendingNavRef.current
          pendingNavRef.current = null
          void navigateTab(targetId, queued)
        } else if (targetId) {
          const current = list.find((t) => t.id === targetId)
          if (current && current.url !== 'about:blank') {
            setAddressInput(current.url)
          }
        }
      } catch (err) {
        if (active) setBrowserError(err instanceof Error ? err.message : 'Browser session error.')
      } finally {
        if (active) setLoadingSession(false)
      }
    })()
    return () => {
      active = false
    }
  }, [privateMode, sessionAttempt]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!initialUrl || !activeTabId || loadingSession) return
    if (lastNavUrlRef.current === initialUrl) return
    lastNavUrlRef.current = initialUrl
    void navigateTab(activeTabId, initialUrl)
  }, [initialUrl, activeTabId, loadingSession, navigateTab])

  // Close More menu on outside click
  useEffect(() => {
    if (!moreMenuOpen) return
    const onDown = (e: globalThis.MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [moreMenuOpen])

  // Continuous CDP Binary Screencast -> Hardware-Decoded Canvas (createImageBitmap + rAF, zero React rerenders)
  useEffect(() => {
    const tabId = activeTab?.id
    const url = activeTab?.url
    if (suspended || !tabId || !url || url === 'about:blank') {
      streamAbortRef.current?.abort()
      streamAbortRef.current = null
      return
    }

    lastSeqRef.current = -1
    const abort = new AbortController()
    streamAbortRef.current = abort

    const closeDrawable = (drawable: ImageBitmap | HTMLImageElement | null) => {
      if (drawable && typeof ImageBitmap !== 'undefined' && drawable instanceof ImageBitmap) {
        drawable.close()
      }
    }

    const scheduleDraw = () => {
      if (rafIdRef.current !== null) return
      rafIdRef.current = requestAnimationFrame(() => {
        rafIdRef.current = null
        const drawable = pendingImageRef.current
        const canvas = canvasRef.current
        if (!drawable || !canvas) {
          closeDrawable(drawable)
          pendingImageRef.current = null
          return
        }
        pendingImageRef.current = null
        const w =
          typeof ImageBitmap !== 'undefined' && drawable instanceof ImageBitmap
            ? drawable.width
            : (drawable as HTMLImageElement).naturalWidth || BROWSER_VIEWPORT.width
        const h =
          typeof ImageBitmap !== 'undefined' && drawable instanceof ImageBitmap
            ? drawable.height
            : (drawable as HTMLImageElement).naturalHeight || BROWSER_VIEWPORT.height
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w
          canvas.height = h
          ctxRef.current = canvas.getContext('2d', { alpha: false, desynchronized: true })
        }
        const ctx = ctxRef.current ?? canvas.getContext('2d', { alpha: false, desynchronized: true })
        if (ctx) {
          ctxRef.current = ctx
          ctx.drawImage(drawable, 0, 0)
        }
        closeDrawable(drawable)

        const stats = diagStatsRef.current
        stats.displayedFramesCount += 1
        const now = performance.now()
        if (stats.lastFpsWindowAt === 0) {
          stats.lastFpsWindowAt = now
        } else if (now - stats.lastFpsWindowAt >= 500) {
          const sec = (now - stats.lastFpsWindowAt) / 1000
          stats.displayedFps = Number((stats.displayedFramesCount / sec).toFixed(1))
          stats.displayedFramesCount = 0
          stats.lastFpsWindowAt = now
        }
      })
    }

    ;(async () => {
      try {
        const response = await fetch(
          `/api/browser/stream?tabId=${encodeURIComponent(tabId)}&mode=${perfMode}&format=bin`,
          { signal: abort.signal },
        )
        if (!response.ok || !response.body) return

        const reader = response.body.getReader()
        const headerDecoder = new TextDecoder()
        let binBuf = new Uint8Array(0)
        let decoding = false
        let queuedEvt: {
          seq?: number
          ts?: number
          capturedFps?: number
          dropped?: number
          payload: Uint8Array
        } | null = null

        const decodeLatest = async () => {
          if (decoding || abort.signal.aborted) return
          decoding = true
          try {
            while (queuedEvt && !abort.signal.aborted) {
              const evt = queuedEvt
              queuedEvt = null
              try {
                const copy = new Uint8Array(evt.payload.byteLength)
                copy.set(evt.payload)
                const blob = new Blob([copy.buffer], { type: 'image/jpeg' })
                let drawable: ImageBitmap | HTMLImageElement
                let width: number = BROWSER_VIEWPORT.width
                let height: number = BROWSER_VIEWPORT.height
                if (typeof createImageBitmap === 'function') {
                  const bitmap = await createImageBitmap(blob)
                  if (abort.signal.aborted) {
                    bitmap.close()
                    return
                  }
                  drawable = bitmap
                  width = bitmap.width
                  height = bitmap.height
                } else {
                  const objUrl = URL.createObjectURL(blob)
                  const img = new Image()
                  img.src = objUrl
                  try {
                    await img.decode()
                  } finally {
                    URL.revokeObjectURL(objUrl)
                  }
                  if (abort.signal.aborted) return
                  drawable = img
                  width = img.naturalWidth || width
                  height = img.naturalHeight || height
                }
                if (pendingImageRef.current) {
                  closeDrawable(pendingImageRef.current)
                  diagStatsRef.current.clientDroppedFrames += 1
                }
                pendingImageRef.current = drawable
                diagStatsRef.current.capturedFps = evt.capturedFps ?? 0
                diagStatsRef.current.droppedFrames =
                  (evt.dropped ?? 0) + diagStatsRef.current.clientDroppedFrames
                diagStatsRef.current.frameLatencyMs = Math.max(1, Date.now() - (evt.ts ?? Date.now()))
                diagStatsRef.current.resolution = `${width}×${height}`
                scheduleDraw()
              } catch {
                // ignore malformed frame
              }
            }
          } finally {
            decoding = false
          }
        }

        while (!abort.signal.aborted) {
          const { value, done } = await reader.read()
          if (done) break
          if (!value || value.byteLength === 0) continue

          // Append chunk to binary accumulator
          const merged = new Uint8Array(binBuf.byteLength + value.byteLength)
          merged.set(binBuf, 0)
          merged.set(value, binBuf.byteLength)
          binBuf = merged

          let offset = 0
          let latestFrameInChunk: {
            seq?: number
            ts?: number
            capturedFps?: number
            dropped?: number
            payload: Uint8Array
          } | null = null

          while (binBuf.byteLength - offset >= 9) {
            const view = new DataView(binBuf.buffer, binBuf.byteOffset + offset)
            const kind = binBuf[offset]
            const headerLen = view.getUint32(1, false)
            if (binBuf.byteLength - offset < 9 + headerLen) break
            const payloadLen = new DataView(
              binBuf.buffer,
              binBuf.byteOffset + offset + 5 + headerLen,
            ).getUint32(0, false)
            const totalLen = 9 + headerLen + payloadLen
            if (binBuf.byteLength - offset < totalLen) break

            const headerBytes = binBuf.subarray(offset + 5, offset + 5 + headerLen)
            const payloadBytes = binBuf.subarray(offset + 9 + headerLen, offset + totalLen)
            offset += totalLen

            try {
              const meta = JSON.parse(headerDecoder.decode(headerBytes)) as {
                tabId?: string
                seq?: number
                ts?: number
                sr?: number
                capturedFps?: number
                dropped?: number
              }
              if (kind === 2 && meta.tabId === tabId && payloadBytes.byteLength >= 2) {
                const ctx = audioCtxRef.current
                if (ctx && ctx.state === 'running') {
                  const aligned = new Uint8Array(payloadBytes.byteLength)
                  aligned.set(payloadBytes)
                  const pcm = new Int16Array(aligned.buffer)
                  const sr = meta.sr && meta.sr > 0 ? meta.sr : 48000
                  const audioBuf = ctx.createBuffer(1, pcm.length, sr)
                  const ch = audioBuf.getChannelData(0)
                  for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768
                  const src = ctx.createBufferSource()
                  src.buffer = audioBuf
                  src.connect(ctx.destination)
                  const now = ctx.currentTime
                  const startAt = Math.max(now + 0.015, nextAudioTimeRef.current)
                  src.start(startAt)
                  nextAudioTimeRef.current = startAt + audioBuf.duration
                }
                continue
              }
              if (kind !== 1 || meta.tabId !== tabId || payloadBytes.byteLength === 0) continue
              const seq = meta.seq ?? 0
              if (lastSeqRef.current > 0 && seq <= lastSeqRef.current) continue
              lastSeqRef.current = seq
              latestFrameInChunk = {
                seq: meta.seq,
                ts: meta.ts,
                capturedFps: meta.capturedFps,
                dropped: meta.dropped,
                payload: payloadBytes,
              }
            } catch {
              // ignore malformed packet
            }
          }

          if (offset > 0) {
            binBuf = offset < binBuf.byteLength ? binBuf.slice(offset) : new Uint8Array(0)
          }

          if (latestFrameInChunk) {
            if (queuedEvt) {
              diagStatsRef.current.clientDroppedFrames += 1
            }
            queuedEvt = latestFrameInChunk
            void decodeLatest()
          }
        }
      } catch {
        // stream aborted
      }
    })()

    return () => {
      abort.abort()
      const wheelQueue = wheelQueueRef.current
      if (wheelQueue.raf !== null) cancelAnimationFrame(wheelQueue.raf)
      wheelQueueRef.current = { dx: 0, dy: 0, raf: null }
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = null
      }
      closeDrawable(pendingImageRef.current)
      pendingImageRef.current = null
    }
  }, [activeTab?.id, activeTab?.url, perfMode, suspended])

  useEffect(() => {
    if (!diagnosticsOpen) return
    const timer = setInterval(() => {
      const s = diagStatsRef.current
      setDiagSnapshot({
        capturedFps: s.capturedFps,
        displayedFps: s.displayedFps,
        droppedFrames: s.droppedFrames,
        frameLatencyMs: s.frameLatencyMs,
        resolution: s.resolution,
      })
    }, 500)
    return () => clearInterval(timer)
  }, [diagnosticsOpen])

  const sendInteraction = useCallback(
    async (
      action:
        | { type: 'click'; x: number; y: number; button?: 'left' | 'right' }
        | { type: 'dblclick'; x: number; y: number }
        | { type: 'move'; x: number; y: number }
        | { type: 'wheel'; deltaX: number; deltaY: number; x?: number; y?: number }
        | { type: 'type'; text: string }
        | { type: 'press'; key: string }
        | { type: 'back' }
        | { type: 'forward' }
        | { type: 'reload' }
        | { type: 'stop' }
        | { type: 'zoom'; zoom: number }
        | { type: 'mute'; muted: boolean },
    ) => {
      if (!activeTab) return
      try {
        const res = await fetch('/api/browser/interact', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ tabId: activeTab.id, action }),
        })
        const data = (await res.json()) as { tab?: BrowserTabInfo; error?: string }
        if (!res.ok) throw new Error(data.error || 'Interaction failed.')
        if (
          data.tab &&
          action.type !== 'wheel' &&
          action.type !== 'move' &&
          action.type !== 'type' &&
          action.type !== 'press'
        ) {
          updateTabInList(data.tab)
          if (data.tab.url && data.tab.url !== 'about:blank') setAddressInput(data.tab.url)
        }
      } catch (err) {
        setBrowserError(err instanceof Error ? err.message : 'Interaction failed.')
      }
    },
    [activeTab, updateTabInList],
  )

  const createTab = useCallback(async (url?: string) => {
    try {
      const res = await fetch('/api/browser/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'createTab', ...(url ? { url } : {}) }),
      })
      const data = (await res.json()) as {
        tabs?: BrowserTabInfo[]
        activeTabId?: string | null
        error?: string
      }
      if (!res.ok) throw new Error(data.error || 'Could not open tab.')
      setTabs(data.tabs ?? [])
      const nextId = data.activeTabId ?? null
      setActiveTabId(nextId)
      const nextTab = (data.tabs ?? []).find((t) => t.id === nextId)
      setAddressInput(nextTab && nextTab.url !== 'about:blank' ? nextTab.url : '')
    } catch (err) {
      setBrowserError(err instanceof Error ? err.message : 'Could not open tab.')
    }
  }, [])

  const closeTab = useCallback(
    async (tabId: string) => {
      const closing = tabs.find((t) => t.id === tabId)
      if (closing && closing.url !== 'about:blank') {
        setClosedTabs((prev) => [{ title: closing.title || closing.url, url: closing.url }, ...prev].slice(0, 8))
      }
      setPinnedTabIds((prev) => prev.filter((id) => id !== tabId))
      setClosingTabIds((prev) => prev.filter((id) => id !== tabId))
      try {
        const res = await fetch('/api/browser/session', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'closeTab', tabId }),
        })
        const data = (await res.json()) as { tabs?: BrowserTabInfo[]; activeTabId?: string | null }
        if (!res.ok) return
        setTabs(data.tabs ?? [])
        const nextId = data.activeTabId ?? null
        setActiveTabId(nextId)
        const nextTab = (data.tabs ?? []).find((t) => t.id === nextId)
        setAddressInput(nextTab && nextTab.url !== 'about:blank' ? nextTab.url : '')
      } catch {
        // ignore
      }
    },
    [tabs],
  )

  const closeTabAnimated = useCallback(
    (tabId: string) => {
      if (isStatic) {
        void closeTab(tabId)
        return
      }
      setClosingTabIds((prev) => (prev.includes(tabId) ? prev : [...prev, tabId]))
      window.setTimeout(() => {
        void closeTab(tabId)
      }, 160)
    },
    [closeTab, isStatic],
  )

  const reopenClosedTab = useCallback(() => {
    const [latest, ...rest] = closedTabs
    if (!latest) return
    setClosedTabs(rest)
    void createTab(latest.url)
  }, [closedTabs, createTab])

  // Browser keyboard shortcuts (Cmd/Ctrl + L, T, W, R, Shift+T)
  useEffect(() => {
    if (suspended) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return
      const key = e.key.toLowerCase()
      if (key === 'l') {
        e.preventDefault()
        addressInputRef.current?.focus()
        addressInputRef.current?.select()
      } else if (key === 't' && e.shiftKey) {
        e.preventDefault()
        reopenClosedTab()
      } else if (key === 't') {
        e.preventDefault()
        void createTab()
      } else if (key === 'w' && activeTab) {
        e.preventDefault()
        void closeTab(activeTab.id)
      } else if (key === 'r' && activeTab && activeTab.url !== 'about:blank') {
        e.preventDefault()
        void sendInteraction({ type: 'reload' })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [suspended, activeTab, closeTab, createTab, reopenClosedTab, sendInteraction])

  const activateTab = async (tabId: string) => {
    setActiveTabId(tabId)
    const tab = tabs.find((t) => t.id === tabId)
    setAddressInput(tab && tab.url !== 'about:blank' ? tab.url : '')
    await fetch('/api/browser/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'activateTab', tabId }),
    }).catch(() => {})
  }

  const clearBrowsingData = async () => {
    setBrowserError('')
    setMoreMenuOpen(false)
    const res = await fetch('/api/browser/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'clearData' }),
    })
    const data = (await res.json()) as {
      tabs?: BrowserTabInfo[]
      activeTabId?: string | null
    }
    if (res.ok) {
      setTabs(data.tabs ?? [])
      setActiveTabId(data.activeTabId ?? null)
      setHistoryLog([])
      setClosedTabs([])
      setAddressInput('')
      setAssistantOutput('')
      setEditingHistoryUrl(null)
      setHistoryError('')
      await fetch('/api/research/browser-history?clear=1', { method: 'DELETE' }).catch(() => {})
    }
  }

  const startEditHistory = (entry: BrowserHistoryEntry) => {
    setHistoryError('')
    setEditingHistoryUrl(entry.url)
    setEditHistoryTitle(entry.title)
    setEditHistoryUrl(entry.url)
  }

  const cancelEditHistory = () => {
    setEditingHistoryUrl(null)
    setEditHistoryTitle('')
    setEditHistoryUrl('')
    setHistoryError('')
  }

  const saveEditHistory = async (e: FormEvent) => {
    e.preventDefault()
    if (!editingHistoryUrl || historyActionBusy) return
    const nextTitle = editHistoryTitle.trim()
    const rawUrl = editHistoryUrl.trim()
    const nextUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`
    if (!nextTitle) {
      setHistoryError('Title is required.')
      return
    }
    try {
      const parsed = new URL(nextUrl)
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setHistoryError('Enter a valid http(s) URL.')
        return
      }
    } catch {
      setHistoryError('Enter a valid http(s) URL.')
      return
    }

    const previous = historyLog
    const targetOriginalUrl = editingHistoryUrl
    setHistoryError('')
    setHistoryActionBusy(true)
    const optimistic = historyLog
      .map((item) => (item.url === targetOriginalUrl ? { ...item, title: nextTitle, url: nextUrl } : item))
      .filter((item, idx, arr) => arr.findIndex((x) => x.url === item.url) === idx)
    setHistoryLog(optimistic)
    setEditingHistoryUrl(null)

    try {
      const res = await fetch('/api/research/browser-history', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          originalUrl: targetOriginalUrl,
          title: nextTitle,
          url: nextUrl,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { history?: BrowserHistoryEntry[]; error?: string }
      if (res.ok && Array.isArray(data.history)) {
        setHistoryLog(data.history)
      } else if (!res.ok && res.status !== 404) {
        throw new Error(data.error || 'Failed to update history entry.')
      }
    } catch (err) {
      setHistoryLog(previous)
      setHistoryError(err instanceof Error ? err.message : 'Failed to update history entry.')
    } finally {
      setHistoryActionBusy(false)
    }
  }

  const deleteHistoryEntry = async (url: string) => {
    if (historyActionBusy) return
    const previous = historyLog
    setHistoryError('')
    setHistoryActionBusy(true)
    if (editingHistoryUrl === url) {
      setEditingHistoryUrl(null)
    }
    setHistoryLog((prev) => prev.filter((item) => item.url !== url))

    try {
      const res = await fetch(`/api/research/browser-history?url=${encodeURIComponent(url)}`, {
        method: 'DELETE',
      })
      const data = (await res.json().catch(() => ({}))) as { history?: BrowserHistoryEntry[]; error?: string }
      if (res.ok && Array.isArray(data.history)) {
        setHistoryLog(data.history)
      } else if (!res.ok) {
        throw new Error(data.error || 'Failed to delete history entry.')
      }
    } catch (err) {
      setHistoryLog(previous)
      setHistoryError(err instanceof Error ? err.message : 'Failed to delete history entry.')
    } finally {
      setHistoryActionBusy(false)
    }
  }

  const clearAllHistory = async () => {
    if (historyActionBusy || historyLog.length === 0) return
    const previous = historyLog
    setHistoryError('')
    setHistoryActionBusy(true)
    setEditingHistoryUrl(null)
    setHistoryLog([])

    try {
      const res = await fetch('/api/research/browser-history?clear=1', {
        method: 'DELETE',
      })
      const data = (await res.json().catch(() => ({}))) as { history?: BrowserHistoryEntry[]; error?: string }
      if (!res.ok) {
        throw new Error(data.error || 'Failed to clear history.')
      }
      if (Array.isArray(data.history)) {
        setHistoryLog(data.history)
      }
    } catch (err) {
      setHistoryLog(previous)
      setHistoryError(err instanceof Error ? err.message : 'Failed to clear history.')
    } finally {
      setHistoryActionBusy(false)
    }
  }

  // Map CSS coordinates to logical Playwright viewport coordinates
  const mapCanvasPoint = (e: MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 }
    const x = Math.round(((e.clientX - rect.left) / rect.width) * BROWSER_VIEWPORT.width)
    const y = Math.round(((e.clientY - rect.top) / rect.height) * BROWSER_VIEWPORT.height)
    return { x, y }
  }

  const ensureAudioUnlocked = useCallback(() => {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!Ctx) return
      if (!audioCtxRef.current) {
        audioCtxRef.current = new Ctx()
      }
      if (audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => {})
      }
    } catch {
      // ignore AudioContext errors
    }
  }, [])

  const handleCanvasClick = (e: MouseEvent<HTMLCanvasElement>) => {
    if (!activeTab) return
    ensureAudioUnlocked()
    const { x, y } = mapCanvasPoint(e)
    viewportContainerRef.current?.focus()
    void sendInteraction({ type: 'click', x, y, button: 'left' })
  }

  const handleCanvasDoubleClick = (e: MouseEvent<HTMLCanvasElement>) => {
    if (!activeTab) return
    ensureAudioUnlocked()
    const { x, y } = mapCanvasPoint(e)
    void sendInteraction({ type: 'dblclick', x, y })
  }

  const handleCanvasMouseMove = (e: MouseEvent<HTMLCanvasElement>) => {
    if (!activeTab || activeTab.url === 'about:blank') return
    const { x, y } = mapCanvasPoint(e)
    if (!moveQueueRef.current) {
      moveQueueRef.current = { x, y, raf: null }
    } else {
      moveQueueRef.current.x = x
      moveQueueRef.current.y = y
    }
    if (moveQueueRef.current.raf === null) {
      moveQueueRef.current.raf = requestAnimationFrame(() => {
        const queued = moveQueueRef.current
        if (!queued) return
        queued.raf = null
        if (moveInFlightRef.current) return
        const now = performance.now()
        const last = lastMoveSentRef.current
        if (now - last.ts < 32) return
        if (Math.abs(queued.x - last.x) < 3 && Math.abs(queued.y - last.y) < 3) return
        lastMoveSentRef.current = { x: queued.x, y: queued.y, ts: now }
        moveInFlightRef.current = true
        void sendInteraction({ type: 'move', x: queued.x, y: queued.y }).finally(() => {
          moveInFlightRef.current = false
        })
      })
    }
  }

  const handleCanvasContextMenu = (e: MouseEvent<HTMLCanvasElement>) => {
    if (!activeTab) return
    e.preventDefault()
    const { x, y } = mapCanvasPoint(e)
    void sendInteraction({ type: 'click', x, y, button: 'right' })
  }

  const flushWheel = () => {
    if (wheelInFlightRef.current) return
    const { dx, dy, x, y } = wheelQueueRef.current
    if (dx === 0 && dy === 0) return
    const limit = 4000
    const deltaX = Math.max(-limit, Math.min(limit, dx))
    const deltaY = Math.max(-limit, Math.min(limit, dy))
    wheelQueueRef.current.dx -= deltaX
    wheelQueueRef.current.dy -= deltaY
    wheelInFlightRef.current = true
    void sendInteraction({ type: 'wheel', deltaX, deltaY, x, y }).finally(() => {
      wheelInFlightRef.current = false
      wheelQueueRef.current.send?.()
    })
  }

  const handleViewportWheel = (e: WheelEvent<HTMLDivElement>) => {
    if (!activeTab || activeTab.url === 'about:blank') return
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? BROWSER_VIEWPORT.height : 1
    wheelQueueRef.current.dx += e.deltaX * unit
    wheelQueueRef.current.dy += e.deltaY * unit
    wheelQueueRef.current.send = flushWheel
    const canvas = canvasRef.current
    if (canvas) {
      const rect = canvas.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        wheelQueueRef.current.x = Math.round(((e.clientX - rect.left) / rect.width) * BROWSER_VIEWPORT.width)
        wheelQueueRef.current.y = Math.round(((e.clientY - rect.top) / rect.height) * BROWSER_VIEWPORT.height)
      }
    }
    if (wheelQueueRef.current.raf === null) {
      wheelQueueRef.current.raf = requestAnimationFrame(() => {
        wheelQueueRef.current.raf = null
        flushWheel()
      })
    }
  }

  const handleViewportKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!activeTab || activeTab.url === 'about:blank') return
    if (
      e.key === 'Enter' ||
      e.key === 'Backspace' ||
      e.key === 'Tab' ||
      e.key === 'Escape' ||
      e.key === 'Delete' ||
      e.key === 'Home' ||
      e.key === 'End' ||
      e.key === 'PageUp' ||
      e.key === 'PageDown' ||
      e.key.startsWith('Arrow')
    ) {
      e.preventDefault()
      void sendInteraction({ type: 'press', key: e.key })
    } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) {
      e.preventDefault()
      void sendInteraction({ type: 'type', text: e.key })
    }
  }

  const runAssistantAction = async (
    action: 'summarize' | 'ask' | 'explain' | 'extract-findings' | 'create-objectives' | 'extract-citations',
  ) => {
    if (!activeTab || !assistantAuthorized) return
    setAssistantLoading(true)
    setAssistantError('')
    try {
      const res = await fetch('/api/browser/assistant', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          tabId: activeTab.id,
          authorized: true,
          action,
          ...(action === 'ask' && assistantQuestion.trim() ? { prompt: assistantQuestion.trim() } : {}),
        }),
      })
      const data = (await res.json()) as {
        answer?: string
        provenance?: 'ai' | 'deterministic'
        error?: string
      }
      if (!res.ok) throw new Error(data.error || 'Assistant request failed.')
      setAssistantOutput(data.answer || '')
      setAssistantProvenance(data.provenance ?? 'deterministic')
    } catch (err) {
      setAssistantError(err instanceof Error ? err.message : 'Assistant request failed.')
    } finally {
      setAssistantLoading(false)
    }
  }

  const toggleBookmark = () => {
    if (!activeTab || activeTab.url === 'about:blank') return
    const exists = bookmarks.some((b) => b.url === activeTab.url)
    if (exists) {
      setBookmarks((prev) => prev.filter((b) => b.url !== activeTab.url))
    } else {
      setBookmarks((prev) => [{ title: activeTab.title || activeTab.url, url: activeTab.url }, ...prev].slice(0, 12))
    }
  }

  const isBookmarked = Boolean(activeTab && bookmarks.some((b) => b.url === activeTab.url))
  const orderedTabs = [
    ...tabs.filter((t) => pinnedTabIds.includes(t.id)),
    ...tabs.filter((t) => !pinnedTabIds.includes(t.id)),
  ]

  const isBrowserLoading = navigating || Boolean(activeTab?.isLoading) || loadingSession

  return (
    <div
      data-motion-id="MOTION-000156"
      className={`flex flex-1 flex-col bg-[var(--ds-bg)] text-[var(--ds-ink)] transition-[border-radius,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        fullscreen
          ? 'fixed inset-0 z-50'
          : embedded
            ? 'min-h-[640px] overflow-hidden rounded-2xl border border-[var(--ds-line)]'
            : 'min-h-[calc(100vh-3.5rem)]'
      }`}
    >
      {/* Compact Safari-Style Tab Strip */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--ds-line)] bg-[var(--ds-panel)]/90 px-3 py-1 backdrop-blur-xl">
        {orderedTabs.map((tab) => {
          const active = tab.id === activeTab?.id
          const pinned = pinnedTabIds.includes(tab.id)
          const isClosing = closingTabIds.includes(tab.id)
          return (
            <div
              key={tab.id}
              data-motion-id="MOTION-000151"
              className={`group relative flex h-7 shrink-0 items-center gap-1.5 rounded-lg border px-2 text-xs transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                !isStatic ? 'omni-tab-enter' : ''
              } ${
                isClosing
                  ? 'pointer-events-none max-w-0 scale-90 overflow-hidden border-transparent px-0 opacity-0'
                  : pinned
                    ? 'max-w-[120px]'
                    : 'max-w-[190px]'
              } ${
                active
                  ? 'border-[var(--ds-line-strong)] bg-[var(--ds-bg)] text-[var(--ds-ink)] shadow-sm'
                  : 'border-transparent text-[var(--ds-ink-2)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)]'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[var(--ds-accent)]/80"
                />
              )}
              <button
                type="button"
                onClick={() => void activateTab(tab.id)}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
              >
                {tab.isLoading ? (
                  <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[var(--ds-accent)]" />
                ) : (
                  <Compass className="h-3 w-3 shrink-0 text-[var(--ds-ink-3)]" />
                )}
                <span className="truncate">{tab.title || 'New Tab'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setPinnedTabIds((prev) =>
                    prev.includes(tab.id) ? prev.filter((id) => id !== tab.id) : [...prev, tab.id],
                  )
                }
                title={pinned ? 'Unpin tab' : 'Pin tab'}
                aria-label={pinned ? 'Unpin tab' : 'Pin tab'}
                className={`rounded p-0.5 transition-opacity ${
                  pinned
                    ? 'text-[var(--ds-accent)] opacity-100'
                    : 'text-[var(--ds-ink-3)] opacity-0 hover:text-[var(--ds-ink)] group-hover:opacity-100'
                }`}
              >
                <Pin className="h-2.5 w-2.5" />
              </button>
              {!pinned && (
                <button
                  type="button"
                  data-motion-id="MOTION-000152"
                  onClick={() => closeTabAnimated(tab.id)}
                  aria-label={`Close tab ${tab.title}`}
                  className="rounded p-0.5 text-[var(--ds-ink-3)] opacity-60 transition-all duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-110 hover:bg-[var(--ds-panel-elevated)] hover:text-[var(--ds-ink)] active:scale-90 group-hover:opacity-100 motion-reduce:transform-none"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )
        })}

        <button
          type="button"
          onClick={() => void createTab()}
          aria-label="New browser tab"
          title="New tab (⌘T)"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--ds-ink-2)] transition-transform duration-100 ease-out hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)] active:scale-[0.95] motion-reduce:transform-none motion-reduce:transition-none"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        {closedTabs.length > 0 && (
          <button
            type="button"
            onClick={reopenClosedTab}
            title="Reopen closed tab (⌘⇧T)"
            aria-label="Reopen closed tab"
            className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] text-[var(--ds-ink-3)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)]"
          >
            <RotateCcw className="h-3 w-3" />
            <span className="hidden md:inline">Reopen</span>
          </button>
        )}
      </div>

      {/* Compact Safari-Style Navigation Toolbar */}
      <div className="relative flex items-center gap-2 border-b border-[var(--ds-line)] bg-[var(--ds-bg)]/90 px-3 py-1.5 backdrop-blur-xl">
        <div data-motion-id="MOTION-000154" className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={!activeTab?.canGoBack}
            onClick={() => void sendInteraction({ type: 'back' })}
            aria-label="Back"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ds-ink-2)] transition-transform duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-[1.06] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)] active:scale-[0.88] disabled:opacity-35 disabled:hover:scale-100 motion-reduce:transform-none"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!activeTab?.canGoForward}
            onClick={() => void sendInteraction({ type: 'forward' })}
            aria-label="Forward"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ds-ink-2)] transition-transform duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-[1.06] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)] active:scale-[0.88] disabled:opacity-35 disabled:hover:scale-100 motion-reduce:transform-none"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          {navigating || activeTab?.isLoading ? (
            <button
              type="button"
              onClick={() => void sendInteraction({ type: 'stop' })}
              aria-label="Stop loading"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ds-ink-2)] transition-transform duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-[1.06] hover:bg-[var(--ds-hover)] active:scale-[0.88] motion-reduce:transform-none"
            >
              <Square className="h-3 w-3" />
            </button>
          ) : (
            <button
              type="button"
              disabled={!activeTab || activeTab.url === 'about:blank'}
              onClick={() => {
                triggerReloadSpin()
                void sendInteraction({ type: 'reload' })
              }}
              aria-label="Reload page"
              title="Reload (⌘R)"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ds-ink-2)] transition-transform duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-[1.06] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)] active:scale-[0.88] disabled:opacity-35 disabled:hover:scale-100 motion-reduce:transform-none"
            >
              <RotateCw
                className={`h-3.5 w-3.5 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  reloadingSpin && !isStatic ? 'rotate-[360deg]' : ''
                }`}
              />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setAddressInput('')
              if (activeTab) updateTabInList({ ...activeTab, url: 'about:blank', title: 'New Tab' })
            }}
            aria-label="Browser Home"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ds-ink-2)] transition-transform duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-[1.06] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)] active:scale-[0.88] motion-reduce:transform-none"
          >
            <Home className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Unified DuckDuckGo Address & Search Bar */}
        <form
          data-motion-id="MOTION-000153"
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            if (activeTab) {
              void navigateTab(activeTab.id, addressInput)
            } else if (addressInput.trim()) {
              pendingNavRef.current = addressInput.trim()
              if (!loadingSession) setSessionAttempt((attempt) => attempt + 1)
            }
          }}
          className={`flex min-w-[180px] flex-1 items-center gap-2 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] px-3 py-1 transition-[border-color,box-shadow,background-color] duration-200 focus-within:border-[var(--ds-accent)] ${
            !isStatic ? 'omni-focus-sweep' : ''
          }`}
        >
          {activeTab?.isSecure ? (
            <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--ds-success)]" aria-label="HTTPS secure connection" />
          ) : (
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ds-ink-3)]" aria-hidden="true" />
          )}
          <input
            ref={addressInputRef}
            type="text"
            value={addressInput}
            onChange={(e) => setAddressInput(e.target.value)}
            placeholder="Search DuckDuckGo or enter website URL…"
            aria-label="Browser address and search bar"
            className="min-w-0 flex-1 bg-transparent text-xs text-[var(--ds-ink)] placeholder:text-[var(--ds-ink-3)] focus:outline-none"
          />
        </form>

        {/* Compact Right Controls: Bookmark, More Menu, Assistant */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleBookmark}
            disabled={!activeTab || activeTab.url === 'about:blank'}
            title={isBookmarked ? 'Remove bookmark' : 'Bookmark page'}
            aria-label="Bookmark page"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--ds-hover)] disabled:opacity-35 ${
              isBookmarked ? 'text-[var(--ds-accent)]' : 'text-[var(--ds-ink-2)]'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={!activeTab || activeTab.url === 'about:blank'}
            onClick={() => {
              ensureAudioUnlocked()
              void sendInteraction({ type: 'mute', muted: !(activeTab?.muted ?? false) })
            }}
            aria-label={activeTab?.muted ? 'Unmute tab audio' : 'Mute tab audio'}
            title={activeTab?.muted ? 'Unmute audio' : 'Mute audio'}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--ds-hover)] disabled:opacity-35 ${
              activeTab?.muted ? 'text-rose-500' : 'text-[var(--ds-ink-2)] hover:text-[var(--ds-ink)]'
            }`}
          >
            {activeTab?.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>

          {/* More (⋯) Menu */}
          <div ref={moreMenuRef} data-motion-id="MOTION-000157" className="relative">
            <button
              type="button"
              onClick={() => setMoreMenuOpen((o) => !o)}
              aria-label="Browser options"
              aria-expanded={moreMenuOpen}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ds-ink-2)] transition-transform duration-150 hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)] active:scale-90 motion-reduce:transform-none"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            {moreMenuPresence.rendered && (
              <div
                role="menu"
                className={`origin-top-right absolute right-0 top-full z-40 mt-1.5 w-60 rounded-xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)]/95 p-2 text-xs shadow-2xl backdrop-blur-xl transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  moreMenuPresence.phase === 'entered'
                    ? 'translate-y-0 scale-100 opacity-100'
                    : 'pointer-events-none -translate-y-1.5 scale-95 opacity-0'
                }`}
              >
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--ds-ink-3)]">
                  Rendering Quality
                </div>
                {(
                  [
                    ['smooth', '1080p · Smooth'],
                    ['balanced', '1080p · Balanced'],
                    ['high', '1080p · High Quality'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setPerfMode(id)
                      setMoreMenuOpen(false)
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left ${
                      perfMode === id
                        ? 'bg-[var(--ds-accent-soft)] font-medium text-[var(--ds-accent)]'
                        : 'text-[var(--ds-ink-2)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)]'
                    }`}
                  >
                    <span>{label}</span>
                    {perfMode === id && <span>✓</span>}
                  </button>
                ))}

                <div className="my-1.5 border-t border-[var(--ds-line)]" />

                <div className="flex items-center justify-between px-2 py-1">
                  <span className="text-[var(--ds-ink-2)]">Zoom</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={!activeTab || activeTab.url === 'about:blank'}
                      onClick={() => activeTab && void sendInteraction({ type: 'zoom', zoom: activeTab.zoom - 0.1 })}
                      aria-label="Zoom out"
                      className="rounded p-1 hover:bg-[var(--ds-hover)] disabled:opacity-35"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-10 text-center font-mono text-[11px]">
                      {Math.round((activeTab?.zoom ?? 1) * 100)}%
                    </span>
                    <button
                      type="button"
                      disabled={!activeTab || activeTab.url === 'about:blank'}
                      onClick={() => activeTab && void sendInteraction({ type: 'zoom', zoom: activeTab.zoom + 0.1 })}
                      aria-label="Zoom in"
                      className="rounded p-1 hover:bg-[var(--ds-hover)] disabled:opacity-35"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPrivateMode((p) => !p)
                    setMoreMenuOpen(false)
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-[var(--ds-ink-2)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)]"
                >
                  <span className="flex items-center gap-2">
                    <Shield className="h-3.5 w-3.5" />
                    <span>{privateMode ? 'Exit Private Session' : 'Private Session'}</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDiagnosticsOpen((d) => !d)
                    setMoreMenuOpen(false)
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[var(--ds-ink-2)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)]"
                >
                  <Activity className="h-3.5 w-3.5" />
                  <span>{diagnosticsOpen ? 'Hide Telemetry' : 'Show Telemetry'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFullscreen((f) => !f)
                    setMoreMenuOpen(false)
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[var(--ds-ink-2)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)]"
                >
                  {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  <span>{fullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
                </button>

                {activeTab && activeTab.url !== 'about:blank' && (
                  <a
                    href={activeTab.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[var(--ds-ink-2)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open Externally</span>
                  </a>
                )}

                <div className="my-1.5 border-t border-[var(--ds-line)]" />

                <button
                  type="button"
                  onClick={() => void clearBrowsingData()}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-rose-500 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear Browsing Data</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setAssistantOpen((o) => !o)}
            aria-label="Toggle AI browser assistant"
            className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-xs font-medium transition-colors ${
              assistantOpen
                ? 'border-[var(--ds-accent)]/40 bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]'
                : 'border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-ink-2)] hover:text-[var(--ds-ink)]'
            }`}
          >
            {assistantOpen ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
            <span className="hidden md:inline">Assistant</span>
          </button>
        </div>

        {/* Live Browser Loading Hairline Ribbon */}
        <div
          aria-hidden="true"
          data-motion-id="MOTION-000155"
          className={`pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden transition-opacity duration-200 ${
            isBrowserLoading ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div
            className={`h-full w-2/5 rounded-full bg-gradient-to-r from-transparent via-[var(--ds-accent)] to-transparent ${
              isBrowserLoading && !isStatic ? 'omni-progress-silk' : ''
            }`}
          />
        </div>
      </div>

      {/* Optional Developer Telemetry Strip */}
      {diagnosticsOpen && (
        <div className="flex flex-wrap items-center gap-4 border-b border-[var(--ds-line)] bg-[var(--ds-panel)] px-4 py-1 font-mono text-[11px] text-[var(--ds-ink-2)]">
          <span>Mode: {perfMode}</span>
          <span>Captured FPS: {diagSnapshot.capturedFps}</span>
          <span>Displayed FPS: {diagSnapshot.displayedFps}</span>
          <span>Dropped: {diagSnapshot.droppedFrames}</span>
          <span>Latency: {diagSnapshot.frameLatencyMs} ms</span>
          <span>Resolution: {diagSnapshot.resolution}</span>
        </div>
      )}

      {/* Main Browser Body */}
      <div className={`grid flex-1 ${assistantPresence.rendered ? 'lg:grid-cols-[minmax(0,1fr)_340px]' : 'grid-cols-1'}`}>
        <div className="flex min-w-0 flex-col bg-[var(--ds-bg)]">
          {browserError && (
            <div
              role="alert"
              className="flex items-center gap-2 border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-500"
            >
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{browserError}</span>
            </div>
          )}

          {loadingSession ? (
            <div className="flex flex-1 items-center justify-center p-8 text-xs text-[var(--ds-ink-2)]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[var(--ds-accent)]" />
              Starting browser session…
            </div>
          ) : !activeTab || activeTab.url === 'about:blank' ? (
            /* Theme-Coherent Safari/Zen/Orion-Inspired Start Page with Ambient GPU Aurora & Kinetic Favorites */
            <div
              data-motion-id="MOTION-000449"
              data-motion-tier="S+"
              className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-4 py-10"
            >
              {!isStatic && (
                <Suspense fallback={null}>
                  <ProceduralMotionSurface
                    recipe="curl-aurora"
                    intensity={0.55}
                    className="pointer-events-none absolute inset-0 opacity-35 dark:opacity-50"
                  />
                </Suspense>
              )}
              <div className={`relative z-10 w-full max-w-[680px] space-y-8 ${isStatic ? '' : 'omni-section-settle'}`}>
                <div className="text-center">
                  <div className="mx-auto mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)]/90 text-[var(--ds-accent)] shadow-sm backdrop-blur-md">
                    <Compass className={`h-5 w-5 ${isStatic ? '' : 'animate-[spin_14s_linear_infinite]'}`} aria-hidden="true" />
                  </div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--ds-ink-3)]">
                    {privateMode ? 'Private Session' : 'OmniAI Browser'}
                  </p>
                  <h2 className="mt-1.5 text-2xl font-semibold leading-[1.12] tracking-[-0.025em] text-[var(--ds-ink)]">
                    Start browsing with DuckDuckGo
                  </h2>
                  <p className="mt-1 text-xs text-[var(--ds-ink-2)]">
                    Enter a search query or website URL in the address bar above.
                  </p>
                </div>

                {/* Favorites / Bookmarks */}
                <section aria-label="Favorites">
                  <h3 className="mb-2.5 text-xs font-medium text-[var(--ds-ink-3)]">Favorites</h3>
                  <div className={`grid grid-cols-2 gap-2.5 sm:grid-cols-4 ${isStatic ? '' : 'omni-card-stagger'}`}>
                    {bookmarks.map((bm) => (
                      <button
                        key={bm.url}
                        type="button"
                        onClick={() => activeTab && void navigateTab(activeTab.id, bm.url)}
                        className={`group flex flex-col items-start rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)]/90 p-3 text-left backdrop-blur-sm ${
                          isStatic
                            ? 'transition-colors hover:border-[var(--ds-line-strong)] hover:bg-[var(--ds-panel-elevated)]'
                            : 'transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:border-[var(--ds-accent)]/50 hover:bg-[var(--ds-panel-elevated)] hover:shadow-md active:scale-[0.97]'
                        }`}
                      >
                        <span className="flex w-full items-center justify-between text-xs font-semibold text-[var(--ds-ink)]">
                          <span>{bm.title}</span>
                          <ExternalLink className="h-3 w-3 text-[var(--ds-ink-3)] opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100" aria-hidden="true" />
                        </span>
                        <span className="mt-0.5 w-full truncate text-[11px] text-[var(--ds-ink-3)]">
                          {bm.url.replace(/^https?:\/\//, '')}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>

                {/* Recent Websites */}
                {historyLog.length > 0 && (
                  <section aria-label="Recent websites">
                    <div className="mb-2.5 flex items-center justify-between">
                      <h3 className="text-xs font-medium text-[var(--ds-ink-3)]">Recent websites</h3>
                      <button
                        type="button"
                        onClick={() => void clearAllHistory()}
                        disabled={historyActionBusy}
                        className="text-[11px] font-medium text-[var(--ds-ink-3)] transition-colors hover:text-rose-500 disabled:opacity-45"
                      >
                        Clear history
                      </button>
                    </div>
                    <div className="divide-y divide-[var(--ds-line)] rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)]/90 backdrop-blur-sm">
                      {historyLog.slice(0, 4).map((entry) => (
                        <div
                          key={entry.url}
                          className="group flex w-full items-center justify-between gap-2 px-4 py-2.5 transition-all duration-150 first:rounded-t-xl last:rounded-b-xl hover:bg-[var(--ds-hover)]"
                        >
                          <button
                            type="button"
                            onClick={() => activeTab && void navigateTab(activeTab.id, entry.url)}
                            className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
                          >
                            <span className="truncate text-xs font-medium text-[var(--ds-ink)]">{entry.title}</span>
                            <span className="shrink-0 truncate text-[11px] text-[var(--ds-ink-3)]">
                              {entry.url.replace(/^https?:\/\//, '').slice(0, 36)}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteHistoryEntry(entry.url)}
                            disabled={historyActionBusy}
                            aria-label={`Delete ${entry.title} from history`}
                            title="Remove from history"
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--ds-ink-3)] opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:bg-rose-500/10 hover:text-rose-500 disabled:opacity-45"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Keyboard Shortcuts */}
                <div className={`flex flex-wrap items-center justify-center gap-2 text-[11px] text-[var(--ds-ink-3)] ${isStatic ? '' : 'omni-card-stagger'}`}>
                  {[
                    ['⌘L', 'Address bar'],
                    ['⌘T', 'New tab'],
                    ['⌘W', 'Close tab'],
                    ['⌘R', 'Reload'],
                    ['⌘⇧T', 'Reopen closed'],
                  ].map(([keys, label]) => (
                    <span
                      key={keys}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ds-line)] bg-[var(--ds-panel)]/85 px-2.5 py-1 backdrop-blur-sm transition-transform duration-150 hover:-translate-y-0.5"
                    >
                      <kbd className="font-mono font-semibold text-[var(--ds-ink-2)]">{keys}</kbd>
                      <span>{label}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            /* Full-Width, Full-Height Retina Canvas Viewport */
            <div className="flex flex-1 flex-col">
              <div
                ref={viewportContainerRef}
                tabIndex={0}
                onWheel={handleViewportWheel}
                onKeyDown={handleViewportKeyDown}
                aria-label="Interactive live browser viewport"
                className="relative flex flex-1 items-start justify-center overflow-auto bg-[var(--ds-bg)] focus:outline-none"
              >
                <canvas
                  ref={canvasRef}
                  width={BROWSER_VIEWPORT.width}
                  height={BROWSER_VIEWPORT.height}
                  onClick={handleCanvasClick}
                  onDoubleClick={handleCanvasDoubleClick}
                  onMouseMove={handleCanvasMouseMove}
                  onContextMenu={handleCanvasContextMenu}
                  className="w-full max-w-[1920px] cursor-pointer bg-[var(--ds-bg)] select-none"
                />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!typeDraft) return
                  void sendInteraction({ type: 'type', text: typeDraft })
                  setTypeDraft('')
                }}
                className="flex items-center gap-2 border-t border-[var(--ds-line)] bg-[var(--ds-panel)] px-3 py-1.5"
              >
                <input
                  type="text"
                  value={typeDraft}
                  onChange={(e) => setTypeDraft(e.target.value)}
                  placeholder="Click any input on the page above, then type here or directly on the viewport…"
                  aria-label="Send text to active webpage input"
                  className="min-w-0 flex-1 bg-transparent text-xs text-[var(--ds-ink)] placeholder:text-[var(--ds-ink-3)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--ds-ink)] hover:border-[var(--ds-accent)]"
                >
                  Send text
                </button>
                <button
                  type="button"
                  onClick={() => void sendInteraction({ type: 'press', key: 'Enter' })}
                  className="rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--ds-ink)] hover:border-[var(--ds-accent)]"
                >
                  Enter ↵
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Right Collapsible AI Browser Assistant & History Panel */}
        {assistantPresence.rendered && (
          <aside
            aria-label="AI Browser Assistant"
            className={`flex flex-col border-l border-[var(--ds-line)] bg-[var(--ds-panel)] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              assistantPresence.phase === 'entered'
                ? 'translate-x-0 opacity-100'
                : 'pointer-events-none translate-x-3 opacity-0'
            }`}
          >
            <div className="flex items-center gap-1 border-b border-[var(--ds-line)] px-3 py-2">
              <button
                type="button"
                onClick={() => setSidePanelTab('assistant')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ${
                  sidePanelTab === 'assistant'
                    ? 'bg-[var(--ds-panel-elevated)] text-[var(--ds-ink)]'
                    : 'text-[var(--ds-ink-2)] hover:text-[var(--ds-ink)]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--ds-accent)]" />
                <span>AI Assistant</span>
              </button>
              <button
                type="button"
                onClick={() => setSidePanelTab('history')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ${
                  sidePanelTab === 'history'
                    ? 'bg-[var(--ds-panel-elevated)] text-[var(--ds-ink)]'
                    : 'text-[var(--ds-ink-2)] hover:text-[var(--ds-ink)]'
                }`}
              >
                <History className="h-3.5 w-3.5" />
                <span>History</span>
              </button>
            </div>

            {sidePanelTab === 'assistant' ? (
              <div className="flex flex-1 flex-col justify-between gap-4 overflow-y-auto p-4">
                <div className="space-y-4">
                  <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)]/50 p-3 text-[11px] leading-4 text-[var(--ds-ink-2)]">
                    <input
                      type="checkbox"
                      checked={assistantAuthorized}
                      onChange={(e) => setAssistantAuthorized(e.target.checked)}
                      className="mt-0.5 accent-[var(--ds-accent)]"
                    />
                    <span>
                      Authorize reading the active webpage for analysis (treated as untrusted external content).
                    </span>
                  </label>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        ['summarize', 'Summarize page'],
                        ['extract-findings', 'Key findings'],
                        ['create-objectives', 'Objectives'],
                        ['extract-citations', 'Extract citation'],
                      ] as const
                    ).map(([act, label]) => (
                      <button
                        key={act}
                        type="button"
                        disabled={!assistantAuthorized || assistantLoading || !activeTab || activeTab.url === 'about:blank'}
                        onClick={() => void runAssistantAction(act)}
                        className="rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2.5 py-2 text-left text-xs font-medium text-[var(--ds-ink)] transition-colors hover:border-[var(--ds-accent)] disabled:opacity-45"
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {activeTab && activeTab.url !== 'about:blank' && (
                    <div className="space-y-1.5 border-t border-[var(--ds-line)] pt-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ds-ink-3)]">
                        Workflow Handoffs
                      </p>
                      <button
                        type="button"
                        onClick={() => onStartDeepResearch(activeTab.title || activeTab.url, activeTab.url)}
                        className="flex w-full items-center gap-2 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-3 py-2 text-xs font-medium text-[var(--ds-ink)] hover:border-[var(--ds-research)]"
                      >
                        <FileText className="h-3.5 w-3.5 text-[var(--ds-research)]" />
                        <span>Start Deep Research from page</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onFindRelatedImages(activeTab.title || activeTab.url)}
                        className="flex w-full items-center gap-2 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-3 py-2 text-xs font-medium text-[var(--ds-ink)] hover:border-[var(--ds-accent)]"
                      >
                        <ImageIcon className="h-3.5 w-3.5 text-[var(--ds-accent)]" />
                        <span>Find related images</span>
                      </button>
                    </div>
                  )}

                  {assistantError && (
                    <p role="alert" className="text-xs text-rose-500">
                      {assistantError}
                    </p>
                  )}

                  {assistantOutput && (
                    <div className="space-y-1.5 rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] p-3">
                      <div className="flex items-center justify-between text-[10px] text-[var(--ds-ink-3)]">
                        <span>{assistantProvenance === 'ai' ? 'AI Analysis' : 'Deterministic Extract'}</span>
                      </div>
                      <p className="whitespace-pre-wrap text-xs leading-5 text-[var(--ds-ink)]">
                        {assistantOutput}
                      </p>
                    </div>
                  )}
                </div>

                <div className="space-y-2 border-t border-[var(--ds-line)] pt-3">
                  <InlineAutoEnhance
                    value={assistantQuestion}
                    onApply={setAssistantQuestion}
                    workspace="browser"
                    context={
                      activeTab
                        ? {
                            domainNotes: `Active page: ${activeTab.title || activeTab.url}`,
                          }
                        : undefined
                    }
                    disabled={!assistantAuthorized || assistantLoading}
                    compact
                  />
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      void runAssistantAction('ask')
                    }}
                    className="flex gap-1.5"
                  >
                    <input
                      type="text"
                      value={assistantQuestion}
                      onChange={(e) => setAssistantQuestion(e.target.value)}
                      placeholder="Ask about this page…"
                      className="h-8 min-w-0 flex-1 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2.5 text-xs text-[var(--ds-ink)] focus:border-[var(--ds-accent)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!assistantAuthorized || assistantLoading || !assistantQuestion.trim()}
                      className="h-8 rounded-lg bg-[var(--ds-accent)] px-3 text-xs font-semibold text-white disabled:opacity-45"
                    >
                      Ask
                    </button>
                  </form>
                </div>
              </div>
            ) : (
              <div className="flex flex-1 flex-col overflow-y-auto p-4">
                {historyLog.length > 0 && (
                  <div className="mb-3 flex items-center justify-between border-b border-[var(--ds-line)] pb-2">
                    <span className="text-[11px] font-medium text-[var(--ds-ink-3)]">
                      {historyLog.length} {historyLog.length === 1 ? 'entry' : 'entries'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void clearAllHistory()}
                      disabled={historyActionBusy}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[var(--ds-ink-3)] transition-colors hover:bg-rose-500/10 hover:text-rose-500 disabled:opacity-45"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>Clear history</span>
                    </button>
                  </div>
                )}

                {historyError && (
                  <p role="alert" className="mb-2 text-xs text-rose-500">
                    {historyError}
                  </p>
                )}

                {historyLog.length > 0 ? (
                  <ul className="divide-y divide-[var(--ds-line)]">
                    {historyLog.map((entry) => {
                      const isEditing = editingHistoryUrl === entry.url
                      return (
                        <li key={entry.url} className="py-2.5">
                          {isEditing ? (
                            <form onSubmit={(e) => void saveEditHistory(e)} className="space-y-2">
                              <input
                                type="text"
                                value={editHistoryTitle}
                                onChange={(e) => setEditHistoryTitle(e.target.value)}
                                placeholder="Page title"
                                aria-label="History entry title"
                                className="h-7 w-full rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2 text-xs text-[var(--ds-ink)] focus:border-[var(--ds-accent)] focus:outline-none"
                              />
                              <input
                                type="text"
                                value={editHistoryUrl}
                                onChange={(e) => setEditHistoryUrl(e.target.value)}
                                placeholder="https://example.com"
                                aria-label="History entry URL"
                                className="h-7 w-full rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-elevated)] px-2 text-[11px] text-[var(--ds-ink-2)] focus:border-[var(--ds-accent)] focus:outline-none"
                              />
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={cancelEditHistory}
                                  disabled={historyActionBusy}
                                  className="inline-flex h-6 items-center gap-1 rounded-md border border-[var(--ds-line)] px-2 text-[11px] text-[var(--ds-ink-2)] hover:text-[var(--ds-ink)] disabled:opacity-45"
                                >
                                  <X className="h-3 w-3" aria-hidden="true" />
                                  <span>Cancel</span>
                                </button>
                                <button
                                  type="submit"
                                  disabled={historyActionBusy}
                                  className="inline-flex h-6 items-center gap-1 rounded-md bg-[var(--ds-accent)] px-2 text-[11px] font-medium text-white disabled:opacity-45"
                                >
                                  <Check className="h-3 w-3" aria-hidden="true" />
                                  <span>Save</span>
                                </button>
                              </div>
                            </form>
                          ) : (
                            <div className="group flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => activeTab && void navigateTab(activeTab.id, entry.url)}
                                className="min-w-0 flex-1 text-left"
                              >
                                <p className="truncate text-xs font-medium text-[var(--ds-ink)] hover:text-[var(--ds-accent)]">
                                  {entry.title}
                                </p>
                                <p className="truncate text-[11px] text-[var(--ds-ink-3)]">{entry.url}</p>
                              </button>
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => startEditHistory(entry)}
                                  disabled={historyActionBusy}
                                  aria-label={`Edit ${entry.title}`}
                                  title="Edit entry"
                                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--ds-ink-3)] transition-colors hover:bg-[var(--ds-hover)] hover:text-[var(--ds-ink)] disabled:opacity-45"
                                >
                                  <Pencil className="h-3 w-3" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void deleteHistoryEntry(entry.url)}
                                  disabled={historyActionBusy}
                                  aria-label={`Delete ${entry.title}`}
                                  title="Delete entry"
                                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--ds-ink-3)] transition-colors hover:bg-rose-500/10 hover:text-rose-500 disabled:opacity-45"
                                >
                                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <p className="py-8 text-center text-xs text-[var(--ds-ink-3)]">No browsing history in this session.</p>
                )}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  )
}
