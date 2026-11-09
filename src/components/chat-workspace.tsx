'use client'

import Link from 'next/link'
import ConversationLibrary from '@/components/conversation-library'
import { ChatHeader } from '@/components/chat-header'
import { ModelSelector } from '@/components/model-selector'
import { UserMessage } from '@/components/user-message'
import { AssistantMessage } from '@/components/assistant-message'
import { ChatComposer } from '@/components/chat-composer'
import { DEFAULT_REPLY_TOKENS, MAX_REPLY_TOKENS, CONTINUATION_PROMPT, RESUME_PROMPT } from '@/lib/chat-settings'
import { requiresTrainingConsent } from '@/lib/flagship-models'
import { AttachmentButtons, AttachmentCards, readAttachmentFiles, type DisplayAttachment } from '@/components/chat-attachments'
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
type RoutingProfile = 'BALANCED' | 'INTELLIGENCE' | 'BUDGET' | 'FASTEST' | 'CODING'
type Recommendation = { modelId: string; model: string; provider: string; currency: string; estimatedCost: string | null; averageLatencyMs: number | null; reason: string }

function newMessageId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export default function ChatWorkspace({ canChat }: { canChat: boolean }) {
  const [models, setModels] = useState<Model[]>([])
  const [modelId, setModelId] = useState('')
  const [trainingConsent, setTrainingConsent] = useState(false)
  const [replyTokens, setReplyTokens] = useState(DEFAULT_REPLY_TOKENS)
  const [autoMode, setAutoMode] = useState(false)
  const [routingProfile, setRoutingProfile] = useState<RoutingProfile>('BALANCED')
  const [budgetAmount, setBudgetAmount] = useState('')
  const [budgetCurrency, setBudgetCurrency] = useState('USD')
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
  const [pausePending, setPausePending] = useState(false)
  const activeRequestRef = useRef<string | null>(null)
  const [notice, setNotice] = useState('')
  const [usage, setUsage] = useState('')
  const [loading, setLoading] = useState(true)
  const abortRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const pendingScrollHeight = useRef<number | null>(null)
  const historyLoadGeneration = useRef(0)
  const chatGeneration = useRef(0)
  const sendGeneration = useRef(0)
  const imageEnabled = supportsChatImages(models.find((model) => model.id === modelId)?.provider.key ?? '')
  const lastMessage = messages[messages.length - 1]
  const selectedModel = models.find((model) => model.id === modelId)
  const selectedNeedsConsent = requiresTrainingConsent(selectedModel?.provider.key ?? '', selectedModel?.providerModelId ?? '')
  const modelReplyLimit = Math.min(MAX_REPLY_TOKENS, selectedModel?.maxOutputTokens ?? MAX_REPLY_TOKENS)
  const continuationCandidate = lastMessage?.role === 'ASSISTANT' && lastMessage.isComplete === false ? lastMessage
    : lastMessage?.role === 'USER' ? (lastMessage.continuationOfId ? messages.find((item) => (item.storedId ?? item.id) === lastMessage.continuationOfId && item.role === 'ASSISTANT' && item.isComplete === false) : undefined) ?? (lastMessage.model?.id ? lastMessage : undefined) : undefined
  const resumeReady = Boolean(continuationCandidate && (continuationCandidate.storedId || !/^(?:assistant|user)-/.test(continuationCandidate.id)) && models.some((model) => model.id === continuationCandidate.model?.id))

  async function pauseGeneration() {
    const requestId = activeRequestRef.current
    if (!requestId || pausePending) return
    setPausePending(true)
    try {
      for (let attempt = 0; attempt < 5; attempt++) {
        const response = await fetch('/api/chat/pause', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requestId }) })
        if (activeRequestRef.current !== requestId) return
        const result = await response.json().catch(() => ({}))
        if (response.ok) { setNotice('Pause requested. Saving progress before Resume becomes available…'); return }
        if (response.status === 409 && attempt < 4) { await new Promise((resolve) => setTimeout(resolve, 200)); continue }
        throw new Error(result.error || 'Pause could not be requested. Try again.')
      }
    } catch (error) {
      if (activeRequestRef.current === requestId) { setPausePending(false); setNotice(error instanceof Error ? error.message : 'Pause failed.') }
    }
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
        setModelId((current) => current && list.some((model: Model) => model.id === current) ? current : list.find((model: Model) => model.provider.key === 'qwen' || model.provider.key === 'deepseek')?.id ?? list[0]?.id ?? '')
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
    const text = attachmentPrompt(prompt.trim(), attachments) || 'Describe the attached image.'
    if (!text || recommending) return
    if (budgetAmount && !/^(?:0|[1-9]\d{0,7})(?:\.\d{1,6})?$/.test(budgetAmount)) {
      setNotice('Enter a budget with up to six decimal places, or clear the budget field.')
      return
    }
    setRecommending(true)
    setNotice('')
    setRecommendation(null)
    try {
      const response = await fetch('/api/models/recommend', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt: text, profile: routingProfile, preferredModelId: modelId || undefined, conversationId: conversationId || undefined, maxOutputTokens: replyTokens, ...(budgetAmount ? { budget: { amount: budgetAmount, currency: budgetCurrency } } : {}) }),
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

  async function send(event?: FormEvent<HTMLFormElement>, explicitModelId?: string, continuation?: Message) {
    event?.preventDefault()
    const text = continuation ? continuation.role === 'USER' ? RESUME_PROMPT : CONTINUATION_PROMPT : prompt
    if (!canChat || (!text.trim() && !attachments.length) || busy || recommending || readingRef.current) return
    const sentAttachments = continuation ? [] : attachments
    if (attachmentPrompt(text, sentAttachments).length > MAX_COMPOSED_PROMPT_CHARS) { setNotice('Message and attached text exceed the combined context limit. Split the files across messages.'); return }
    let chosenModelId = explicitModelId ?? modelId
    if (autoMode && !explicitModelId) {
      const selected = await requestRecommendation()
      if (!selected) return
      chosenModelId = selected.modelId
    }
    if (!chosenModelId) return
    const chosen = models.find((model) => model.id === chosenModelId)
    if (chosen && requiresTrainingConsent(chosen.provider.key, chosen.providerModelId) && !trainingConsent) { setNotice('Select this model manually and acknowledge Kilo free-route data collection/training before sending prompts, files or conversation history.'); return }
    if (sentAttachments.some((item) => item.kind === 'image') && !supportsChatImages(models.find((model) => model.id === chosenModelId)?.provider.key ?? '')) {
      setNotice('Select Gemini for image chat and turn off Auto mode.'); return
    }

    const requestId = newMessageId()
    activeRequestRef.current = requestId
    setPausePending(false)
    const generation = ++chatGeneration.current
    const sendId = ++sendGeneration.current
    const userMessageId = `user-${requestId}`
    const assistantMessageId = `assistant-${requestId}`
    if (!continuation) { setPrompt(''); setAttachments([]) }
    setNotice('')
    setUsage('')
    setBusy(true)
    const chosenModel = models.find((model) => model.id === chosenModelId)
    const messageModel = chosenModel ? { id: chosenModel.id, displayName: chosenModel.displayName, provider: { name: chosenModel.provider.name } } : null
    setMessages((current) => [...current, { id: userMessageId, role: 'USER', content: text, model: messageModel, attachments: sentAttachments, continuationOfId: continuation ? continuation.storedId ?? continuation.id : undefined }])
    setMessages((current) => [...current, { id: assistantMessageId, role: 'ASSISTANT', content: '', model: chosenModel ? { id: chosenModel.id, displayName: chosenModel.displayName, provider: { name: chosenModel.provider.name } } : null }])

    const abort = new AbortController()
    abortRef.current = abort
    let accepted = false
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        signal: abort.signal,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ requestId, modelId: chosenModelId, conversationId: conversationId || undefined, message: text, attachments: sentAttachments, maxOutputTokens: replyTokens, allowProviderDataUse: trainingConsent, ...(continuation ? { continuationMessageId: continuation.storedId ?? continuation.id } : {}) }),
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
        throw new Error(result.error || 'The request failed.')
      }
      accepted = true
      if (!response.body) throw new Error('Streaming is unavailable for this request.')

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let assistantText = ''
      let succeeded = false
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
              succeeded = true
              if (isCurrentChat(generation)) {
                setMessages((current) => current.map((message) => message.id === assistantMessageId ? { ...message, storedId: item.assistantMessageId, isComplete: true } : message))
                if (typeof item.usage === 'string') setUsage(item.usage)
              }
            }
          }
          boundary = buffer.indexOf('\n\n')
        }
      }
      if (!succeeded && assistantText && isCurrentChat(generation)) {
        setMessages((current) => current.map((message) => message.id === assistantMessageId ? { ...message, isComplete: true } : message))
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
        setPausePending(false)
        if (activeRequestRef.current === requestId) activeRequestRef.current = null
        if (abortRef.current) abortRef.current = null
      }
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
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


  function handleResume() {
    if (continuationCandidate) {
      void send(undefined, continuationCandidate.model?.id, continuationCandidate)
    }
  }

  function startNew() {
    setTrainingConsent(false)
    activeRequestRef.current = null
    setPausePending(false)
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
    setUsage('')
    window.history.replaceState({}, '', '/workspace/chat')
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <ChatHeader onNewChat={startNew} title={conversationId ? 'Conversation' : 'New chat'} />

      <ConversationLibrary />

      {canChat && (
        <ModelSelector
          models={models}
          modelId={modelId}
          setModelId={setModelId}
          autoMode={autoMode}
          setAutoMode={(val) => { setAutoMode(val); setRecommendation(null); setNotice('') }}
          routingProfile={routingProfile}
          setRoutingProfile={(prof) => { setRoutingProfile(prof); setRecommendation(null) }}
          replyTokens={replyTokens}
          setReplyTokens={(tok) => { setReplyTokens(tok); setRecommendation(null) }}
          modelReplyLimit={modelReplyLimit}
          selectedNeedsConsent={selectedNeedsConsent}
          trainingConsent={trainingConsent}
          setTrainingConsent={setTrainingConsent}
          budgetAmount={budgetAmount}
          setBudgetAmount={(amt) => { setBudgetAmount(amt); setRecommendation(null) }}
          budgetCurrency={budgetCurrency}
          setBudgetCurrency={(cur) => { setBudgetCurrency(cur); setRecommendation(null) }}
          busy={busy}
          recommending={recommending}
          hasImages={attachments.some((item) => item.kind === 'image')}
        />
      )}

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
          {messages.map((message, index) => {
            const modelName = message.model ? `${message.model.provider.name} · ${message.model.displayName}` : undefined
            return message.role === 'USER' ? (
              <UserMessage key={message.id} content={message.content} attachments={message.attachments} />
            ) : (
              <div key={message.id} className="flex flex-col gap-2">
                <AssistantMessage
                  content={message.content || (busy ? 'Thinking…' : '')}
                  modelName={modelName}
                  isComplete={message.isComplete ?? false}
                />
                {continuationCandidate && !!continuationCandidate.content && index === messages.length - 1 && (continuationCandidate.storedId || !continuationCandidate.id.startsWith('assistant-')) && (
                  <button
                    type="button"
                    className="btn-outline self-start text-xs"
                    disabled={busy || recommending || readingFiles || !canChat || !models.some((m) => m.id === continuationCandidate.model?.id)}
                    onClick={() => void send(undefined, continuationCandidate.model?.id, continuationCandidate)}
                  >
                    Continue answer
                  </button>
                )}
              </div>
            )
          })}
          {notice && <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">{notice}</p>}
          {usage && <p className="text-right text-xs text-text-secondary">{usage}</p>}
        </div>
      </main>

      <footer className="border-t border-border bg-sidebar px-4 py-4 sm:px-7">
        <ChatComposer
          prompt={prompt}
          setPrompt={(p) => { setPrompt(p); setRecommendation(null) }}
          attachments={attachments}
          setAttachments={setAttachments}
          busy={busy}
          recommending={recommending}
          pausePending={pausePending}
          onSend={(e, explicitModelId, continuation) => send(e, explicitModelId, continuation)}
          onPause={pauseGeneration}
          onResume={handleResume}
          modelId={modelId}
          selectedNeedsConsent={selectedNeedsConsent}
          trainingConsent={trainingConsent}
          setTrainingConsent={setTrainingConsent}
          imageEnabled={imageEnabled}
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
