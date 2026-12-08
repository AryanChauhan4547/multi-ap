import { BROWSER_VIEWPORT } from '@/lib/browser-viewport'
import { getCurrentUser } from '@/lib/current-user'
import { getBrowserSessionManager, type BrowserPerfMode, type ScreencastFrameEvent } from '@/lib/browser-session-manager'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) {
    return new Response(JSON.stringify({ error: 'Authentication required.' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    })
  }

  const { searchParams } = new URL(request.url)
  const tabId = searchParams.get('tabId')?.trim()
  const rawMode = searchParams.get('mode')
  const binaryMode = searchParams.get('format') === 'bin'
  const mode: BrowserPerfMode =
    rawMode === 'balanced' || rawMode === 'high' ? rawMode : 'smooth'

  if (!tabId) {
    return new Response(JSON.stringify({ error: 'tabId is required.' }), {
      status: 400,
      headers: { 'content-type': 'application/json' },
    })
  }

  const manager = getBrowserSessionManager()
  const encoder = new TextEncoder()

  let unsubscribe: (() => Promise<void>) | null = null
  let unsubscribeAudio: (() => void) | null = null
  let closed = false
  let pendingFrame: ScreencastFrameEvent | null = null
  let droppedFrames = 0

  const packBinaryPacket = (kind: 1 | 2 | 3, meta: Record<string, unknown>, payload: Uint8Array): Uint8Array => {
    const headerBytes = encoder.encode(JSON.stringify(meta))
    const packet = new Uint8Array(1 + 4 + headerBytes.length + 4 + payload.byteLength)
    const view = new DataView(packet.buffer)
    packet[0] = kind
    view.setUint32(1, headerBytes.length, false)
    packet.set(headerBytes, 5)
    view.setUint32(5 + headerBytes.length, payload.byteLength, false)
    if (payload.byteLength > 0) {
      packet.set(payload, 9 + headerBytes.length)
    }
    return packet
  }

  const enqueueFrame = (
    controller: ReadableStreamDefaultController<Uint8Array>,
    frame: ScreencastFrameEvent,
  ) => {
    if (binaryMode) {
      const jpegBytes = Buffer.from(frame.dataBase64, 'base64')
      controller.enqueue(
        packBinaryPacket(
          1,
          {
            tabId: frame.tabId,
            seq: frame.seq,
            ts: frame.timestampMs,
            w: frame.width,
            h: frame.height,
            capturedFps: frame.capturedFps,
            dropped: droppedFrames,
          },
          jpegBytes,
        ),
      )
      return
    }
    const header =
      `data: {"type":"frame","tabId":${JSON.stringify(frame.tabId)},"seq":${frame.seq},"ts":${frame.timestampMs},"w":${frame.width},"h":${frame.height},"capturedFps":${frame.capturedFps},"dropped":${droppedFrames},"data":"`
    controller.enqueue(encoder.encode(header + frame.dataBase64 + '"}\n\n'))
  }

  let fallbackTimer: ReturnType<typeof setTimeout> | undefined
  let receivedLiveFrame = false

  const cleanup = () => {
    closed = true
    clearTimeout(fallbackTimer)
    pendingFrame = null
    request.signal.removeEventListener('abort', cleanup)
    if (unsubscribe) void unsubscribe().catch(() => {})
    unsubscribeAudio?.()
    unsubscribe = null
    unsubscribeAudio = null
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      if (request.signal.aborted) {
        controller.close()
        return
      }
      request.signal.addEventListener('abort', cleanup, { once: true })

      const pushFrame = (frame: ScreencastFrameEvent) => {
        if (closed) return
        if (pendingFrame) droppedFrames += 1
        pendingFrame = frame
        if (controller.desiredSize === null || controller.desiredSize <= 0) return
        pendingFrame = null
        enqueueFrame(controller, frame)
      }

      try {
        unsubscribe = await manager.subscribeScreencast(user.id, tabId, mode, (frame) => {
          receivedLiveFrame = true
          clearTimeout(fallbackTimer)
          pushFrame(frame)
        })
        if (closed) {
          cleanup()
          return
        }

        // Give the compositor the first chance to paint before requesting a screenshot.
        if (!receivedLiveFrame) {
          fallbackTimer = setTimeout(() => {
            void manager.captureFrame(user.id, tabId).then((initial) => {
              if (closed || receivedLiveFrame || !initial) return
              pushFrame({
                tabId,
                seq: 0,
                timestampMs: Date.now(),
                dataBase64: initial.imageBase64,
                width: BROWSER_VIEWPORT.width,
                height: BROWSER_VIEWPORT.height,
                capturedFps: 0,
              })
            }).catch(() => {})
          }, 300)
        }

        if (typeof manager.subscribeAudio === 'function') {
          unsubscribeAudio = await manager.subscribeAudio(user.id, tabId, (chunk) => {
            if (closed || controller.desiredSize === null || controller.desiredSize <= 0) return
            if (binaryMode) {
              const pcmBytes = Buffer.from(chunk.dataBase64, 'base64')
              controller.enqueue(
                packBinaryPacket(2, { tabId: chunk.tabId, sr: chunk.sampleRate }, pcmBytes),
              )
              return
            }
            const header = `data: {"type":"audio","tabId":${JSON.stringify(chunk.tabId)},"sr":${chunk.sampleRate},"data":"`
            controller.enqueue(encoder.encode(header + chunk.dataBase64 + '"}\n\n'))
          }).catch(() => null)
          if (closed) cleanup()
        }
      } catch (err) {
        if (closed) return
        cleanup()
        const msg = err instanceof Error ? err.message : 'Screencast failed.'
        if (binaryMode) {
          controller.enqueue(packBinaryPacket(3, { message: msg }, new Uint8Array(0)))
        } else {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                type: 'error',
                message: msg,
              })}\n\n`,
            ),
          )
        }
        controller.close()
      }
    },
    pull(controller) {
      if (closed || !pendingFrame) return
      const frame = pendingFrame
      pendingFrame = null
      enqueueFrame(controller, frame)
    },
    cancel: cleanup,
  })

  return new Response(stream, {
    headers: {
      'content-type': binaryMode ? 'application/octet-stream' : 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
    },
  })
}
