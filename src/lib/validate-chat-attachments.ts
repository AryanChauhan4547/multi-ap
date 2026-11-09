import sharp from 'sharp'
import { z } from 'zod'
import { MAX_ATTACHMENTS, MAX_IMAGES, MAX_ATTACHMENT_BYTES, MAX_FILE_TEXT, TEXT_FILE_EXTENSIONS, DOCUMENT_EXTENSIONS, type ChatAttachment } from './chat-attachments.ts'

export const attachmentNameSchema = z.string().trim().min(1).max(160).refine((value) => !/[\x00-\x1f\x7f/\\\u202a-\u202e\u2066-\u2069]/.test(value), 'Invalid file name.')
const name = attachmentNameSchema
export const attachmentSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('text'), name, text: z.string().min(1).max(MAX_FILE_TEXT).refine((value) => !value.includes('\0'), 'Binary files are unsupported.') }).strict(),
  z.object({ kind: z.literal('image'), name, mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']), data: z.string().min(4).max(Math.ceil(MAX_ATTACHMENT_BYTES / 3) * 4).regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/) }).strict(),
])

/** Decode real raster bytes, bound pixels, strip metadata, and store only a small normalized JPEG. */
export async function normalizeChatAttachments(value: unknown): Promise<ChatAttachment[]> {
  const parsed = z.array(attachmentSchema).max(MAX_ATTACHMENTS).parse(value)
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
