import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { chromium, type Browser, type BrowserContext, type CDPSession, type Page } from 'playwright-core'
import { assertSafePublicHttpsUrl, isPublicHttpsSyntax } from './url-safety.ts'

import { BROWSER_VIEWPORT as VIEWPORT } from './browser-viewport.ts'

export type SearchEngineId = 'duckduckgo'
export type BrowserPerfMode = 'smooth' | 'balanced' | 'high'

export interface BrowserTabInfo {
  id: string
  url: string
  title: string
  favicon: string
  isLoading: boolean
  canGoBack: boolean
  canGoForward: boolean
  zoom: number
  muted?: boolean
  isSecure: boolean
  error: string | null
  historyIndex: number
  historyLength: number
}

export interface BrowserHistoryEntry {
  url: string
  title: string
  visitedAt: string
}

export interface ScreencastFrameEvent {
  tabId: string
  seq: number
  timestampMs: number
  dataBase64: string
  width: number
  height: number
  capturedFps: number
}

export interface AudioChunkEvent {
  tabId: string
  dataBase64: string
  sampleRate: number
}

interface InternalTab {
  id: string
  page: Page
  cdp: CDPSession | null
  title: string
  url: string
  favicon: string
  isLoading: boolean
  zoom: number
  muted: boolean
  error: string | null
  history: string[]
  historyIndex: number
  screencastActive: boolean
  screencastMode: BrowserPerfMode
  screencastSubscribers: number
  frameSeq: number
  lastFrameAt: number
  capturedFps: number
  emitter: EventEmitter
}

interface UserBrowserSession {
  userId: string
  privateMode: boolean
  profilePath: string | null
  context: BrowserContext
  tabs: Map<string, InternalTab>
  activeTabId: string | null
  historyLog: BrowserHistoryEntry[]
  lastActiveAt: number
  verifiedHosts: Map<string, number>
}

const MAX_TABS_PER_USER = 6
const MAX_ACTIVE_SESSIONS = 12
const IDLE_TIMEOUT_MS = 10 * 60_000
const PROFILE_ROOT = join(process.cwd(), '.omni-browser-profiles')
const HOST_CACHE_TTL_MS = 5 * 60_000

function getUserProfilePath(userId: string): string {
  mkdirSync(PROFILE_ROOT, { recursive: true, mode: 0o700 })
  const hash = createHash('sha256').update(userId).digest('hex').slice(0, 32)
  return join(PROFILE_ROOT, `${hash}.json`)
}

function resolveChromiumPath(): string | null {
  const envPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  if (envPath && existsSync(envPath)) return envPath
  const bundledChrome = chromium.executablePath()
  if (existsSync(bundledChrome)) return bundledChrome
  const sysChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  return existsSync(sysChrome) ? sysChrome : null
}

export function resolveAddressBarTarget(
  rawInput: string,
  _searchEngine: SearchEngineId = 'duckduckgo',
): { targetUrl: string; isSearch: boolean } {
  const trimmed = rawInput.trim()
  if (!trimmed) return { targetUrl: 'https://duckduckgo.com', isSearch: false }

  const looksLikeUrl =
    /^https?:\/\//i.test(trimmed) ||
    (!trimmed.includes(' ') && /^[a-z0-9.-]+\.[a-z]{2,}(?:\/.*)?$/i.test(trimmed))

  if (looksLikeUrl) {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    return { targetUrl: withScheme, isSearch: false }
  }

  const q = encodeURIComponent(trimmed)
  return { targetUrl: `https://duckduckgo.com/?q=${q}`, isSearch: true }
}

const PERF_PRESETS: Record<
  BrowserPerfMode,
  { format: 'jpeg' | 'png'; quality?: number; maxWidth: number; maxHeight: number; everyNthFrame: number }
> = {
  smooth: { format: 'jpeg', quality: 58, maxWidth: 1280, maxHeight: 720, everyNthFrame: 1 },
  balanced: { format: 'jpeg', quality: 72, maxWidth: 1440, maxHeight: 810, everyNthFrame: 1 },
  high: { format: 'jpeg', quality: 82, maxWidth: VIEWPORT.width, maxHeight: VIEWPORT.height, everyNthFrame: 1 },
}

class BrowserSessionManager {
  private browser: Browser | null = null
  private launching: Promise<Browser> | null = null
  private sessions = new Map<string, UserBrowserSession>()
  private cleanupTimer: ReturnType<typeof setInterval> | null = null

  constructor() {
    if (!this.cleanupTimer) {
      this.cleanupTimer = setInterval(() => {
        void this.evictIdleSessions()
      }, 60_000)
      if (typeof this.cleanupTimer.unref === 'function') this.cleanupTimer.unref()
    }
  }

  private async ensureBrowser(): Promise<Browser> {
    if (this.browser && this.browser.isConnected()) return this.browser
    if (this.launching) return this.launching

    this.launching = (async () => {
      const executablePath = resolveChromiumPath()
      const launched = await chromium.launch({
        headless: true,
        chromiumSandbox: true,
        ignoreDefaultArgs: ['--mute-audio'],
        ...(executablePath ? { executablePath } : {}),
        args: [
          '--disable-dev-shm-usage',
          '--no-first-run',
          '--enable-gpu-rasterization',
          '--enable-accelerated-2d-canvas',
          '--enable-zero-copy',
          '--ignore-gpu-blocklist',
          '--disable-ipc-flooding-protection',
          '--disable-background-timer-throttling',
          '--disable-backgrounding-occluded-windows',
          '--disable-renderer-backgrounding',
          '--autoplay-policy=no-user-gesture-required',
        ],
      })
      launched.on('disconnected', () => {
        this.browser = null
        this.sessions.clear()
      })
      this.browser = launched
      this.launching = null
      return launched
    })().catch((err) => {
      this.launching = null
      throw err
    })

    return this.launching
  }

  private async persistSessionState(session: UserBrowserSession) {
    if (session.privateMode || !session.profilePath) return
    await session.context.storageState({ path: session.profilePath }).catch(() => {})
  }

  private async evictIdleSessions() {
    const now = Date.now()
    for (const [userId, session] of this.sessions.entries()) {
      if (now - session.lastActiveAt > IDLE_TIMEOUT_MS) {
        await this.destroySession(userId)
      }
    }
  }

  private async getOrCreateSession(userId: string, privateMode = false): Promise<UserBrowserSession> {
    const existing = this.sessions.get(userId)
    if (existing && existing.privateMode === privateMode) {
      existing.lastActiveAt = Date.now()
      return existing
    }
    if (existing && existing.privateMode !== privateMode) {
      await this.destroySession(userId)
    }

    if (this.sessions.size >= MAX_ACTIVE_SESSIONS) {
      let oldestId: string | null = null
      let oldestTs = Infinity
      for (const [id, s] of this.sessions.entries()) {
        if (s.lastActiveAt < oldestTs) {
          oldestTs = s.lastActiveAt
          oldestId = id
        }
      }
      if (oldestId) await this.destroySession(oldestId)
    }

    const browser = await this.ensureBrowser()
    const profilePath = privateMode ? null : getUserProfilePath(userId)
    const hasSavedState = Boolean(profilePath && existsSync(profilePath))

    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 1,
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      acceptDownloads: false,
      permissions: [],
      ...(hasSavedState && profilePath ? { storageState: profilePath } : {}),
    })

    const verifiedHosts = new Map<string, number>()

    // Fast SSRF / private-network egress guard with 5-minute safe-host cache
    await context.route('**/*', async (route) => {
      const reqUrl = route.request().url()
      if (reqUrl.startsWith('about:') || reqUrl.startsWith('blob:') || reqUrl.startsWith('data:')) {
        await route.continue()
        return
      }
      try {
        const parsed = new URL(reqUrl)
        const cachedUntil = verifiedHosts.get(parsed.hostname)
        if (cachedUntil && cachedUntil > Date.now() && isPublicHttpsSyntax(reqUrl)) {
          await route.continue()
          return
        }
        await assertSafePublicHttpsUrl(reqUrl)
        verifiedHosts.set(parsed.hostname, Date.now() + HOST_CACHE_TTL_MS)
        await route.continue()
      } catch {
        await route.abort('blockedbyclient')
      }
    })

    const session: UserBrowserSession = {
      userId,
      privateMode,
      profilePath,
      context,
      tabs: new Map(),
      activeTabId: null,
      historyLog: [],
      lastActiveAt: Date.now(),
      verifiedHosts,
    }
    this.sessions.set(userId, session)
    return session
  }

  private attachTabListeners(session: UserBrowserSession, tab: InternalTab) {
    void tab.page
      .exposeFunction('__omniAudioChunk', (dataBase64: string, sampleRate: number) => {
        if (tab.muted || tab.screencastSubscribers === 0) return
        const evt: AudioChunkEvent = {
          tabId: tab.id,
          dataBase64,
          sampleRate: Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 48000,
        }
        tab.emitter.emit('audio', evt)
      })
      .catch(() => {})

    void tab.page
      .addInitScript(() => {
        if ((window as unknown as { __omniAudioHooked?: boolean }).__omniAudioHooked) return
        ;(window as unknown as { __omniAudioHooked?: boolean }).__omniAudioHooked = true

        let tapCtx: AudioContext | null = null
        let tapProc: ScriptProcessorNode | null = null
        let tapGain: GainNode | null = null
        const tappedMedia = new WeakSet<HTMLMediaElement>()

        const ensureTap = () => {
          if (tapCtx && tapProc && tapGain) {
            if (tapCtx.state === 'suspended') void tapCtx.resume().catch(() => {})
            return true
          }
          try {
            const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
            if (!Ctx) return false
            tapCtx = new Ctx()
            tapGain = tapCtx.createGain()
            tapProc = tapCtx.createScriptProcessor(4096, 1, 1)
            tapProc.onaudioprocess = (e) => {
              const fn = (window as unknown as { __omniAudioChunk?: (b64: string, sr: number) => void }).__omniAudioChunk
              if (typeof fn !== 'function') return
              const input = e.inputBuffer.getChannelData(0)
              let hasSignal = false
              const pcm = new Int16Array(input.length)
              for (let i = 0; i < input.length; i++) {
                const s = Math.max(-1, Math.min(1, input[i]))
                if (s > 0.0005 || s < -0.0005) hasSignal = true
                pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff
              }
              if (!hasSignal) return
              const bytes = new Uint8Array(pcm.buffer)
              const chunks: string[] = []
              for (let i = 0; i < bytes.length; i += 4096) {
                chunks.push(String.fromCharCode(...bytes.subarray(i, Math.min(bytes.length, i + 4096))))
              }
              fn(btoa(chunks.join('')), tapCtx?.sampleRate ?? 48000)
            }
            tapGain.connect(tapProc)
            tapProc.connect(tapCtx.destination)
            if (tapCtx.state === 'suspended') void tapCtx.resume().catch(() => {})
            return true
          } catch {
            return false
          }
        }

        const tapMediaElement = (el: HTMLMediaElement) => {
          if (tappedMedia.has(el)) return
          tappedMedia.add(el)
          try {
            if (!ensureTap() || !tapCtx || !tapGain) return
            const streamFn = (el as unknown as { captureStream?: () => MediaStream; mozCaptureStream?: () => MediaStream }).captureStream
              || (el as unknown as { mozCaptureStream?: () => MediaStream }).mozCaptureStream
            if (typeof streamFn !== 'function') return
            const stream = streamFn.call(el)
            if (!stream || stream.getAudioTracks().length === 0) return
            const src = tapCtx.createMediaStreamSource(stream)
            src.connect(tapGain)
          } catch {
            // Cross-origin media without CORS cannot be captured by captureStream
          }
        }

        document.addEventListener(
          'play',
          (ev) => {
            if (ev.target instanceof HTMLMediaElement) tapMediaElement(ev.target)
          },
          true,
        )
        document.addEventListener(
          'playing',
          (ev) => {
            if (ev.target instanceof HTMLMediaElement) tapMediaElement(ev.target)
          },
          true,
        )

        const origConnect = AudioNode.prototype.connect as (...args: unknown[]) => unknown
        AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
          const dest = args[0]
          try {
            if (
              dest &&
              typeof dest === 'object' &&
              'context' in dest &&
              (dest as AudioDestinationNode) === (dest as AudioDestinationNode).context?.destination &&
              this.context !== tapCtx &&
              ensureTap() &&
              tapCtx &&
              tapGain
            ) {
              const streamDest = (this.context as AudioContext).createMediaStreamDestination()
              origConnect.call(this, streamDest)
              const mirrorSrc = tapCtx.createMediaStreamSource(streamDest.stream)
              mirrorSrc.connect(tapGain)
            }
          } catch {
            // ignore WebAudio mirror errors
          }
          return origConnect.apply(this, args)
        } as typeof AudioNode.prototype.connect
      })
      .catch(() => {})

    tab.page.on('framenavigated', (frame) => {
      if (frame !== tab.page.mainFrame()) return
      const nextUrl = frame.url()
      if (nextUrl && nextUrl !== 'about:blank') {
        tab.url = nextUrl
        tab.favicon = (() => {
          try {
            return `${new URL(nextUrl).origin}/favicon.ico`
          } catch {
            return ''
          }
        })()
      }
    })

    tab.page.on('load', async () => {
      tab.isLoading = false
      try {
        tab.title = (await tab.page.title()) || tab.url
      } catch {
        tab.title = tab.url
      }
      if (tab.url && tab.url !== 'about:blank') {
        session.historyLog = [
          { url: tab.url, title: tab.title, visitedAt: new Date().toISOString() },
          ...session.historyLog.filter((h) => h.url !== tab.url),
        ].slice(0, 40)
        void this.persistSessionState(session)
      }
    })

    tab.page.on('popup', async (popup) => {
      try {
        const popupUrl = popup.url()
        await popup.close()
        if (popupUrl && popupUrl.startsWith('https://') && session.tabs.size < MAX_TABS_PER_USER) {
          const newTab = await this.createTab(session.userId, popupUrl)
          session.activeTabId = newTab.id
        }
      } catch {
        // ignore closed popup
      }
    })
  }

  private async ensureCdpScreencast(tab: InternalTab, mode: BrowserPerfMode) {
    if (!tab.cdp) {
      tab.cdp = await tab.page.context().newCDPSession(tab.page)
      tab.cdp.on('Page.screencastFrame', (payload) => {
        const now = performance.now()
        const dt = tab.lastFrameAt > 0 ? now - tab.lastFrameAt : 16.67
        tab.lastFrameAt = now
        const instFps = dt > 0 ? Math.min(120, 1000 / dt) : 60
        tab.capturedFps = tab.capturedFps === 0 ? instFps : tab.capturedFps * 0.8 + instFps * 0.2
        tab.frameSeq += 1

        const frameEvent: ScreencastFrameEvent = {
          tabId: tab.id,
          seq: tab.frameSeq,
          timestampMs: Date.now(),
          dataBase64: payload.data,
          width: payload.metadata?.deviceWidth ?? VIEWPORT.width,
          height: payload.metadata?.deviceHeight ?? VIEWPORT.height,
          capturedFps: Number(tab.capturedFps.toFixed(1)),
        }
        // Acknowledge immediately so Chromium's compositor pipelines the next frame without waiting
        void tab.cdp?.send('Page.screencastFrameAck', { sessionId: payload.sessionId }).catch(() => {})
        tab.emitter.emit('frame', frameEvent)
      })
    }

    if (!tab.screencastActive || tab.screencastMode !== mode) {
      if (tab.screencastActive) {
        await tab.cdp.send('Page.stopScreencast').catch(() => {})
      }
      const preset = PERF_PRESETS[mode]
      await tab.cdp.send('Page.startScreencast', {
        format: preset.format,
        ...(preset.quality !== undefined ? { quality: preset.quality } : {}),
        maxWidth: preset.maxWidth,
        maxHeight: preset.maxHeight,
        everyNthFrame: preset.everyNthFrame,
      })
      tab.screencastActive = true
      tab.screencastMode = mode
    }
  }

  hasActiveUserTab(userId: string, tabId: string): boolean {
    const session = this.sessions.get(userId)
    if (!session) return false
    session.lastActiveAt = Date.now()
    return session.tabs.has(tabId)
  }

  async subscribeScreencast(
    userId: string,
    tabId: string,
    mode: BrowserPerfMode,
    onFrame: (frame: ScreencastFrameEvent) => void,
  ): Promise<() => Promise<void>> {
    const session = await this.getOrCreateSession(userId)
    const tab = session.tabs.get(tabId)
    if (!tab) throw new Error('Tab not found in your browser session.')

    tab.screencastSubscribers += 1
    tab.emitter.on('frame', onFrame)
    await this.ensureCdpScreencast(tab, mode)

    return async () => {
      tab.emitter.off('frame', onFrame)
      tab.screencastSubscribers = Math.max(0, tab.screencastSubscribers - 1)
      if (tab.screencastSubscribers === 0 && tab.screencastActive && tab.cdp) {
        tab.screencastActive = false
        await tab.cdp.send('Page.stopScreencast').catch(() => {})
      }
    }
  }

  async subscribeAudio(
    userId: string,
    tabId: string,
    onAudio: (chunk: AudioChunkEvent) => void,
  ): Promise<() => void> {
    const session = await this.getOrCreateSession(userId)
    const tab = session.tabs.get(tabId)
    if (!tab) throw new Error('Tab not found in your browser session.')
    tab.emitter.on('audio', onAudio)
    return () => {
      tab.emitter.off('audio', onAudio)
    }
  }

  private toTabInfo(tab: InternalTab): BrowserTabInfo {
    return {
      id: tab.id,
      url: tab.url,
      title: tab.title || 'New Tab',
      favicon: tab.favicon,
      isLoading: tab.isLoading,
      canGoBack: tab.historyIndex > 0,
      canGoForward: tab.historyIndex < tab.history.length - 1,
      zoom: tab.zoom,
      muted: tab.muted,
      isSecure: tab.url.startsWith('https://'),
      error: tab.error,
      historyIndex: tab.historyIndex,
      historyLength: tab.history.length,
    }
  }

  async getSessionState(userId: string, privateMode = false): Promise<{
    tabs: BrowserTabInfo[]
    activeTabId: string | null
    history: BrowserHistoryEntry[]
    privateMode: boolean
  }> {
    const session = await this.getOrCreateSession(userId, privateMode)
    if (session.tabs.size === 0) {
      await this.createTab(userId)
    }
    return {
      tabs: [...session.tabs.values()].map((t) => this.toTabInfo(t)),
      activeTabId: session.activeTabId,
      history: session.historyLog,
      privateMode: session.privateMode,
    }
  }

  async createTab(userId: string, initialUrl?: string): Promise<BrowserTabInfo> {
    const session = await this.getOrCreateSession(userId)
    if (session.tabs.size >= MAX_TABS_PER_USER) {
      throw new Error(`Maximum of ${MAX_TABS_PER_USER} concurrent tabs reached. Close a tab first.`)
    }
    const page = await session.context.newPage()
    const id = randomUUID()
    const emitter = new EventEmitter()
    emitter.setMaxListeners(10)

    const tab: InternalTab = {
      id,
      page,
      cdp: null,
      title: 'New Tab',
      url: 'about:blank',
      favicon: '',
      isLoading: false,
      zoom: 1,
      muted: false,
      error: null,
      history: [],
      historyIndex: -1,
      screencastActive: false,
      screencastMode: 'smooth',
      screencastSubscribers: 0,
      frameSeq: 0,
      lastFrameAt: 0,
      capturedFps: 0,
      emitter,
    }
    this.attachTabListeners(session, tab)
    session.tabs.set(id, tab)
    session.activeTabId = id

    if (initialUrl) {
      await this.navigate(userId, id, initialUrl)
    }
    return this.toTabInfo(tab)
  }

  async setActiveTab(userId: string, tabId: string): Promise<BrowserTabInfo> {
    const session = await this.getOrCreateSession(userId)
    const tab = session.tabs.get(tabId)
    if (!tab) throw new Error('Tab not found in your browser session.')
    session.activeTabId = tabId
    return this.toTabInfo(tab)
  }

  async closeTab(userId: string, tabId: string): Promise<{
    tabs: BrowserTabInfo[]
    activeTabId: string | null
  }> {
    const session = await this.getOrCreateSession(userId)
    const tab = session.tabs.get(tabId)
    if (!tab) throw new Error('Tab not found.')
    if (tab.cdp) {
      await tab.cdp.send('Page.stopScreencast').catch(() => {})
      await tab.cdp.detach().catch(() => {})
    }
    await tab.page.close().catch(() => {})
    session.tabs.delete(tabId)
    await this.persistSessionState(session)

    if (session.tabs.size === 0) {
      await this.createTab(userId)
    } else if (session.activeTabId === tabId) {
      session.activeTabId = [...session.tabs.keys()][0] ?? null
    }

    return {
      tabs: [...session.tabs.values()].map((t) => this.toTabInfo(t)),
      activeTabId: session.activeTabId,
    }
  }

  async navigate(
    userId: string,
    tabId: string,
    input: string,
    searchEngine: SearchEngineId = 'duckduckgo',
  ): Promise<BrowserTabInfo> {
    const session = await this.getOrCreateSession(userId)
    const tab = session.tabs.get(tabId)
    if (!tab) throw new Error('Tab not found in your browser session.')

    const { targetUrl } = resolveAddressBarTarget(input, searchEngine)
    await assertSafePublicHttpsUrl(targetUrl)

    tab.isLoading = true
    tab.error = null
    tab.url = targetUrl

    try {
      await tab.page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 20_000 })
      const finalUrl = tab.page.url()
      if (finalUrl && finalUrl !== 'about:blank') {
        await assertSafePublicHttpsUrl(finalUrl)
        tab.url = finalUrl
      }
      tab.title = (await tab.page.title()) || tab.url
      tab.isLoading = false
      const truncated = tab.history.slice(0, tab.historyIndex + 1)
      if (truncated[truncated.length - 1] !== tab.url) {
        truncated.push(tab.url)
      }
      tab.history = truncated
      tab.historyIndex = truncated.length - 1
      session.historyLog = [
        { url: tab.url, title: tab.title, visitedAt: new Date().toISOString() },
        ...session.historyLog.filter((h) => h.url !== tab.url),
      ].slice(0, 40)
      void this.persistSessionState(session)
    } catch (err) {
      tab.isLoading = false
      tab.error = err instanceof Error ? err.message : 'Navigation failed or blocked.'
    }

    return this.toTabInfo(tab)
  }

  async interact(
    userId: string,
    tabId: string,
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
  ): Promise<BrowserTabInfo> {
    const session = await this.getOrCreateSession(userId)
    const tab = session.tabs.get(tabId)
    if (!tab) throw new Error('Tab not found in your browser session.')

    try {
      switch (action.type) {
        case 'click': {
          const cx = Math.max(0, Math.min(VIEWPORT.width, action.x))
          const cy = Math.max(0, Math.min(VIEWPORT.height, action.y))
          const btn = action.button ?? 'left'
          if (tab.cdp) {
            await tab.cdp.send('Input.dispatchMouseEvent', {
              type: 'mouseMoved',
              x: cx,
              y: cy,
            })
            await tab.cdp.send('Input.dispatchMouseEvent', {
              type: 'mousePressed',
              x: cx,
              y: cy,
              button: btn,
              clickCount: 1,
            })
            await tab.cdp.send('Input.dispatchMouseEvent', {
              type: 'mouseReleased',
              x: cx,
              y: cy,
              button: btn,
              clickCount: 1,
            })
          } else {
            await tab.page.mouse.click(cx, cy, { button: btn })
          }
          break
        }
        case 'dblclick': {
          const dx = Math.max(0, Math.min(VIEWPORT.width, action.x))
          const dy = Math.max(0, Math.min(VIEWPORT.height, action.y))
          if (tab.cdp) {
            await tab.cdp.send('Input.dispatchMouseEvent', {
              type: 'mousePressed',
              x: dx,
              y: dy,
              button: 'left',
              clickCount: 2,
            })
            await tab.cdp.send('Input.dispatchMouseEvent', {
              type: 'mouseReleased',
              x: dx,
              y: dy,
              button: 'left',
              clickCount: 2,
            })
          } else {
            await tab.page.mouse.dblclick(dx, dy)
          }
          break
        }
        case 'move':
          if (tab.cdp) {
            void tab.cdp
              .send('Input.dispatchMouseEvent', {
                type: 'mouseMoved',
                x: Math.max(0, Math.min(VIEWPORT.width, action.x)),
                y: Math.max(0, Math.min(VIEWPORT.height, action.y)),
              })
              .catch(() => {})
          } else {
            await tab.page.mouse.move(
              Math.max(0, Math.min(VIEWPORT.width, action.x)),
              Math.max(0, Math.min(VIEWPORT.height, action.y)),
            )
          }
          break
        case 'wheel':
          if (tab.cdp) {
            void tab.cdp
              .send('Input.dispatchMouseEvent', {
                type: 'mouseWheel',
                x: action.x !== undefined ? Math.max(0, Math.min(VIEWPORT.width, action.x)) : Math.round(VIEWPORT.width / 2),
                y: action.y !== undefined ? Math.max(0, Math.min(VIEWPORT.height, action.y)) : Math.round(VIEWPORT.height / 2),
                deltaX: action.deltaX,
                deltaY: action.deltaY,
              })
              .catch(() => {})
          } else {
            await tab.page.mouse.wheel(action.deltaX, action.deltaY)
          }
          break
        case 'type':
          if (tab.cdp) {
            await tab.cdp.send('Input.insertText', { text: action.text.slice(0, 500) })
          } else {
            await tab.page.keyboard.type(action.text.slice(0, 500))
          }
          break
        case 'press':
          await tab.page.keyboard.press(action.key)
          break
        case 'back':
          if (tab.historyIndex > 0) {
            tab.historyIndex -= 1
            await tab.page.goBack({ waitUntil: 'domcontentloaded', timeout: 10_000 }).catch(() => {})
          }
          break
        case 'forward':
          if (tab.historyIndex < tab.history.length - 1) {
            tab.historyIndex += 1
            await tab.page.goForward({ waitUntil: 'domcontentloaded', timeout: 10_000 }).catch(() => {})
          }
          break
        case 'reload':
          await tab.page.reload({ waitUntil: 'domcontentloaded', timeout: 15_000 }).catch(() => {})
          break
        case 'stop':
          await tab.page.evaluate(() => window.stop()).catch(() => {})
          tab.isLoading = false
          break
        case 'zoom':
          tab.zoom = Math.max(0.5, Math.min(1.75, action.zoom))
          await tab.page
            .evaluate((z) => {
              document.documentElement.style.zoom = String(z)
            }, tab.zoom)
            .catch(() => {})
          break
        case 'mute':
          tab.muted = action.muted
          await tab.page
            .evaluate((m) => {
              document.querySelectorAll('video, audio').forEach((el) => {
                ;(el as HTMLMediaElement).muted = m
              })
            }, tab.muted)
            .catch(() => {})
          break
      }

      if (
        action.type === 'back' ||
        action.type === 'forward' ||
        action.type === 'reload'
      ) {
        const currentUrl = tab.page.url()
        if (currentUrl && currentUrl !== 'about:blank') {
          tab.url = currentUrl
        }
        tab.title = (await tab.page.title().catch(() => tab.title)) || tab.title
      }
    } catch (err) {
      tab.error = err instanceof Error ? err.message : 'Interaction failed.'
    }

    return this.toTabInfo(tab)
  }

  async captureFrame(userId: string, tabId: string): Promise<{
    imageBase64: string
    tab: BrowserTabInfo
  }> {
    const session = await this.getOrCreateSession(userId)
    const tab = session.tabs.get(tabId)
    if (!tab) throw new Error('Tab not found in your browser session.')

    const buffer = await tab.page.screenshot({ type: 'jpeg', quality: 75 })
    return {
      imageBase64: buffer.toString('base64'),
      tab: this.toTabInfo(tab),
    }
  }

  async extractPageContext(userId: string, tabId: string): Promise<{
    url: string
    title: string
    selectedText: string
    text: string
    links: Array<{ text: string; href: string }>
  }> {
    const session = await this.getOrCreateSession(userId)
    const tab = session.tabs.get(tabId)
    if (!tab) throw new Error('Tab not found in your browser session.')

    const extracted = await tab.page.evaluate(() => {
      const selectedText = window.getSelection()?.toString().trim() ?? ''
      const title = document.title || location.href
      const text = (document.body?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 8000)
      const links = [...document.querySelectorAll('a[href^="https://"]')]
        .slice(0, 12)
        .map((a) => ({
          text: (a.textContent || '').trim().slice(0, 80),
          href: (a as HTMLAnchorElement).href,
        }))
        .filter((l) => l.text && l.href)
      return { selectedText, title, text, links }
    })

    return {
      url: tab.url,
      title: extracted.title,
      selectedText: extracted.selectedText,
      text: extracted.text,
      links: extracted.links,
    }
  }

  async clearProfileData(userId: string): Promise<void> {
    const profilePath = getUserProfilePath(userId)
    await this.destroySession(userId, false)
    if (existsSync(profilePath)) {
      rmSync(profilePath, { force: true })
    }
  }

  async destroySession(userId: string, persist = true): Promise<void> {
    const session = this.sessions.get(userId)
    if (!session) return
    if (persist) await this.persistSessionState(session)
    for (const tab of session.tabs.values()) {
      if (tab.cdp) {
        await tab.cdp.send('Page.stopScreencast').catch(() => {})
        await tab.cdp.detach().catch(() => {})
      }
    }
    this.sessions.delete(userId)
    await session.context.close().catch(() => {})
  }

  async shutdown(): Promise<void> {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer)
      this.cleanupTimer = null
    }
    for (const userId of [...this.sessions.keys()]) {
      await this.destroySession(userId, false)
    }
    if (this.browser) {
      await this.browser.close().catch(() => {})
      this.browser = null
    }
  }

  getDiagnostics(): {
    browserConnected: boolean
    activeSessionCount: number
    totalOpenTabs: number
  } {
    let totalOpenTabs = 0
    for (const s of this.sessions.values()) totalOpenTabs += s.tabs.size
    return {
      browserConnected: Boolean(this.browser && this.browser.isConnected()),
      activeSessionCount: this.sessions.size,
      totalOpenTabs,
    }
  }
}

const MANAGER_VERSION = 4

const globalForBrowser = globalThis as unknown as {
  __omniaiBrowserManager?: BrowserSessionManager
  __omniaiBrowserManagerVersion?: number
}

export function getBrowserSessionManager(): BrowserSessionManager {
  const existing = globalForBrowser.__omniaiBrowserManager
  if (
    !existing ||
    globalForBrowser.__omniaiBrowserManagerVersion !== MANAGER_VERSION ||
    typeof existing.subscribeAudio !== 'function'
  ) {
    const created = new BrowserSessionManager()
    globalForBrowser.__omniaiBrowserManager = created
    globalForBrowser.__omniaiBrowserManagerVersion = MANAGER_VERSION
    return created
  }
  return existing
}
