import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOriginRead } from '@/lib/http-security'
import { findFfmpegPath } from '@/lib/ffmpeg'
import { isTextProviderConfigured } from '@/lib/providers'
import { listSourceConnectorsSummary } from '@/lib/source-connectors'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const [ollamaReady, ffmpegPath] = await Promise.all([
    isTextProviderConfigured('ollama'),
    findFfmpegPath(),
  ])
  const readyConnectors = listSourceConnectorsSummary().filter((c) => c.health === 'ready').length

  return NextResponse.json({
    protocol: 'MCP / JSON-RPC Tool Capability Manifest',
    localServers: [
      {
        id: 'ollama-qwen',
        name: 'Local Ollama Reasoning Bridge',
        transport: 'http://127.0.0.1:11434',
        status: ollamaReady ? 'connected' : 'offline',
        tools: ['stream_text', 'fact_check', 'workflow_step', 'rag_synthesis'],
      },
      {
        id: 'playwright-browser-agent',
        name: 'Isolated Chromium Browser Tool',
        transport: 'in-process sandbox (playwright-core)',
        status: 'connected',
        tools: ['navigate_public_https', 'scroll_page', 'extract_dom_text', 'capture_viewport_png'],
      },
      {
        id: 'ffmpeg-media-pipeline',
        name: 'FFmpeg 9.0 + Sharp Media Pipeline',
        transport: 'stdio execFile',
        status: ffmpegPath ? 'connected' : 'offline',
        tools: ['trim_video', 'vertical_shorts_9x16', 'mux_audio', 'export_gif_webp', 'upscale_2x'],
      },
      {
        id: 'source-connectors-mcp',
        name: 'Federated Open Research Connectors',
        transport: 'bounded HTTPS JSON/Atom fetch',
        status: 'connected',
        tools: [`${readyConnectors}_open_sources_ready`],
      },
    ],
    externalMcpNotice: 'External third-party MCP servers are disabled until explicitly authorized and configured.',
  }, { headers: { 'cache-control': 'no-store' } })
}
