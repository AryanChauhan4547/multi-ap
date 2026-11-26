import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { normalizeChatAttachments } from '../src/lib/validate-chat-attachments.ts'
import { attachmentPrompt, attachmentImages, IMAGE_TOKEN_RESERVE, MAX_FILE_TEXT, MAX_ATTACHMENTS, MAX_IMAGES, MAX_MESSAGE_CHARS } from '../src/lib/chat-attachments.ts'
import { fitChatContext, selectConversationHistory } from '../src/lib/chat-history.ts'
import { GeminiGenerateContentAdapter } from '../src/lib/providers/gemini.ts'

test('attachments decode real images, normalize orientation/size, and strip metadata', async () => {
  const png = await sharp({ create: { width: 1400, height: 700, channels: 3, background: 'red' } }).png().toBuffer()
  const files = await normalizeChatAttachments([{ kind: 'image', name: 'photo.png', mimeType: 'image/png', data: png.toString('base64') }])
  assert.equal(files[0].mimeType, 'image/jpeg')
  const meta = await sharp(Buffer.from(files[0].data, 'base64')).metadata()
  assert.equal(meta.width, 1024)
  assert.equal(meta.height, 512)
  assert.equal(meta.exif, undefined)
})

test('attachments reject forged types, corrupt rasters, unsafe names, binary text, excessive counts and text', async () => {
  const validPng = (await sharp({ create: { width: 2, height: 2, channels: 3, background: 'red' } }).png().toBuffer()).toString('base64')
  for (const attachments of [
    [{ kind: 'image', name: 'bad.jpg', mimeType: 'image/jpeg', data: validPng }],
    [{ kind: 'image', name: 'bad.png', mimeType: 'image/png', data: Buffer.from('<script>alert(1)</script>').toString('base64') }],
    [{ kind: 'image', name: 'bad.svg', mimeType: 'image/svg+xml', data: 'YWJj' }],
    [{ kind: 'text', name: '../secret.txt', text: 'no' }],
    [{ kind: 'text', name: 'a.exe', text: 'binary' }],
    [{ kind: 'text', name: 'a.txt', text: 'a\0b' }],
    [{ kind: 'text', name: 'a.txt', text: 'x'.repeat(MAX_FILE_TEXT + 1) }],
    Array.from({ length: MAX_ATTACHMENTS + 1 }, () => ({ kind: 'text', name: 'a.txt', text: 'hello' })),
    Array.from({ length: MAX_IMAGES + 1 }, () => ({ kind: 'image', name: 'a.png', mimeType: 'image/png', data: validPng })),
  ]) await assert.rejects(normalizeChatAttachments(attachments))
})

test('long messages and extracted documents fit the expanded Gemini context without truncation', async () => {
  const content = 'x'.repeat(MAX_MESSAGE_CHARS)
  const files = await normalizeChatAttachments([{ kind: 'text', name: 'report.pdf', text: 'y'.repeat(MAX_FILE_TEXT) }])
  const prompt = attachmentPrompt(content, files)
  assert.ok(prompt.includes(content) && prompt.includes(files[0].text))
  assert.ok(fitChatContext([], prompt, 1048576, 65536))
  assert.equal(fitChatContext([], prompt, 8192, 1024), null)
})

test('ten text files and four images are accepted at their supported count limits', async () => {
  const texts = Array.from({ length: MAX_ATTACHMENTS }, (_, index) => ({ kind: 'text', name: `file-${index}.txt`, text: 'hello' }))
  assert.equal((await normalizeChatAttachments(texts)).length, 10)
  const data = (await sharp({ create: { width: 2, height: 2, channels: 3, background: 'blue' } }).png().toBuffer()).toString('base64')
  const images = Array.from({ length: MAX_IMAGES }, (_, index) => ({ kind: 'image', name: `${index}.png`, mimeType: 'image/png', data }))
  assert.equal((await normalizeChatAttachments(images)).length, 4)
})

test('image decoding rejects excessive pixel counts before raster allocation', async () => {
  const data = (await sharp({ create: { width: 5000, height: 4000, channels: 3, background: 'white' } }).png().toBuffer()).toString('base64')
  await assert.rejects(normalizeChatAttachments([{ kind: 'image', name: 'huge.png', mimeType: 'image/png', data }]), /Could not read image/)
})

test('attached text and images survive saved conversation context, while images consume context space', () => {
  const attachments = [{ kind: 'text', name: 'code.py', text: 'print(42)' }, { kind: 'image', name: 'photo.jpg', mimeType: 'image/jpeg', data: 'YWJj' }]
  const content = attachmentPrompt('Explain', attachments)
  assert.match(content, /print\(42\)/)
  assert.doesNotMatch(content, /YWJj/)
  const history = selectConversationHistory([{ id: 'a', role: 'USER', content: 'Explain', attachments, createdAt: new Date(), isComplete: true }])
  assert.equal(history[0].content, content)
  assert.deepEqual(history[0].images, attachmentImages(attachments))
  assert.equal(fitChatContext([], 'image', 2048, 512, IMAGE_TOKEN_RESERVE), null)
  assert.equal(fitChatContext(history, 'next', 2048, 512).droppedMessages, 1)
  assert.ok(fitChatContext([], 'image', 8192, 1024, IMAGE_TOKEN_RESERVE))
})

test('Gemini sends current and historical media as inline parts', async () => {
  const original = globalThis.fetch
  let body
  globalThis.fetch = async (_url, init) => { body = JSON.parse(init.body); return new Response('ok') }
  try {
    await new GeminiGenerateContentAdapter('test-secret').streamText('gemini-test', [
      { role: 'user', content: 'What is this?', images: [{ mimeType: 'image/jpeg', data: 'YWJj' }] },
      { role: 'assistant', content: 'An image.' },
      { role: 'user', content: 'Explain more.' },
    ])
    assert.deepEqual(body.contents[0].parts, [{ text: 'What is this?' }, { inlineData: { mimeType: 'image/jpeg', data: 'YWJj' } }])
    assert.equal(body.contents[1].role, 'model')
    assert.deepEqual(body.contents[2].parts, [{ text: 'Explain more.' }])
    await new GeminiGenerateContentAdapter('test-secret').streamText('gemini-test', [{ role: 'user', content: '', images: [{ mimeType: 'image/jpeg', data: 'YWJj' }] }])
    assert.deepEqual(body.contents[0].parts, [{ inlineData: { mimeType: 'image/jpeg', data: 'YWJj' } }])
    await new GeminiGenerateContentAdapter('test-secret').streamText('gemini-test', [
      { role: 'user', content: 'Describe the clip.', videos: [{ mimeType: 'video/mp4', data: 'YWJj' }] },
    ])
    assert.deepEqual(body.contents[0].parts, [
      { text: 'Describe the clip.' },
      { inlineData: { mimeType: 'video/mp4', data: 'YWJj' } },
    ])
  } finally { globalThis.fetch = original }
})

test('video attachments are validated and retained as Gemini inline media', async () => {
  function box(type, payload) {
    const header = Buffer.alloc(8)
    header.writeUInt32BE(payload.length + 8)
    header.write(type, 4)
    return Buffer.concat([header, payload])
  }
  function video(seconds) {
    const header = Buffer.alloc(20)
    header.writeUInt32BE(1000, 12)
    header.writeUInt32BE(seconds * 1000, 16)
    const bytes = Buffer.concat([
      box('ftyp', Buffer.from('isom')),
      box('moov', box('mvhd', header)),
      box('mdat', Buffer.from([0])),
    ])
    return { kind: 'video', name: 'clip.mp4', mimeType: 'video/mp4', data: bytes.toString('base64') }
  }
  const clip = video(30)
  assert.deepEqual(await normalizeChatAttachments([clip]), [clip])
  await assert.rejects(normalizeChatAttachments([video(31)]), /30 seconds/)
  await assert.rejects(normalizeChatAttachments([clip, clip]), /one video/)
  await assert.rejects(normalizeChatAttachments([{ ...clip, data: 'YWJj' }]), /standard MP4/)
  const history = selectConversationHistory([
    { id: 'video', role: 'USER', content: 'Describe this', createdAt: new Date(), isComplete: true, attachments: [clip] },
  ])
  assert.deepEqual(history[0].videos, [{ mimeType: clip.mimeType, data: clip.data }])
  assert.equal(fitChatContext(history, 'Follow up', 8192, 1024).droppedMessages, 1)
})
