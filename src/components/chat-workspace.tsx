'use client'

import Link from 'next/link'
import ConversationLibrary from '@/components/conversation-library'
import { ChatHeader } from '@/components/chat-header'
import { ProjectSwitcher } from '@/components/project-switcher'
import { ModelSelector, chatModelLabel } from '@/components/model-selector'
import { ModelEffortSelector } from '@/components/model-effort-selector'
import { getModelControlCapabilities, type EffortLevel, type SpeedPreference } from '@/lib/model-capabilities'
import { UserMessage } from '@/components/user-message'
import { AssistantMessage } from '@/components/assistant-message'
import { ChatComposer } from '@/components/chat-composer'
import { OmniLogoMark } from '@/components/omni-logo'
import { DEFAULT_REPLY_TOKENS, PAUSED_ERROR } from '@/lib/chat-settings'
import { requiresTrainingConsent } from '@/lib/flagship-models'
import { AttachmentCards, readAttachmentFiles, type DisplayAttachment } from '@/components/chat-attachments'
import { attachmentPrompt, MAX_ATTACHMENTS, MAX_IMAGES, MAX_FILE_TEXT, MAX_MESSAGE_CHARS, MAX_COMPOSED_PROMPT_CHARS, supportsChatImages, type ChatAttachment } from '@/lib/chat-attachments'
import { GoogleImageSearchPanel } from '@/components/GoogleImageSearchPanel'
import { ArrowDown } from 'lucide-react'
import { useMotion } from '@/providers/MotionProvider'
import { usePresenceState } from '@/lib/motion/presence'
import { ClipboardEvent, FormEvent, KeyboardEvent, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

const InteractiveParticleCloud = lazy(() =>
  import('@/components/motion/webgl/InteractiveParticleCloud').then((m) => ({
    default: m.InteractiveParticleCloud,
  })),
)

type Model = {
  id: string
  displayName: string
  providerModelId: string
  contextWindow: number | null
  maxOutputTokens: number | null
  capabilities: unknown
  provider: { key: string; name: string; costCurrency: string }
}

type Message = {
  id: string;
  storedId?: string;
  continuationOfId?: string | null;
  role: 'USER' | 'ASSISTANT';
  content: string;
  attachments?: DisplayAttachment[];
  isComplete?: boolean;
  model?: { id?: string; displayName: string; provider: { name: string } } | null
  // Google Image Search panel
  googleImageSearch?: { query: string }
  // Media search load more
  loadMore?: { query: string; offset: number; hasMore: boolean; loading: boolean; kind?: 'image' | 'video' }
}
type Recommendation = { modelId: string; model: string; provider: string; currency: string; estimatedCost: string | null; averageLatencyMs: number | null; reason: string }

function newMessageId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function getMediaSearchQuery(text: string) {
  const normalizedText = text.replace(/\bbikni\b/gi, 'bikini')
  const swimwearRequest = /\b(bikini|bikinis|swimwear|swimsuit|swimsuits|beachwear)\b/i.test(normalizedText)
  const subjectMatches = Array.from(normalizedText.matchAll(/\b(?:images?|photos?|pictures?|videos?|clips?)\s+(?:of|for)\s*:?\s*(.+?)(?=$|[.!?\n])/gi))
  const subjectMatch = subjectMatches[subjectMatches.length - 1]
  if (subjectMatch) {
    const subject = subjectMatch[1].replace(/[\[\]]/g, '').trim()
    if (/^(?:person'?s?\s+name|name)$/i.test(subject)) return { query: '', needsName: true }
    if (subject) {
      const suffix = swimwearRequest ? ' bikini swimwear beach fashion photo' : ''
      return { query: `${subject}${suffix}`.trim(), needsName: false }
    }
  }

  const query = normalizedText
    .replace(/^(?:please\s+)?(?:can you\s+)?(?:search|find|show|get|browse|look\s+up)\s+(?:me\s+)?(?:reference\s+)?(?:google\s+)?(?:images?|photos?|pictures?|videos?|clips?)\s*(?:of|for)?\s*:?\s*/i, '')
    .replace(/\b(?:publicly available|non-explicit|actual photos|original source links|directly inside this chat|image results|video results)\b/gi, ' ')
    .replace(/\bbikni\b/gi, 'bikini')
    .replace(/\s+/g, ' ')
    .trim()
  return { query: query || text.trim(), needsName: false }
}

export default function ChatWorkspace({
  canChat,
  agentId,
  projectId,
  initialPrompt,
}: {
  canChat: boolean
  agentId?: string
  projectId?: string
  initialPrompt?: string
}) {
  const [activeProjectId, setActiveProjectId] = useState<string | null>(projectId ?? null)
  const [prevPropProjectId, setPrevPropProjectId] = useState<string | undefined>(projectId)
  if (projectId !== prevPropProjectId) {
    setPrevPropProjectId(projectId)
    setActiveProjectId(projectId ?? null)
  }
  const activeProjectIdRef = useRef<string | null>(activeProjectId)
  useEffect(() => {
    activeProjectIdRef.current = activeProjectId
  }, [activeProjectId])
  const [models, setModels] = useState<Model[]>([])
  const [modelId, setModelId] = useState('')
  const [trainingConsent, setTrainingConsent] = useState(false)
  const [autoMode, setAutoMode] = useState(true)
  const routingProfile = 'BALANCED'
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null)
  const [alternatives, setAlternatives] = useState<Recommendation[]>([])
  const [recommending, setRecommending] = useState(false)
  const [conversationId, setConversationId] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [hasOlderMessages, setHasOlderMessages] = useState(false)
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false)
  const [prompt, setPrompt] = useState(initialPrompt ?? '')
  const [savedOpen, setSavedOpen] = useState(false)
  const [showScrollBottom, setShowScrollBottom] = useState(false)
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'
  const savedPresence = usePresenceState(savedOpen, 200)
  const scrollBottomPresence = usePresenceState(showScrollBottom && messages.length > 0, 180)
  const [attachments, setAttachments] = useState<ChatAttachment[]>([])
  const [readingFiles, setReadingFiles] = useState(false)
  const [fileProgress, setFileProgress] = useState('')
  const readingRef = useRef(false)
  const filesAbortRef = useRef<AbortController | null>(null)
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const abortRef = useRef<AbortController | null>(null)
  // Media search pagination state
  const [mediaOffset, setMediaOffset] = useState(0)
  const [mediaHasMore, setMediaHasMore] = useState(false)
  const [mediaNextOffset, setMediaNextOffset] = useState(0)
  const [mediaQuery, setMediaQuery] = useState('')
  const [mediaKind, setMediaKind] = useState<'image' | 'video'>('image')
  const [loadingMoreMedia, setLoadingMoreMedia] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const pendingScrollHeight = useRef<number | null>(null)
  const historyLoadGeneration = useRef(0)
  const chatGeneration = useRef(0)
  const sendGeneration = useRef(0)
  const imageEnabled = supportsChatImages(models.find((model) => model.id === modelId)?.provider.key ?? '')
  const videoModel = models.find((model) => supportsChatImages(model.provider.key))
  const selectedModel = models.find((model) => model.id === modelId)
  const [effortByModel, setEffortByModel] = useState<Record<string, { effort: EffortLevel; speed: SpeedPreference }>>({})
  const [searchMode, setSearchMode] = useState<'auto' | 'live' | 'off'>('live')
  const effortTargetKey = autoMode ? 'auto' : (modelId || 'auto')
  const modelCaps = getModelControlCapabilities(selectedModel?.provider.key, selectedModel?.providerModelId)

  useEffect(() => {
    if (!effortTargetKey) return
    try {
      const raw = localStorage.getItem(`omni_effort_${effortTargetKey}`)
      if (!raw) return
      const parsed = JSON.parse(raw) as { effort?: EffortLevel; speed?: SpeedPreference }
      if (parsed?.effort || parsed?.speed) {
        setEffortByModel((cur) => {
          if (cur[effortTargetKey]) return cur
          return {
            ...cur,
            [effortTargetKey]: {
              effort: parsed.effort ?? modelCaps.defaultEffort,
              speed: parsed.speed ?? modelCaps.defaultSpeed,
            },
          }
        })
      }
    } catch {}
  }, [effortTargetKey, modelCaps.defaultEffort, modelCaps.defaultSpeed])

  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (!active) return
      try {
        const editedUrl = sessionStorage.getItem('omni_editor_to_chat_image')
        if (editedUrl && editedUrl.startsWith('data:image/')) {
          sessionStorage.removeItem('omni_editor_to_chat_image')
          const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(editedUrl)
          if (match) {
            setAttachments((cur) => [
              ...cur,
              {
                kind: 'image',
                name: 'edited-studio-image.png',
                mimeType: match[1] as 'image/png' | 'image/jpeg' | 'image/webp',
                data: match[2],
              },
            ])
          }
        }
      } catch {}
    })
    return () => { active = false }
  }, [])
  const savedEffort = effortTargetKey ? effortByModel[effortTargetKey] : undefined
  const effortLevel = savedEffort?.effort ?? modelCaps.defaultEffort
  const speedPreference = savedEffort?.speed ?? modelCaps.defaultSpeed
  const selectedNeedsConsent = requiresTrainingConsent(selectedModel?.provider.key ?? '', selectedModel?.providerModelId ?? '')
  function automaticReplyBudget(text: string, files: ChatAttachment[]) {
    if (files.length || text.length > 2_000) return 8192
    if (text.length > 500 || /\b(detailed|comprehensive|step.by.step|essay|report)\b/i.test(text)) return 4096
    return text.length > 80 ? DEFAULT_REPLY_TOKENS : 1024
  }

  async function addFiles(files: File[]) {
    if (busy || recommending || readingRef.current) return
    readingRef.current = true
    const abort = new AbortController()
    filesAbortRef.current = abort
    setReadingFiles(true)
    const generation = chatGeneration.current
    try {
      const added = await readAttachmentFiles(files, (message) => {
        if (generation === chatGeneration.current) setFileProgress(message)
      }, abort.signal)
      if (generation === chatGeneration.current) {
        if ([...attachments, ...added].filter((item) => item.kind === 'video').length > 1) throw new Error('Attach one video per message.')
        if (added.some((item) => item.kind === 'video')) {
          if (!videoModel) throw new Error('Video attachments require an available Gemini model.')
          if (!imageEnabled) {
            setModelId(videoModel.id)
            setNotice('Gemini was selected for this video.')
          }
        }
        setAttachments((current) => [...current, ...added])
        setRecommendation(null)
      }
    } catch (error) {
      if (generation === chatGeneration.current && !(error instanceof DOMException && error.name === 'AbortError')) {
        setNotice(error instanceof Error ? error.message : 'Files could not be read.')
      }
    } finally {
      if (generation === chatGeneration.current) {
        setReadingFiles(false)
        readingRef.current = false
        filesAbortRef.current = null
      }
    }
  }

  function buildChatUrl(nextConversationId: string, nextProjectId: string | null) {
    const params = new URLSearchParams()
    if (nextConversationId) params.set('id', nextConversationId)
    if (agentId) params.set('agentId', agentId)
    if (nextProjectId) params.set('projectId', nextProjectId)
    const query = params.toString()
    return `/workspace/chat${query ? `?${query}` : ''}`
  }

  const isCurrentChat = useCallback((generation: number) => generation === chatGeneration.current, [])

  useEffect(() => {
    let active = true
    async function loadModels() {
      try {
        const response = await fetch('/api/models', { cache: 'no-store' })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Models could not be loaded.')
        if (!active) return
        const list = result.models ?? []
        setModels(list)
        setModelId((current) => {
          if (current && list.some((model: Model) => model.id === current)) return current
          const unflagged = list.find((model: Model) => {
            const caps = model.capabilities as Record<string, unknown> | null
            return !(caps && caps.flagged === true)
          })
          return (
            unflagged?.id ??
            list.find((model: Model) => model.provider.key === 'ollama' && model.providerModelId === 'qwen3.5:4b')?.id ??
            list[0]?.id ??
            ''
          )
        })
      } catch (error) {
        if (active) setNotice(error instanceof Error ? error.message : 'Models could not be loaded.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadModels()
    return () => { active = false }
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const id = params.get('id')
    if (!id || id === conversationId) return
    let active = true
    const generation = ++historyLoadGeneration.current
    async function loadConversation(targetId: string) {
      setLoading(true)
      try {
        const response = await fetch(`/api/conversations?id=${encodeURIComponent(targetId)}`, { cache: 'no-store' })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Conversation could not be loaded.')
        if (!active || generation !== historyLoadGeneration.current) return
        setConversationId(result.conversation.id)
        setMessages(result.conversation.messages ?? [])
        setHasOlderMessages(Boolean(result.conversation.hasMore))
        setNotice('')
      } catch (error) {
        if (active && generation === historyLoadGeneration.current) setNotice(error instanceof Error ? error.message : 'Conversation could not be loaded.')
      } finally {
        if (active && generation === historyLoadGeneration.current) setLoading(false)
      }
    }
    void loadConversation(id)
    return () => { active = false }
  }, [conversationId])

  useLayoutEffect(() => {
    const container = scrollRef.current
    if (!container) return
    if (pendingScrollHeight.current !== null) {
      const diff = container.scrollHeight - pendingScrollHeight.current
      container.scrollTop += diff
      pendingScrollHeight.current = null
      return
    }
    container.scrollTop = container.scrollHeight
  }, [messages])

  async function loadEarlierMessages() {
    if (!conversationId || loadingOlderMessages || !hasOlderMessages) return
    const oldestMessage = messages[0]
    if (!oldestMessage) return
    const container = scrollRef.current
    if (container) pendingScrollHeight.current = container.scrollHeight
    setLoadingOlderMessages(true)
    const generation = historyLoadGeneration.current
    try {
      const response = await fetch(`/api/conversations?id=${encodeURIComponent(conversationId)}&before=${encodeURIComponent(oldestMessage.storedId ?? oldestMessage.id)}`, { cache: 'no-store' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Earlier messages could not be loaded.')
      if (generation !== historyLoadGeneration.current) return
      setMessages((current) => [...(result.conversation.messages ?? []), ...current])
      setHasOlderMessages(Boolean(result.conversation.hasMore))
      setNotice('')
    } catch (error) {
      if (generation !== historyLoadGeneration.current) return
      pendingScrollHeight.current = null
      setNotice(error instanceof Error ? error.message : 'Earlier messages could not be loaded.')
    } finally {
      if (generation === historyLoadGeneration.current) setLoadingOlderMessages(false)
    }
  }

  async function requestRecommendation(silent = false) {
    const text = attachmentPrompt(prompt.trim(), attachments) || 'Describe the attachment.'
    if (!text || recommending) return
    setRecommending(true)
    setNotice('')
    setRecommendation(null)
    setAlternatives([])
    try {
      const response = await fetch('/api/models/recommend', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt: text, profile: routingProfile, preferredModelId: modelId || undefined, conversationId: conversationId || undefined, maxOutputTokens: automaticReplyBudget(text, attachments) }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'A model recommendation could not be created.')
      if (!models.some((model) => model.id === result.recommendation?.modelId)) throw new Error('The recommended model is no longer available. Reload models and try again.')
      if (!silent) {
        setRecommendation(result.recommendation)
        setAlternatives(result.alternatives ?? [])
      }
      return result.recommendation as Recommendation
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'A model recommendation could not be created.')
    } finally {
      setRecommending(false)
    }
  }

  async function send(event?: FormEvent<HTMLFormElement>, explicitModelId?: string) {
    event?.preventDefault()
    const text = prompt.trim() || (attachments.some((item) => item.kind === 'video') ? 'Describe the attached video.' : prompt)
    if (!canChat || (!text.trim() && !attachments.length) || busy || recommending || readingRef.current) return
    const sentAttachments = attachments
    if (attachmentPrompt(text, sentAttachments).length > MAX_COMPOSED_PROMPT_CHARS) { setNotice('Message and attached text exceed the combined context limit. Split the files across messages.'); return }
    let chosenModelId = explicitModelId ?? modelId
    if (autoMode && !explicitModelId && !sentAttachments.some((item) => item.kind !== 'text')) {
      const selected = await requestRecommendation(true)
      if (!selected) return
      chosenModelId = selected.modelId
    }
    setRecommendation(null)
    setAlternatives([])
    if (!chosenModelId) return
    const chosen = models.find((model) => model.id === chosenModelId)
    if (chosen && requiresTrainingConsent(chosen.provider.key, chosen.providerModelId) && !trainingConsent) { setNotice('Select this model manually and acknowledge Kilo free-route data collection/training before sending prompts, files or conversation history.'); return }
    if (sentAttachments.some((item) => item.kind !== 'text') && !supportsChatImages(models.find((model) => model.id === chosenModelId)?.provider.key ?? '')) {
      setNotice('Select Gemini for image or video chat.'); return
    }

    const requestId = newMessageId()
    const generation = ++chatGeneration.current
    const sendId = ++sendGeneration.current
    const userMessageId = `user-${requestId}`
    const assistantMessageId = `assistant-${requestId}`
    setPrompt('')
    setAttachments([])
    setMediaOffset(0)
    setMediaNextOffset(0)
    setMediaHasMore(false)
    setMediaQuery('')
    setMediaKind('image')
    setNotice('')
    setBusy(true)
    const chosenModel = models.find((model) => model.id === chosenModelId)
    const messageModel = chosenModel ? { id: chosenModel.id, displayName: chosenModel.displayName, provider: { name: chosenModel.provider.name } } : null
    setMessages((current) => [...current, { id: userMessageId, role: 'USER', content: text, model: messageModel, attachments: sentAttachments }])
    setMessages((current) => [...current, { id: assistantMessageId, role: 'ASSISTANT', content: '', model: chosenModel ? { id: chosenModel.id, displayName: chosenModel.displayName, provider: { name: chosenModel.provider.name } } : null }])
    if (typeof window !== 'undefined' && chosenModel) {
      window.dispatchEvent(
        new CustomEvent('omni:usage-optimistic', {
          detail: { modelId: chosenModel.id, providerKey: chosenModel.provider.key, requests: 1 },
        }),
      )
      window.dispatchEvent(
        new CustomEvent('omni:telemetry-track', {
          detail: {
            type: 'chat_activity',
            label: `Chat prompt -> ${chosenModel.displayName}`,
            metadata: {
              modelName: chosenModel.displayName,
              provider: chosenModel.provider.key,
              promptChars: text.length,
              searchMode,
            },
          },
        }),
      )
    }

    const abort = new AbortController()
    abortRef.current = abort
    let accepted = false

    const isImageGenIntent = /^(generate|create|draw)\s+(an?\s+)?(image|picture|photo)\b|^generate image:|^\/image\b/i.test(text) && !sentAttachments.length

    const mediaSearchPrompt = /\b(?:images?|photos?|pictures?|pics?|videos?|clips?)\b/i.test(text)
    const mediaSearchVerb = /\b(?:search|find|show|get|browse|look\s+up|pull\s+up)\b/i.test(text)
    const imageSearchIntent = mediaSearchPrompt && /\b(?:images?|photos?|pictures?|pics?)\b/i.test(text)
      && (mediaSearchVerb || /\b(?:images?|photos?|pictures?|pics?)\s+(?:of|for)\b/i.test(text))

    // Use Google Image Search in Chat for both explicit "google images" and general image/photo search requests.
    const googleImageSearchIntent = (/\b(?:google\s+images?|google\s+image\s+search)\b/i.test(text) || imageSearchIntent) && !sentAttachments.length
    const googleImageSearchQuery = googleImageSearchIntent
      ? text.replace(/^(?:please\s+)?(?:can you\s+)?(?:search|find|show|get|browse|look\s+up|pull\s+up)\s+(?:me\s+)?(?:google\s+)?(?:images?|photos?|pictures?|pics?|image\s+search)\s*(?:of|for)?\s*:?\s*/i, '')
          .replace(/^(?:please\s+)?(?:can you\s+)?(?:show|find|search|browse|get|pull\s+up)\s+(?:me\s+)?/i, '')
          .replace(/\b(?:publicly available|non-explicit|actual photos|original source links|directly inside this chat|image results)\b/gi, ' ')
          .replace(/\bbikni\b/gi, 'bikini')
          .replace(/\s+/g, ' ')
          .trim()
      : ''

    const videoSearchIntent = mediaSearchPrompt && /\b(?:videos?|clips?)\b/i.test(text)
      && (mediaSearchVerb || /\b(?:videos?|clips?)\s+(?:of|for)\b/i.test(text))
    const mediaSearchKind: 'image' | 'video' | null = !googleImageSearchIntent && videoSearchIntent ? 'video' : null
    const isMediaSearchIntent = Boolean(mediaSearchKind) && !sentAttachments.length

    if (isImageGenIntent) {
      accepted = true
      try {
        setNotice('Generating image…')
        const cleanPrompt = text.replace(/^(generate image:|\/image)\s*/i, '').trim()
        const modelsRes = await fetch('/api/models?type=image', { cache: 'no-store', signal: abort.signal })
        const modelsData = await modelsRes.json().catch(() => ({}))
        const imgModels = (modelsData.models ?? []).filter((m: { id: string; providerModelId?: string; capabilities?: Record<string, unknown> }) => m.capabilities?.imageGeneration === true)
        if (!imgModels.length) {
          throw new Error('No operational image generation model is currently configured. Enable NVIDIA SANA 1.6B or another image model in Admin → Providers & Models.')
        }
        const preferredImgModel =
          imgModels.find((m: { providerModelId?: string }) => m.providerModelId === 'sana') ??
          imgModels.find((m: { capabilities?: Record<string, unknown> }) => m.capabilities?.flagged !== true) ??
          imgModels[0]
        const genRes = await fetch('/api/image/generate', {
          method: 'POST',
          signal: abort.signal,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ prompt: cleanPrompt, modelId: preferredImgModel.id, size: '1024x1024', n: 1 }),
        })
        if (!genRes.ok) {
          const errBody = await genRes.json().catch(() => ({}))
          throw new Error(errBody.error || 'Image generation failed.')
        }
        const reader = genRes.body?.getReader()
        if (!reader) throw new Error('Image stream unavailable.')
        const decoder = new TextDecoder()
        let buf = ''
        let generatedUrl = ''
        let modelLabel = imgModels[0].displayName || 'Image Model'
        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          buf += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
          let b = buf.indexOf('\n\n')
          while (b >= 0) {
            const frame = buf.slice(0, b)
            buf = buf.slice(b + 2)
            const dataLine = frame.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n')
            if (dataLine) {
              const ev = JSON.parse(dataLine)
              if (ev.type === 'complete' && Array.isArray(ev.images) && ev.images[0]?.url) {
                generatedUrl = ev.images[0].url
                if (ev.modelName) modelLabel = ev.modelName
              } else if (ev.type === 'error') {
                throw new Error(ev.error || 'Image generation failed.')
              }
            }
            b = buf.indexOf('\n\n')
          }
        }
        if (!generatedUrl) throw new Error('Image generation completed without an image URL.')
        const replyMd = `Generated with **${modelLabel}**:\n\n![${cleanPrompt.slice(0, 80)}](${generatedUrl})\n\nYou can download this image above or open it in [Image Studio](/workspace/image).`
        if (isCurrentChat(generation)) {
          setMessages((current) => current.map((m) => (m.id === assistantMessageId ? { ...m, content: replyMd, isComplete: true } : m)))
          setNotice('')
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Image generation failed.'
        if (isCurrentChat(generation)) {
          setMessages((current) => current.map((m) => (m.id === assistantMessageId ? { ...m, content: `Could not generate image: ${msg}`, isComplete: true } : m)))
          setNotice('')
        }
      } finally {
        if (sendId === sendGeneration.current) {
          setBusy(false)
          if (abortRef.current) abortRef.current = null
        }
      }
      return
    }

    if (googleImageSearchIntent && googleImageSearchQuery) {
      accepted = true
      try {
        setNotice('Searching Google Images…')
        // Store the Google image search in the message metadata
        const searchQuery = googleImageSearchQuery
        if (isCurrentChat(generation)) {
          setMessages((current) => current.map((m) => (m.id === assistantMessageId ? { ...m, content: '', isComplete: true, googleImageSearch: { query: searchQuery } } : m)))
          setNotice('')
        }
        // Execute search - but we render the panel below in the message content
        // Don't navigate away - use the embedded panel
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Google Image Search failed.'
        if (isCurrentChat(generation)) {
          setMessages((current) => current.map((m) => (m.id === assistantMessageId ? { ...m, content: `${msg}`, isComplete: true } : m)))
          setNotice('')
        }
      } finally {
        if (sendId === sendGeneration.current) {
          setBusy(false)
          if (abortRef.current) abortRef.current = null
        }
      }
      return
    }

    if (isMediaSearchIntent && mediaSearchKind) {
      accepted = true
      try {
        setNotice('Searching source-attributed videos…')
        const { query, needsName } = getMediaSearchQuery(text)
        if (needsName) {
          if (isCurrentChat(generation)) {
            setMessages((current) => current.map((m) => (m.id === assistantMessageId ? { ...m, content: 'Replace [Person\'s Name] with the person\'s name, then search again.', isComplete: true } : m)))
            setNotice('')
          }
          return
        }
        // Increase default limit from 8 to 20 and capture pagination
        const res = await fetch(
          `/api/research/media?q=${encodeURIComponent(query)}&kind=${mediaSearchKind}&limit=20&offset=0`,
          { signal: abort.signal }
        )
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          const errorText = typeof data.error === 'string' ? data.error : 'Image search is unavailable right now.'
          if (isCurrentChat(generation)) {
            setMessages((current) => current.map((m) => (m.id === assistantMessageId ? { ...m, content: errorText, isComplete: true } : m)))
            setNotice('')
          }
          return
        }
        // Capture pagination state
        const items = Array.isArray(data.media) ? (data.media as Array<{ title: string; url: string; fullUrl?: string; source: string; sourceLabel?: string; posterUrl?: string; creator?: string; license?: string; licenseUrl?: string; attribution?: string }>) : []
        setMediaOffset(data.offset ?? 0)
        setMediaNextOffset(data.nextOffset ?? 0)
        setMediaHasMore(data.hasMore ?? false)
        setMediaQuery(query)
        setMediaKind(mediaSearchKind)
        // Build media display - ONLY images, no text/metadata
        const replyMd = items.length
          ? items.map((it) => {
              const safeTitle = it.title.replace(/[\[\]\\`*_{}\n\r]/g, ' ').trim().slice(0, 120) || `Photo`
              const preview = it.url.replace(/[<>\s]/g, encodeURIComponent)
              const original = it.fullUrl?.replace(/[<>"\s]/g, encodeURIComponent)
              return `![${safeTitle}](<${preview}>${original ? ` "${original}"` : ''})`
            }).join('\n\n')
          : 'No video previews found.'
        // No external links - images render inline only
        if (isCurrentChat(generation)) {
          setMessages((current) => current.map((m) => (m.id === assistantMessageId ? {
            ...m,
            content: replyMd,
            isComplete: true,
            loadMore: data.hasMore ? { query, offset: data.nextOffset ?? 0, hasMore: true, loading: false, kind: mediaSearchKind } : undefined
          } : m)))
          setNotice('')
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Video search failed.'
        if (isCurrentChat(generation)) {
          setMessages((current) => current.map((m) => (m.id === assistantMessageId ? { ...m, content: `Video search failed: ${msg}`, isComplete: true } : m)))
          setNotice('')
        }
      } finally {
        if (sendId === sendGeneration.current) {
          setBusy(false)
          if (abortRef.current) abortRef.current = null
        }
      }
      return
    }

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        signal: abort.signal,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ agentId, projectId: activeProjectId ?? undefined, requestId, modelId: chosenModelId, autoMode, conversationId: conversationId || undefined, message: text, attachments: sentAttachments, maxOutputTokens: Math.min(automaticReplyBudget(text, sentAttachments), chosen?.maxOutputTokens ?? Infinity, Math.max(1, Math.floor((chosen?.contextWindow ?? 32768) / 2))), effortLevel, speedPreference, searchMode, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, allowProviderDataUse: trainingConsent }),
      })
      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        if (isCurrentChat(generation) && typeof result.userMessageId === 'string') setMessages((current) => current.map((message) => message.id === userMessageId ? { ...message, storedId: result.userMessageId } : message))
        if (typeof result.conversationId === 'string') {
          accepted = true
          if (isCurrentChat(generation)) {
            setConversationId(result.conversationId)
            window.history.replaceState({}, '', buildChatUrl(result.conversationId, activeProjectId))
          }
        }
        if (result.paused && isCurrentChat(generation)) {
          setMessages((current) => current.filter((message) => message.id !== assistantMessageId))
        }
        throw new Error(result.paused ? 'Generation ended early. Your request was saved.' : result.error || 'The request failed.')
      }
      accepted = true
      if (!response.body) throw new Error('Streaming is unavailable for this request.')

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let assistantText = ''
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
        let boundary = buffer.indexOf('\n\n')
        while (boundary >= 0) {
          const frame = buffer.slice(0, boundary)
          buffer = buffer.slice(boundary + 2)
          const data = frame.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n')
          if (data) {
            const item = JSON.parse(data)
            if (item.type === 'start' && typeof item.conversationId === 'string') {
              if (!isCurrentChat(generation)) continue
              setConversationId(item.conversationId)
              if (typeof item.userMessageId === 'string') setMessages((current) => current.map((message) => message.id === userMessageId ? { ...message, storedId: item.userMessageId } : message))
              window.history.replaceState({}, '', buildChatUrl(item.conversationId, activeProjectId))
              if (Number.isInteger(item.contextMessagesDropped) && item.contextMessagesDropped > 0) {
                setNotice(`${item.contextMessagesDropped} older message${item.contextMessagesDropped === 1 ? ' was' : 's were'} omitted to fit this model's context window.`)
              }
            } else if (item.type === 'model_switched' && isCurrentChat(generation)) {
              if (typeof item.modelId === 'string' && item.modelId) {
                setModelId(item.modelId)
                const switchedName = typeof item.model === 'string' ? item.model : 'Alternate model'
                const switchedProvider = typeof item.provider === 'string' ? item.provider : ''
                setMessages((current) =>
                  current.map((message) =>
                    message.id === assistantMessageId
                      ? {
                          ...message,
                          model: {
                            id: item.modelId,
                            displayName: switchedName,
                            provider: { name: switchedProvider },
                          },
                        }
                      : message,
                  ),
                )
                setNotice(`Switched automatically to ${switchedName}`)
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(
                    new CustomEvent('omni:model-switched', {
                      detail: { modelId: item.modelId, reason: item.reason ?? 'auto_failover' },
                    }),
                  )
                }
              }
            } else if (item.type === 'status' && isCurrentChat(generation)) {
              if (item.phase === 'loading_model') setNotice('Loading model…')
              else if (item.phase === 'generating') setNotice('')
            } else if (item.type === 'delta') {
              assistantText += item.text
              if (isCurrentChat(generation)) {
                setNotice('')
                setMessages((current) => current.map((message) => message.id === assistantMessageId ? { ...message, content: assistantText } : message))
              }
            } else if (item.type === 'done') {
              if (isCurrentChat(generation)) {
                setMessages((current) => current.map((message) => message.id === assistantMessageId ? { ...message, storedId: item.assistantMessageId, isComplete: true } : message))
              }
            } else if (item.type === 'error' && isCurrentChat(generation)) {
              const storedId = typeof item.partialMessageId === 'string' ? item.partialMessageId : undefined
              setMessages((current) => storedId
                ? current.map((message) => message.id === assistantMessageId ? { ...message, storedId, isComplete: false } : message)
                : current.filter((message) => message.id !== assistantMessageId))
              setNotice(item.error === PAUSED_ERROR
                ? 'Generation ended early. Your request was saved.'
                : 'Generation ended before the reply completed.' + (storedId ? ' Your partial reply is saved.' : ''))
            }
          }
          boundary = buffer.indexOf('\n\n')
        }
      }
    } catch (error) {
      if (isCurrentChat(generation)) {
        const message = error instanceof Error ? error.message : 'The request failed.'
        if (message !== 'Aborted' && message !== 'The user aborted a request.') setNotice(message)
        if (!accepted) setMessages((current) => current.filter((message) => message.id !== userMessageId && message.id !== assistantMessageId))
      }
    } finally {
      if (sendId === sendGeneration.current) {
        setBusy(false)
        if (abortRef.current) abortRef.current = null
      }
    }
  }

  async function loadMoreMedia() {
    if (!mediaHasMore || loadingMoreMedia || !mediaQuery) return
    setLoadingMoreMedia(true)
    // Update the message's loadMore loading state
    setMessages((current) => current.map((m) =>
      m.loadMore && !m.loadMore.loading
        ? { ...m, loadMore: { ...m.loadMore, loading: true } }
        : m
    ))
    setNotice(mediaKind === 'video' ? 'Loading more videos…' : 'Loading more images…')
    const loadGeneration = chatGeneration.current
    try {
      const res = await fetch(
        `/api/research/media?q=${encodeURIComponent(mediaQuery)}&kind=${mediaKind}&limit=16&offset=${mediaNextOffset}`,
        { signal: abortRef.current?.signal }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Failed to load more')
      const items = Array.isArray(data.media)
        ? (data.media as Array<{ title: string; url: string; fullUrl?: string; source: string; sourceLabel?: string; creator?: string; license?: string; licenseUrl?: string; attribution?: string }>)
        : []
      if (isCurrentChat(loadGeneration)) {
        // Update the existing message with new images and updated loadMore state
        const newImages = items.map((it) => {
          const safeTitle = it.title.replace(/[\[\]\\`*_{}\n\r]/g, ' ').trim().slice(0, 120) || `Photo`
          const preview = it.url.replace(/[<>\s]/g, encodeURIComponent)
          const original = it.fullUrl?.replace(/[<>"\s]/g, encodeURIComponent)
          return `![${safeTitle}](<${preview}>${original ? ` "${original}"` : ''})`
        }).join('\n\n')
        setMessages((current) => current.map((m) => {
          if (!m.loadMore) return m
          return {
            ...m,
            content: newImages ? m.content + '\n\n' + newImages : m.content,
            loadMore: {
              query: m.loadMore.query,
              offset: data.nextOffset ?? 0,
              hasMore: data.hasMore ?? false,
              loading: false,
              kind: m.loadMore.kind ?? mediaKind,
            }
          }
        }))
      }
      setMediaOffset(data.offset ?? 0)
      setMediaNextOffset(data.nextOffset ?? 0)
      setMediaHasMore(data.hasMore ?? false)
      setNotice('')
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to load more images')
      // Reset loading state on error
      setMessages((current) => current.map((m) =>
        m.loadMore && m.loadMore.loading
          ? { ...m, loadMore: { ...m.loadMore, loading: false } }
          : m
      ))
    } finally {
      setLoadingMoreMedia(false)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.target instanceof HTMLTextAreaElement && event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void send()
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLFormElement>) {
    const files = Array.from(event.clipboardData.files)
    if (files.length) { event.preventDefault(); void addFiles(files); return }
    if (event.target instanceof HTMLTextAreaElement) {
      const pasted = event.clipboardData.getData('text/plain')
      const remaining = prompt.length - (event.target.selectionEnd - event.target.selectionStart)
      if (remaining + pasted.length > MAX_MESSAGE_CHARS) {
        event.preventDefault()
        setNotice('This paste exceeds the 1,000,000-character message limit. Your draft was preserved. Split it across messages; model context limits also apply.')
      }
    }
  }


  function startNew() {
    setTrainingConsent(false)
    filesAbortRef.current?.abort()
    chatGeneration.current += 1
    sendGeneration.current += 1
    abortRef.current?.abort()
    abortRef.current = null
    setBusy(false)
    historyLoadGeneration.current += 1
    setConversationId('')
    setMessages([])
    setHasOlderMessages(false)
    setLoadingOlderMessages(false)
    pendingScrollHeight.current = null
    setPrompt('')
    setAttachments([])
    setMediaOffset(0)
    setMediaNextOffset(0)
    setMediaHasMore(false)
    setMediaQuery('')
    setMediaKind('image')
    setNotice('')
    window.history.replaceState({}, '', buildChatUrl('', activeProjectIdRef.current))
  }

  return (
    <div className="chat-workspace flex h-[calc(100dvh-3.5rem)] min-h-0 flex-col bg-[var(--ds-bg)] text-[var(--ds-text)] md:h-dvh">
      <ChatHeader
        usageRefreshKey={`${messages.length}-${busy ? '1' : '0'}`}
        selectedModel={selectedModel ?? null}
        allModels={models}
        isAuto={autoMode}
        onNewChat={startNew}
        title={conversationId ? 'Conversation' : 'New chat'}
        savedOpen={savedOpen}
        onToggleSaved={() => setSavedOpen((v) => !v)}
        projectSwitcher={
          <div className="flex items-center gap-2">
            <ProjectSwitcher
              currentProjectId={activeProjectId}
              onSelectProject={(nextId) => {
                activeProjectIdRef.current = nextId
                setActiveProjectId(nextId)
                window.history.replaceState({}, '', buildChatUrl(conversationId, nextId))
              }}
              onNewChat={startNew}
            />
            <Link
              href="/workspace/projects"
              className="text-[11px] font-medium text-[var(--ds-text-3)] transition-colors hover:text-[var(--ds-text)]"
            >
              Manage
            </Link>
          </div>
        }
      />

      <div className="flex items-center justify-between border-b border-[var(--ds-line)] bg-[var(--ds-bg)] px-3 py-1.5 md:hidden">
        <ProjectSwitcher
          currentProjectId={activeProjectId}
          onSelectProject={(nextId) => {
            activeProjectIdRef.current = nextId
            setActiveProjectId(nextId)
            window.history.replaceState({}, '', buildChatUrl(conversationId, nextId))
          }}
          onNewChat={startNew}
        />
        <Link
          href="/workspace/projects"
          className="text-[11px] font-medium text-[var(--ds-text-2)] transition-colors hover:text-[var(--ds-text)]"
        >
          Manage
        </Link>
      </div>

      {savedPresence.rendered && (
        <div
          data-motion-id="MOTION-000221"
          className={
            isStatic
              ? ''
              : `overflow-hidden transition-[opacity,transform,max-height] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  savedPresence.phase === 'entered'
                    ? 'max-h-[420px] translate-y-0 opacity-100'
                    : 'max-h-0 -translate-y-1.5 opacity-0'
                }`
          }
        >
          <ConversationLibrary
            open={true}
            activeId={conversationId}
            busy={busy || recommending}
            onDelete={(id) => {
              if (id === conversationId) startNew()
            }}
          />
        </div>
      )}

      {autoMode && recommendation && (() => {
        const cleanRecModel = chatModelLabel(recommendation.model)
        const recTitle = cleanRecModel.toLowerCase().startsWith(recommendation.provider.toLowerCase())
          ? cleanRecModel
          : `${recommendation.provider} · ${cleanRecModel}`
        const cleanReason = recommendation.reason
          .replace(/;?\s*estimated provider cost 0(?:\.0+)? [A-Z]+/gi, '')
          .replace(/;?\s*provider pricing is unknown/gi, '')
          .replace(/\s*\(free\)|\s*·\s*free\b|:free\b/gi, '')
          .replace(/^;\s*/, '')
          .trim()
        const showPaidCost =
          recommendation.estimatedCost !== null &&
          Number.isFinite(Number(recommendation.estimatedCost)) &&
          Number(recommendation.estimatedCost) > 0
        const canSendDraft = Boolean(prompt.trim() || attachments.length)
        return (
        <section className="px-4 pt-3 sm:px-7">
          <div className="mx-auto max-w-3xl rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] px-4 py-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex rounded border border-[var(--ds-ai)]/30 bg-[var(--ds-ai-soft)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ds-ai)]">
                  Auto Route · {routingProfile.toLowerCase()}
                </span>
                <h2 className="text-sm font-semibold text-[var(--ds-text)]">
                  {recTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => { setRecommendation(null); setAlternatives([]) }}
                className="cursor-pointer rounded px-1.5 py-0.5 text-xs text-[var(--ds-text-3)] transition-colors hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)]"
                aria-label="Dismiss auto route preview"
              >
                ×
              </button>
            </div>
            {cleanReason && (
              <p className="mt-1.5 text-xs leading-5 text-[var(--ds-text-2)]">{cleanReason}</p>
            )}
            <p className="mt-1 font-mono text-[11px] tabular-nums text-[var(--ds-text-3)]">
              {showPaidCost ? `Est. cost: ${recommendation.estimatedCost} ${recommendation.currency} · ` : ''}
              {recommendation.averageLatencyMs !== null ? `Latency: ${Math.round(recommendation.averageLatencyMs)} ms` : 'Adaptive routing active'}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {canSendDraft && (
                <button
                  type="button"
                  disabled={busy || recommending}
                  onClick={() => void send(undefined, recommendation.modelId)}
                  className="inline-flex h-8 cursor-pointer items-center rounded-md bg-[var(--ds-accent)] px-3 text-xs font-medium text-white transition-colors hover:bg-[var(--ds-accent-hover)] disabled:opacity-50"
                >
                  Use this model and send
                </button>
              )}
              {alternatives.map((item) => (
                <button
                  key={item.modelId}
                  type="button"
                  onClick={() => { setRecommendation(item); setNotice('') }}
                  className="ds-btn-secondary h-8 cursor-pointer px-3 text-xs"
                >
                  Choose {chatModelLabel(item.model)}
                </button>
              ))}
            </div>
          </div>
        </section>
        )
      })()}

      <div className="relative flex min-h-0 flex-1 flex-col">
      <main
        ref={scrollRef}
        onScroll={() => {
          const el = scrollRef.current
          if (!el) return
          setShowScrollBottom(el.scrollHeight - el.scrollTop - el.clientHeight > 140)
        }}
        className="flex-1 overflow-y-auto px-4 py-6 sm:px-7"
      >
        <div className="mx-auto flex max-w-3xl flex-col gap-6">
          {loading && (
            <div className="flex items-center justify-center py-12">
              <p className="inline-flex items-center gap-2 text-sm text-[var(--ds-text-2)]">
                <span className="omni-pulse-dot h-2 w-2 rounded-full bg-[var(--ds-ai)]" />
                Loading workspace…
              </p>
            </div>
          )}
          {hasOlderMessages && (
            <button type="button" className="ds-btn-secondary h-8 self-center px-3.5 text-xs" onClick={loadEarlierMessages} disabled={loadingOlderMessages}>
              {loadingOlderMessages ? 'Loading earlier messages…' : 'Load earlier messages'}
            </button>
          )}
          {!loading && canChat && models.length === 0 && (
            <section className="rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] p-5">
              <h2 className="text-base font-semibold text-[var(--ds-text)]">No operational models are available</h2>
              <p className="mt-1.5 text-sm leading-6 text-[var(--ds-text-2)]">A model appears here only after an administrator runs a real provider generation test and enables it for your plan.</p>
              <Link href="/admin" className="ds-btn-secondary mt-4 inline-flex h-8 items-center px-3 text-xs font-medium">Open provider setup</Link>
            </section>
          )}
          {!loading && !canChat && <Link href="/billing" className="ds-btn-primary inline-flex h-9 items-center self-start px-4 text-xs font-medium">View plans</Link>}
          {!loading && messages.length === 0 && models.length > 0 && (
            <div className="relative overflow-hidden rounded-2xl py-10 sm:py-16">
              <div
                data-motion-id="MOTION-000218"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl opacity-30 dark:opacity-25"
              >
                <Suspense fallback={null}>
                  <InteractiveParticleCloud
                    particleCount={72}
                    intensity={0.55}
                    className="h-full w-full border-0 bg-transparent"
                  />
                </Suspense>
              </div>
              <div className="relative z-10 mx-auto max-w-lg text-center">
                <div className="mx-auto inline-flex">
                  <OmniLogoMark size="md" />
                </div>
                <h2 className="mt-4 text-xl font-semibold tracking-[-0.02em] text-[var(--ds-text)] sm:text-2xl">
                  What would you like to work on?
                </h2>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ds-text-2)]">
                  Switch models or enable Auto Route below. Conversations stay private and organized.
                </p>
              </div>

              <div
                data-motion-id="MOTION-000219"
                className="relative z-10 mt-7 grid gap-2 sm:grid-cols-2"
              >
                {[
                  { title: 'Architect a feature', hint: 'Design an API schema and database migration plan for…' },
                  { title: 'Debug & refactor code', hint: 'Review this TypeScript function for edge cases and performance:' },
                  { title: 'Synthesize research', hint: 'Compare the trade-offs, latency, and cost of…' },
                  { title: 'Draft clear copy', hint: 'Write concise release notes and user-facing docs for…' },
                ].map((item, idx) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => setPrompt(item.hint)}
                    style={!isStatic ? { animationDelay: `${idx * 45}ms` } : undefined}
                    className={`group cursor-pointer rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)]/95 px-3.5 py-3 text-left hover:border-[var(--ds-line-strong)] hover:bg-[var(--ds-hover)] ${
                      !isStatic
                        ? 'omni-card-stagger transition-[transform,border-color,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.99]'
                        : 'transition-colors duration-150'
                    }`}
                  >
                    <p className="text-[13px] font-medium text-[var(--ds-text)]">
                      {item.title}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-xs text-[var(--ds-text-3)]">
                      {item.hint}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((message) => {
            const modelName = message.model ? chatModelLabel(message.model.displayName) : undefined
            return message.role === 'USER' ? (
              <UserMessage key={message.id} content={message.content} attachments={message.attachments} />
            ) : (
              <div key={message.id} className="flex flex-col gap-2">
                <AssistantMessage
                  content={message.content || (busy ? 'Thinking…' : '')}
                  modelName={modelName}
                  isComplete={message.isComplete ?? false}
                  googleImageSearch={message.googleImageSearch}
                  loadMore={message.loadMore}
                  onLoadMore={loadMoreMedia}
                />
              </div>
            )
          })}
          {notice && (
            <p role="status" className="rounded-lg border border-[var(--ds-warning)]/30 bg-[var(--ds-warning-soft)] p-3 text-xs leading-5 text-[var(--ds-warning)]">
              {notice}
            </p>
          )}
        </div>
      </main>

      {scrollBottomPresence.rendered && (
        <button
          type="button"
          data-motion-id="MOTION-000220"
          onClick={() => {
            scrollRef.current?.scrollTo({
              top: scrollRef.current.scrollHeight,
              behavior: isStatic ? 'auto' : 'smooth',
            })
            setShowScrollBottom(false)
          }}
          aria-label="Scroll to bottom"
          className={`absolute bottom-3 left-1/2 z-20 inline-flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--ds-line-strong)] bg-[var(--ds-panel)]/95 px-3 py-1.5 text-xs font-medium text-[var(--ds-text)] shadow-md backdrop-blur-sm hover:bg-[var(--ds-hover)] ${
            isStatic
              ? ''
              : `transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  scrollBottomPresence.phase === 'entered'
                    ? 'translate-y-0 scale-100 opacity-100'
                    : 'translate-y-2 scale-95 opacity-0'
                }`
          }`}
        >
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Latest</span>
        </button>
      )}
      </div>

      <footer className="relative z-20 bg-[var(--ds-bg)] px-3 pb-4 pt-2 sm:px-7">
        <ChatComposer
          modelControls={canChat ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busy || recommending}
                onClick={() => setSearchMode((m) => (m === 'auto' ? 'live' : m === 'live' ? 'off' : 'auto'))}
                title="Cycle web search mode: Auto (when needed), Live (always search), or Off"
                className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-medium transition-colors duration-150 disabled:opacity-50 ${
                  searchMode === 'live'
                    ? 'border-[var(--ds-success)]/35 bg-[var(--ds-success-soft)] text-[var(--ds-success)]'
                    : searchMode === 'off'
                      ? 'border-[var(--ds-line)] bg-[var(--ds-panel-2)] text-[var(--ds-text-3)]'
                      : 'border-[var(--ds-line)] bg-[var(--ds-panel-2)] text-[var(--ds-text-2)] hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-text)]'
                }`}
              >
                {searchMode === 'live' && <span className="h-1.5 w-1.5 rounded-full bg-[var(--ds-success)]" aria-hidden="true" />}
                <span>Web: {searchMode === 'auto' ? 'Auto' : searchMode === 'live' ? 'Live' : 'Off'}</span>
              </button>
              <ModelEffortSelector
                modelName={autoMode ? 'Auto route' : selectedModel?.displayName}
                capabilities={modelCaps}
                effort={effortLevel}
                speed={speedPreference}
                onEffortChange={(next) => {
                  setEffortByModel((cur) => ({ ...cur, [effortTargetKey]: { effort: next, speed: speedPreference } }))
                  try { localStorage.setItem(`omni_effort_${effortTargetKey}`, JSON.stringify({ effort: next, speed: speedPreference })) } catch {}
                }}
                onSpeedChange={(next) => {
                  setEffortByModel((cur) => ({ ...cur, [effortTargetKey]: { effort: effortLevel, speed: next } }))
                  try { localStorage.setItem(`omni_effort_${effortTargetKey}`, JSON.stringify({ effort: effortLevel, speed: next })) } catch {}
                }}
                onReset={() => {
                  setEffortByModel((cur) => {
                    const next = { ...cur }
                    delete next[effortTargetKey]
                    return next
                  })
                  try { localStorage.removeItem(`omni_effort_${effortTargetKey}`) } catch {}
                }}
                disabled={busy || recommending}
              />
              <ModelSelector
                models={models}
                modelId={modelId}
                setModelId={(nextId) => {
                  setModelId(nextId)
                  const picked = models.find((m) => m.id === nextId)
                  if (typeof window !== 'undefined' && picked) {
                    window.dispatchEvent(
                      new CustomEvent('omni:telemetry-track', {
                        detail: {
                          type: 'model_switch',
                          label: `Switched chat model to ${picked.displayName}`,
                          metadata: { modelName: picked.displayName, provider: picked.provider.key },
                        },
                      }),
                    )
                  }
                }}
                autoMode={autoMode}
                setAutoMode={(val) => { setAutoMode(val); setRecommendation(null); setNotice('') }}
                selectedNeedsConsent={selectedNeedsConsent}
                trainingConsent={trainingConsent}
                setTrainingConsent={setTrainingConsent}
                busy={busy}
                recommending={recommending}
                hasMedia={attachments.some((item) => item.kind !== 'text')}
              />
            </div>
          ) : null}
          readingFiles={readingFiles}
          prompt={prompt}
          setPrompt={(p) => { setPrompt(p); setRecommendation(null) }}
          onTranscript={(text) => {
            setPrompt((current) => `${current}${current ? ' ' : ''}${text}`.slice(0, MAX_MESSAGE_CHARS))
            setRecommendation(null)
          }}
          attachments={attachments}
          setAttachments={setAttachments}
          busy={busy}
          recommending={recommending}
          onSend={send}
          modelId={modelId}
          selectedNeedsConsent={selectedNeedsConsent}
          trainingConsent={trainingConsent}
          imageEnabled={imageEnabled}
          videoEnabled={Boolean(videoModel)}
          onFiles={addFiles}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setDragging(true) } }}
          onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false) }}
          onDrop={(event) => { event.preventDefault(); setDragging(false); void addFiles(Array.from(event.dataTransfer.files)) }}
          dragging={dragging}
        />
      </footer>
    </div>
  )
}
