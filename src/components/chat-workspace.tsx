'use client'

import Link from 'next/link'
import ConversationLibrary from '@/components/conversation-library'
import { ChatHeader } from '@/components/chat-header'
import { ModelSelector, chatModelLabel } from '@/components/model-selector'
import { UserMessage } from '@/components/user-message'
import { AssistantMessage } from '@/components/assistant-message'
import { ChatComposer } from '@/components/chat-composer'
import { DEFAULT_REPLY_TOKENS, PAUSED_ERROR } from '@/lib/chat-settings'
import { requiresTrainingConsent } from '@/lib/flagship-models'
import { AttachmentCards, readAttachmentFiles, type DisplayAttachment } from '@/components/chat-attachments'
import { attachmentPrompt, MAX_ATTACHMENTS, MAX_IMAGES, MAX_FILE_TEXT, MAX_MESSAGE_CHARS, MAX_COMPOSED_PROMPT_CHARS, supportsChatImages, type ChatAttachment } from '@/lib/chat-attachments'
import { ClipboardEvent, FormEvent, KeyboardEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

type Model = {
  id: string
  displayName: string
  providerModelId: string
  contextWindow: number | null
  maxOutputTokens: number | null
  capabilities: unknown
  provider: { key: string; name: string; costCurrency: string }
}

type Message = { id: string; storedId?: string; continuationOfId?: string | null; role: 'USER' | 'ASSISTANT'; content: string; attachments?: DisplayAttachment[]; isComplete?: boolean; model?: { id?: string; displayName: string; provider: { name: string } } | null }
type Recommendation = { modelId: string; model: string; provider: string; currency: string; estimatedCost: string | null; averageLatencyMs: number | null; reason: string }

function newMessageId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export default function ChatWorkspace({ canChat, agentId }: { canChat: boolean; agentId?: string }) {
  const [models, setModels] = useState<Model[]>([])
  const [modelId, setModelId] = useState('')
  const [trainingConsent, setTrainingConsent] = useState(false)
  const [autoMode, setAutoMode] = useState(false)
  const routingProfile = 'BALANCED'
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null)
  const [alternatives, setAlternatives] = useState<Recommendation[]>([])
  const [recommending, setRecommending] = useState(false)
  const [conversationId, setConversationId] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [hasOlderMessages, setHasOlderMessages] = useState(false)
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false)
  const [prompt, setPrompt] = useState('')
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
  const scrollRef = useRef<HTMLDivElement>(null)
  const pendingScrollHeight = useRef<number | null>(null)
  const historyLoadGeneration = useRef(0)
  const chatGeneration = useRef(0)
  const sendGeneration = useRef(0)
  const imageEnabled = supportsChatImages(models.find((model) => model.id === modelId)?.provider.key ?? '')
  const videoModel = models.find((model) => supportsChatImages(model.provider.key))
  const selectedModel = models.find((model) => model.id === modelId)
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
        setModelId((current) => current && list.some((model: Model) => model.id === current) ? current : list.find((model: Model) => model.provider.key === 'ollama' && model.providerModelId === 'gemma4:12b')?.id ?? list[0]?.id ?? '')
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

  async function requestRecommendation() {
    const text = attachmentPrompt(prompt.trim(), attachments) || 'Describe the attachment.'
    if (!text || recommending) return
    setRecommending(true)
    setNotice('')
    setRecommendation(null)
    try {
      const response = await fetch('/api/models/recommend', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt: text, profile: routingProfile, preferredModelId: modelId || undefined, conversationId: conversationId || undefined, maxOutputTokens: automaticReplyBudget(text, attachments) }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'A model recommendation could not be created.')
      if (!models.some((model) => model.id === result.recommendation?.modelId)) throw new Error('The recommended model is no longer available. Reload models and try again.')
      setRecommendation(result.recommendation)
      setAlternatives(result.alternatives ?? [])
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
      const selected = await requestRecommendation()
      if (!selected) return
      chosenModelId = selected.modelId
    }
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
    setNotice('')
    setBusy(true)
    const chosenModel = models.find((model) => model.id === chosenModelId)
    const messageModel = chosenModel ? { id: chosenModel.id, displayName: chosenModel.displayName, provider: { name: chosenModel.provider.name } } : null
    setMessages((current) => [...current, { id: userMessageId, role: 'USER', content: text, model: messageModel, attachments: sentAttachments }])
    setMessages((current) => [...current, { id: assistantMessageId, role: 'ASSISTANT', content: '', model: chosenModel ? { id: chosenModel.id, displayName: chosenModel.displayName, provider: { name: chosenModel.provider.name } } : null }])

    const abort = new AbortController()
    abortRef.current = abort
    let accepted = false
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        signal: abort.signal,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ agentId, requestId, modelId: chosenModelId, conversationId: conversationId || undefined, message: text, attachments: sentAttachments, maxOutputTokens: Math.min(automaticReplyBudget(text, sentAttachments), chosen?.maxOutputTokens ?? Infinity, Math.max(1, Math.floor((chosen?.contextWindow ?? 32768) / 2))), allowProviderDataUse: trainingConsent }),
      })
      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        if (isCurrentChat(generation) && typeof result.userMessageId === 'string') setMessages((current) => current.map((message) => message.id === userMessageId ? { ...message, storedId: result.userMessageId } : message))
        if (typeof result.conversationId === 'string') {
          accepted = true
          if (isCurrentChat(generation)) {
            setConversationId(result.conversationId)
            window.history.replaceState({}, '', `/workspace/chat?id=${encodeURIComponent(result.conversationId)}`)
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
              window.history.replaceState({}, '', `/workspace/chat?id=${encodeURIComponent(item.conversationId)}`)
              if (Number.isInteger(item.contextMessagesDropped) && item.contextMessagesDropped > 0) {
                setNotice(`${item.contextMessagesDropped} older message${item.contextMessagesDropped === 1 ? ' was' : 's were'} omitted to fit this model's context window.`)
              }
            } else if (item.type === 'delta') {
              assistantText += item.text
              if (isCurrentChat(generation)) setMessages((current) => current.map((message) => message.id === assistantMessageId ? { ...message, content: assistantText } : message))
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
    setNotice('')
    window.history.replaceState({}, '', '/workspace/chat')
  }

  return (
    <div className="chat-workspace flex min-h-screen flex-col bg-background text-foreground">
      <ChatHeader onNewChat={startNew} title={conversationId ? 'Conversation' : 'New chat'} />

      <ConversationLibrary activeId={conversationId} busy={busy || recommending} onDelete={(id) => { if (id === conversationId) startNew() }} />

      {autoMode && recommendation && (
        <section className="border-b border-border bg-indigo-50/70 px-4 py-4 dark:bg-indigo-950/20 sm:px-7">
          <div className="mx-auto max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">Recommendation · {routingProfile.toLowerCase()}</p>
            <h2 className="mt-1 font-semibold">{recommendation.provider} · {recommendation.model}</h2>
            <p className="mt-1 text-sm leading-6 text-text-secondary">{recommendation.reason}</p>
            <p className="mt-1 text-xs text-text-secondary">Estimated cost: {recommendation.estimatedCost === null ? 'unknown' : `${recommendation.estimatedCost} ${recommendation.currency}`}; latency: {recommendation.averageLatencyMs === null ? 'not available' : `${Math.round(recommendation.averageLatencyMs)} ms`}.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" disabled={busy || recommending} onClick={() => void send(undefined, recommendation.modelId)} className="btn-primary">Use this model and send</button>
              {alternatives.map((item) => <button key={item.modelId} type="button" onClick={() => { setRecommendation(item); setNotice('') }} className="btn-outline">Choose {item.model}</button>)}
            </div>
          </div>
        </section>
      )}

      <main ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-6 sm:px-7">
        <div className="mx-auto flex max-w-3xl flex-col gap-5">
          {loading && <p className="text-sm text-text-secondary">Loading your workspace…</p>}
          {hasOlderMessages && <button type="button" className="btn-outline self-center" onClick={loadEarlierMessages} disabled={loadingOlderMessages}>{loadingOlderMessages ? 'Loading earlier messages…' : 'Load earlier messages'}</button>}
          {!loading && canChat && models.length === 0 && (
            <section className="rounded-2xl border border-border bg-sidebar p-6">
              <h2 className="text-lg font-semibold">No operational models are available</h2>
              <p className="mt-2 text-sm leading-6 text-text-secondary">A model appears here only after an administrator runs a real provider generation test and enables it for your plan.</p>
              <Link href="/admin" className="btn-outline mt-5">Open provider setup</Link>
            </section>
          )}
          {!loading && !canChat && <Link href="/billing" className="btn-primary self-start">View plans</Link>}
          {messages.length === 0 && models.length > 0 && (
            <div className="py-16 text-center">
              <p className="text-2xl font-semibold tracking-[-0.03em]">What would you like to work on?</p>
              <p className="mt-2 text-sm text-text-secondary">Your prompts and model responses are stored in your account.</p>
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
                />
              </div>
            )
          })}
          {notice && <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">{notice}</p>}
        </div>
      </main>

      <footer className="bg-background px-3 pb-4 pt-2 sm:px-7">
        <ChatComposer
          modelControls={canChat ? (
            <ModelSelector
              models={models}
              modelId={modelId}
              setModelId={setModelId}
              autoMode={autoMode}
              setAutoMode={(val) => { setAutoMode(val); setRecommendation(null); setNotice('') }}
              selectedNeedsConsent={selectedNeedsConsent}
              trainingConsent={trainingConsent}
              setTrainingConsent={setTrainingConsent}
              busy={busy}
              recommending={recommending}
              hasMedia={attachments.some((item) => item.kind !== 'text')}
            />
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
