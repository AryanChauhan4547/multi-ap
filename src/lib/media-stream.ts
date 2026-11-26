/** Read POST SSE responses without losing JSON split across network chunks. */
export async function consumeMediaStream(response: Response, onEvent: (event: any) => void) {
  const reader = response.body?.getReader()
  if (!reader) throw new Error('Streaming unavailable')
  const decoder = new TextDecoder()
  let buffer = ''
  let completed = false
  try {
    while (true) {
      const { value, done } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      let boundary: number
      while ((boundary = buffer.indexOf('\n\n')) >= 0) {
        const frame = buffer.slice(0, boundary)
        buffer = buffer.slice(boundary + 2)
        const data = frame.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n')
        if (!data) continue
        const event = JSON.parse(data)
        onEvent(event)
        if (event.type === 'error') throw new Error(event.message || 'Generation failed')
        if (event.type === 'complete') { completed = true; return }
      }
      if (done) break
    }
    if (!completed) throw new Error('Generation ended before a result was received.')
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
