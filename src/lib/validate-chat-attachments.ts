import sharp from 'sharp'
import { z } from 'zod'
import { MAX_ATTACHMENTS, MAX_IMAGES, MAX_ATTACHMENT_BYTES, MAX_VIDEO_BYTES, MAX_VIDEO_SECONDS, MAX_FILE_TEXT, TEXT_FILE_EXTENSIONS, DOCUMENT_EXTENSIONS, type ChatAttachment } from './chat-attachments.ts'

export const attachmentNameSchema = z.string().trim().min(1).max(160).refine((value) => !/[\x00-\x1f\x7f/\\\u202a-\u202e\u2066-\u2069]/.test(value), 'Invalid file name.')
const name = attachmentNameSchema
const base64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/
export const attachmentSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('text'), name, text: z.string().min(1).max(MAX_FILE_TEXT).refine((value) => !value.includes('\0'), 'Binary files are unsupported.') }).strict(),
  z.object({ kind: z.literal('video'), name, mimeType: z.literal('video/mp4'), data: z.string().min(4).max(Math.ceil(MAX_VIDEO_BYTES / 3) * 4).regex(base64) }).strict(),
  z.object({ kind: z.literal('image'), name, mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']), data: z.string().min(4).max(Math.ceil(MAX_ATTACHMENT_BYTES / 3) * 4).regex(base64) }).strict(),
])

function mp4Boxes(bytes: Buffer) {
  const boxes: Array<{ type: string; payload: Buffer }> = []
  for (let offset = 0; offset + 8 <= bytes.length;) {
    const size = bytes.readUInt32BE(offset) || bytes.length - offset
    if (size < 8 || offset + size > bytes.length || boxes.length >= 1024) return []
    boxes.push({ type: bytes.toString('ascii', offset + 4, offset + 8), payload: bytes.subarray(offset + 8, offset + size) })
    offset += size
  }
  return boxes
}

function isShortMp4(bytes: Buffer) {
  const boxes = mp4Boxes(bytes)
  const movie = boxes.find((box) => box.type === 'moov')
  if (boxes[0]?.type !== 'ftyp' || !movie || !boxes.some((box) => box.type === 'mdat' && box.payload.length)) return false
  const metadata = mp4Boxes(movie.payload)
  // Fragmented MP4 can carry media duration outside the movie header.
  if (metadata.some((box) => box.type === 'mvex') || boxes.some((box) => box.type === 'moof')) return false
  const header = metadata.find((box) => box.type === 'mvhd')?.payload
  if (!header || header.length < 20 || header[0] > 1 || (header[0] === 1 && header.length < 32)) return false
  const scale = header.readUInt32BE(header[0] === 1 ? 20 : 12)
  const duration = header[0] === 1 ? Number(header.readBigUInt64BE(24)) : header.readUInt32BE(16)
  return scale > 0 && duration > 0 && duration / scale <= MAX_VIDEO_SECONDS
}

/** Normalize supported attachments before storing or forwarding them. */
export async function normalizeChatAttachments(value: unknown): Promise<ChatAttachment[]> {
  const parsed = z.array(attachmentSchema).max(MAX_ATTACHMENTS).parse(value)
  if (parsed.filter((item) => item.kind === 'video').length > 1) throw new Error('Attach one video per message.')
  if (parsed.filter((item) => item.kind === 'image').length > MAX_IMAGES) throw new Error('Attach up to four images per message.')
  if (parsed.reduce((count, item) => count + (item.kind === 'text' ? item.text.length : 0), 0) > MAX_FILE_TEXT) throw new Error('Attached text exceeds 200,000 characters. Split the files across messages.')
  const attachments: ChatAttachment[] = []
  for (const item of parsed) {
    if (item.kind === 'text') {
      if (![...TEXT_FILE_EXTENSIONS, ...DOCUMENT_EXTENSIONS].includes(item.name.split('.').pop()?.toLowerCase() ?? '')) throw new Error('Use a supported document, text, or code file.')
      attachments.push(item)
      continue
    }
    const bytes = Buffer.from(item.data, 'base64')
    if (item.kind === 'video') {
      if (!/\.mp4$/i.test(item.name) || bytes.length > MAX_VIDEO_BYTES || bytes.toString('base64') !== item.data || !isShortMp4(bytes)) throw new Error('Choose a standard MP4 video up to 4 MB and 30 seconds long.')
      attachments.push(item)
      continue
    }
    if (bytes.length > MAX_ATTACHMENT_BYTES || bytes.toString('base64') !== item.data) throw new Error('Image exceeds 1 MB or has invalid encoding.')
    try {
      const image = sharp(bytes, { limitInputPixels: 16_000_000, animated: false, failOn: 'warning' })
      const metadata = await image.metadata()
      const formats: Record<string, string> = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }
      const actualMime = formats[metadata.format ?? '']
      if (actualMime !== item.mimeType || (metadata.pages ?? 1) > 1) throw new Error('Invalid raster image.')
      const normalized = await image.rotate().resize({ width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 85 }).toBuffer()
      if (normalized.length > MAX_ATTACHMENT_BYTES) throw new Error('Image is too large.')
      attachments.push({ kind: 'image', name: item.name, mimeType: 'image/jpeg', data: normalized.toString('base64') })
    } catch {
      throw new Error('Could not read image. Use a valid, nonanimated PNG, JPEG, or WebP under 1 MB and 16 megapixels.')
    }
  }
  return attachments
}
