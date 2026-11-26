export const MAX_ATTACHMENTS = 10
export const MAX_IMAGES = 4
export const MAX_ATTACHMENT_BYTES = 1_000_000
export const MAX_VIDEO_BYTES = 4_000_000
export const MAX_VIDEO_SECONDS = 30
export const VIDEO_TOKEN_RESERVE = 12_288
export const MAX_DOCUMENT_BYTES = 10_000_000
export const MAX_MESSAGE_CHARS = 1_000_000
export const MAX_FILE_TEXT = 200_000
export const MAX_COMPOSED_PROMPT_CHARS = 1_220_000
export const MAX_CHAT_REQUEST_BYTES = 14_000_000
export const DOCUMENT_EXTENSIONS = ['pdf', 'docx', 'pptx', 'xlsx', 'odt', 'odp', 'ods', 'rtf', 'epub']
export const IMAGE_TOKEN_RESERVE = 4096
export const TEXT_FILE_EXTENSIONS = ['txt', 'md', 'csv', 'tsv', 'json', 'jsonl', 'js', 'jsx', 'ts', 'tsx', 'py', 'html', 'css', 'scss', 'sql', 'yaml', 'yml', 'xml', 'log', 'c', 'cpp', 'h', 'java', 'go', 'rs', 'rb', 'php', 'sh', 'tex', 'ini', 'toml', 'srt', 'vtt']
export const IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp']

export type ChatAttachment =
  | { kind: 'text'; name: string; text: string }
  | { kind: 'video'; name: string; mimeType: 'video/mp4'; data: string }
  | { kind: 'image'; name: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }

/** Image input is currently wired and tested through the Gemini adapter. */
export function supportsChatImages(providerKey: string): boolean {
  return providerKey === 'gemini'
}

export function attachmentPrompt(content: string, attachments: ChatAttachment[] = []): string {
  return [content, ...attachments.filter((item) => item.kind === 'text').map((item) =>
    `Attached file: ${JSON.stringify(item.name)}\n<file-content>\n${item.text}\n</file-content>`,
  )].filter(Boolean).join('\n\n')
}

export function attachmentImages(attachments: ChatAttachment[] = []) {
  return attachments.filter((item) => item.kind === 'image').map(({ mimeType, data }) => ({ mimeType, data }))
}

export function imageTokenReserve(images?: unknown[]): number {
  return (images?.length ?? 0) * IMAGE_TOKEN_RESERVE
}

export function attachmentVideos(attachments: ChatAttachment[] = []) {
  return attachments.filter((item) => item.kind === 'video').map(({ mimeType, data }) => ({ mimeType, data }))
}

export function mediaTokenReserve(images?: unknown[], videos?: unknown[]): number {
  return imageTokenReserve(images) + (videos?.length ?? 0) * VIDEO_TOKEN_RESERVE
}
