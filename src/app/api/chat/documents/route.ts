import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess, hasFeatureEntitlement, isOwnerAccount } from '@/lib/access-control'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedRequestBody } from '@/lib/bounded-json-request'
import { attachmentNameSchema } from '@/lib/validate-chat-attachments'
import { DOCUMENT_EXTENSIONS, MAX_DOCUMENT_BYTES } from '@/lib/chat-attachments'
import { DocumentParserBusyError, extractDocument } from '@/lib/extract-document'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: 'Authentication required.' }, { status: 401 })
  if (!hasPlatformAccess(user)) return Response.json({ error: 'Chat access is required.' }, { status: 402 })
  if (!isOwnerAccount(user) && !hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'chat')) return Response.json({ error: 'Your plan does not include chat attachments.' }, { status: 403 })
  if (!isTrustedSameOrigin(request)) return Response.json({ error: 'Request origin rejected.' }, { status: 403 })
  const rl = await consumeRateLimit('document-read', user.id, 60, 3600)
  const rlStatus = typeof rl === 'boolean' ? (rl ? 'ok' : 'limited') : rl.status
  if (rlStatus === 'limited') return Response.json({ error: 'Document reading limit reached. Try again later.' }, { status: 429 })
  if (rlStatus === 'unavailable') return Response.json({ error: 'Rate limiting unavailable.' }, { status: 503 })
  let fileName
  try { fileName = attachmentNameSchema.parse(decodeURIComponent(request.headers.get('x-file-name') ?? '')) } catch { return Response.json({ error: 'Invalid file name.' }, { status: 400 }) }
  const extension = fileName.split('.').pop()?.toLowerCase() ?? ''
  if (!DOCUMENT_EXTENSIONS.includes(extension)) return Response.json({ error: 'Use PDF, DOCX, PPTX, XLSX, ODT, ODP, ODS, RTF, or EPUB. Save old DOC, PPT, and XLS files in a modern format first.' }, { status: 415 })
  const body = await readBoundedRequestBody(request, MAX_DOCUMENT_BYTES)
  if (!body.ok) return Response.json({ error: 'Upload a document up to 10 MB.' }, { status: body.reason === 'too_large' ? 413 : 400 })
  try {
    const text = await extractDocument(body.value, extension, request.signal)
    return Response.json({ attachment: { kind: 'text', name: fileName, text }, extractedCharacters: text.length }, { headers: { 'cache-control': 'private, no-store' } })
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Could not read document.' }, { status: error instanceof DocumentParserBusyError ? 503 : 422 })
  }
}
