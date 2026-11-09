import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { hash } from 'bcryptjs'
import { Pool } from 'pg'
import sharp from 'sharp'
import { documentFixtures } from '../tests/helpers/document-fixtures.mjs'
import { MAX_MESSAGE_CHARS } from '../src/lib/chat-attachments.ts'

const url = process.env.DATABASE_URL
if (!url || new URL(url).pathname !== '/omniai_development') throw new Error('Local development database required')
const pool = new Pool({ connectionString: url })
const id = randomUUID(), email = `${id}@example.invalid`, password = randomUUID()
const providerKey = process.env.TEST_PROVIDER ?? 'ollama'
const providerModelId = process.env.LOCAL_MODEL_ID ?? 'qwen2.5:1.5b'
const base = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:3217'
if (!['http://127.0.0.1:3217', 'http://localhost:3217', 'http://127.0.0.1:3218'].includes(base)) throw new Error('Local preview URL required')
const jar = new Map()
async function request(path, options = {}) {
 const response = await fetch(base + path, { ...options, redirect: 'manual', headers: { origin: base, cookie: [...jar].map(([k,v]) => `${k}=${v}`).join('; '), ...options.headers } })
 for (const cookie of response.headers.getSetCookie()) { const pair = cookie.split(';')[0]; const at = pair.indexOf('='); jar.set(pair.slice(0,at), pair.slice(at+1)) }
 return response
}
async function testLongMessage(model) {
 const endMarker=`END_${randomUUID().slice(0,8)}`
 const prefix='Read the entire reference text, then reply with only the marker at its end.\n'
 const suffix=`\nFinal marker: ${endMarker}`
 const filler='Reference context for this document. '
 const remaining=100000-prefix.length-suffix.length
 const message=prefix+filler.repeat(Math.ceil(remaining/filler.length)).slice(0,remaining)+suffix
 assert.equal(message.length,100000)
 const long=await request('/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({modelId:model.id,requestId:randomUUID(),message,maxOutputTokens:512})})
 const output=await long.text()
 assert.equal(long.status,200,output)
 assert.match(output,/"type":"done"/)
 const parsed=output.split('\n\n').filter((part)=>part.startsWith('data: ')).map((part)=>JSON.parse(part.slice(6)))
 assert.ok(parsed.filter((item)=>item.type==='delta').map((item)=>item.text).join('').includes(endMarker),output)
 const conversationId=parsed.find((item)=>item.type==='done').conversationId
 const stored=(await pool.query("SELECT content FROM messages WHERE conversation_id=$1 AND role='USER'",[conversationId])).rows[0].content
 assert.equal(stored,message,'Full 100,000-character message must persist unchanged')
 const excess=await request('/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({modelId:model.id,requestId:randomUUID(),message:'x'.repeat(MAX_MESSAGE_CHARS+1)})})
 assert.equal(excess.status,400)
 const recommend=await request('/api/models/recommend',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt:message,profile:'BALANCED',preferredModelId:model.id,maxOutputTokens:512})})
 assert.equal(recommend.status,200,await recommend.text())
 console.log('PASS: real 100,000-character generation, exact persistence, Auto Mode recommendation, and rejection above the current input limit')
}
try {
 await pool.query('INSERT INTO users (id,email,password_hash,email_verified,updated_at) VALUES ($1,$2,$3,NOW(),NOW())', [id,email,await hash(password,12)])
 await pool.query("INSERT INTO subscriptions (id,user_id,plan_id,status,current_period_ends_at,updated_at) SELECT $1,$2,id,'ACTIVE',NOW()+INTERVAL '1 day',NOW() FROM subscription_plans WHERE key='local-free'", [randomUUID(),id])
 if (providerKey !== 'ollama') {
  const planId=randomUUID()
  await pool.query('INSERT INTO subscription_plans(id,key,name,monthly_token_allowance,feature_entitlements,updated_at) VALUES($1,$2,$3,$4,$5::jsonb,NOW())',[planId,`fixture-${id}`,'Provider chat fixture','1000000',JSON.stringify({features:['chat'],modelIds:[`${providerKey}:${providerModelId}`]})])
  await pool.query('UPDATE subscriptions SET plan_id=$1 WHERE user_id=$2',[planId,id])
 }
 const csrf = await (await request('/api/auth/csrf')).json()
 await request('/api/auth/callback/credentials', { method:'POST', headers:{'content-type':'application/x-www-form-urlencoded'}, body:new URLSearchParams({csrfToken:csrf.csrfToken,email,password,callbackUrl:base+'/workspace'}) })
 const modelsResponse = await request('/api/models')
 assert.equal(modelsResponse.status,200)
 const models = (await modelsResponse.json()).models
 const model = models.find((value) => value.provider.key === providerKey && value.providerModelId === providerModelId)
 assert.ok(model, 'Local model must appear in authenticated selector data')
 if (process.env.TEST_REPLY_CONTINUATION === 'true') {
  assert.ok(model.maxOutputTokens>=16384,'Working model registry must allow long replies')
  const cut=await request('/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({modelId:model.id,requestId:randomUUID(),message:'Write 20 numbered database revision questions, Q1 through Q20. Answer every question in at least 30 words. Start immediately at Q1 and do not summarize or skip any number.',maxOutputTokens:1024})})
  const output=await cut.text()
  assert.equal(cut.status,200,output)
  const frames=output.split('\n\n').filter((part)=>part.startsWith('data: ')).map((part)=>JSON.parse(part.slice(6)))
  const stopped=frames.find((item)=>item.type==='error')
  assert.match(stopped?.error??'',/INCOMPLETE_MAX_TOKENS/,output)
  assert.ok(stopped.partialSaved&&stopped.partialMessageId,output)
  const continuation=await request('/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({modelId:model.id,requestId:randomUUID(),conversationId:stopped.conversationId,continuationMessageId:stopped.partialMessageId,message:'',maxOutputTokens:16384})})
  const continued=await continuation.text()
  assert.equal(continuation.status,200,continued)
  const continuedFrames=continued.split('\n\n').filter((part)=>part.startsWith('data: ')).map((part)=>JSON.parse(part.slice(6)))
  assert.ok(continuedFrames.some((item)=>item.type==='done'),continued)
  assert.ok(!continuedFrames.some((item)=>item.type==='error'),continued)
  const done=continuedFrames.find((item)=>item.type==='done')
  assert.ok(done.usage.outputTokens>1024,'Continuation should exceed the old 1,024-token cap')
  const text=continuedFrames.filter((item)=>item.type==='delta').map((item)=>item.text).join('')
  assert.match(text,/(?:Q\s*20|20[.)])/i)
  const rows=(await pool.query('SELECT id,is_complete,continuation_of_id FROM messages WHERE conversation_id=$1',[stopped.conversationId])).rows
  assert.equal(rows.find((row)=>row.id===stopped.partialMessageId).is_complete,false)
  assert.ok(rows.some((row)=>row.continuation_of_id===stopped.partialMessageId))
  const stale=await request('/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({modelId:model.id,requestId:randomUUID(),conversationId:stopped.conversationId,continuationMessageId:stopped.partialMessageId,message:'',maxOutputTokens:2048})})
  assert.equal(stale.status,403)
  console.log('PASS: real MAX_TOKENS partial saved, explicit continuation completed beyond 1,024 output tokens, source reference persisted, and stale continuation rejected')
 } else if (process.env.TEST_UPLOAD_POLICY_ONLY === 'true') {
  await pool.query("UPDATE subscription_plans SET feature_entitlements='{\"features\":[]}'::jsonb WHERE id IN (SELECT plan_id FROM subscriptions WHERE user_id=$1)",[id])
  const response=await request('/api/chat/documents',{method:'POST',headers:{'x-file-name':'test.pdf'},body:'bad'})
  assert.equal(response.status,403,await response.text())
  console.log('PASS: active accounts without the chat entitlement cannot use document extraction')
 } else if (process.env.TEST_LONG_ONLY === 'true') {
  await testLongMessage(model)
 } else if (process.env.TEST_DOCUMENTS === 'true') {
  const marker=`DOC_${randomUUID().slice(0,8)}`
  const attachments=[]
  for(const file of await documentFixtures(marker)) {
   const upload=await request('/api/chat/documents',{method:'POST',headers:{'x-file-name':encodeURIComponent(file.name),'content-type':'application/octet-stream'},body:file.bytes})
   const result=await upload.json()
   assert.equal(upload.status,200,`${file.name}: ${JSON.stringify(result)}`)
   assert.ok(result.attachment.text.includes(marker),file.name)
   attachments.push(result.attachment)
  }
  const requestId=randomUUID()
  const response=await request('/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({modelId:model.id,requestId,message:'List all attached file names and repeat the document marker.',attachments,maxOutputTokens:512})})
  const stream=await response.text()
  assert.equal(response.status,200,stream)
  assert.match(stream,/"type":"done"/)
  assert.doesNotMatch(stream,/"type":"error"/)
  const frames=stream.split('\n\n').filter((part)=>part.startsWith('data: ')).map((part)=>JSON.parse(part.slice(6)))
  const text=frames.filter((item)=>item.type==='delta').map((item)=>item.text).join('')
  assert.ok(text.includes(marker),text)
  for(const format of ['docx','pdf','pptx','xlsx']) assert.ok(text.includes(`fixture.${format}`),text)
  const saved=await (await request(`/api/conversations?id=${frames.find((item)=>item.type==='done').conversationId}`)).json()
  assert.equal(saved.conversation.messages.find((item)=>item.role==='USER').attachments.length,9)
  const invalid=await request('/api/chat/documents',{method:'POST',headers:{'x-file-name':'bad.pdf'},body:'not a PDF'})
  assert.equal(invalid.status,422)
  const unsupported=await request('/api/chat/documents',{method:'POST',headers:{'x-file-name':'old.ppt'},body:'old binary'})
  assert.equal(unsupported.status,415)
  const origin=await request('/api/chat/documents',{method:'POST',headers:{'x-file-name':'file.pdf',origin:'https://attacker.invalid'},body:'bad'})
  assert.equal(origin.status,403)
  const tooLarge=await request('/api/chat/documents',{method:'POST',headers:{'x-file-name':'large.pdf'},body:new Uint8Array(10_000_001)})
  assert.equal(tooLarge.status,413)
  if(process.env.TEST_LONG_MESSAGE==='true') await testLongMessage(model)
  jar.clear()
  assert.equal((await request('/api/chat/documents',{method:'POST',headers:{'x-file-name':'file.pdf'},body:'bad'})).status,401)
  console.log('PASS: nine document formats uploaded/extracted, real chat response and saved documents; invalid/oversized/unsupported/origin/anonymous checks passed')
 } else if (process.env.TEST_ATTACHMENTS === 'true') {
  assert.equal(providerKey,'gemini','Image live test requires Gemini')
  const marker=randomUUID().slice(0,8)
  const data=(await sharp({create:{width:64,height:64,channels:3,background:'#ff0000'}}).png().toBuffer()).toString('base64')
  const requestId=randomUUID()
  const response=await request('/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({requestId,modelId:model.id,message:'Name the dominant color in this image and repeat the marker from the attached file.',attachments:[{kind:'image',name:'color.png',mimeType:'image/png',data},{kind:'text',name:'marker.txt',text:`Marker: ${marker}`}],maxOutputTokens:512})})
  const stream=await response.text()
  assert.equal(response.status,200,stream)
  const frames=stream.split('\n\n').filter((part)=>part.startsWith('data: ')).map((part)=>JSON.parse(part.slice(6)))
  assert.ok(frames.some((item)=>item.type==='done'),stream)
  assert.ok(!frames.some((item)=>item.type==='error'),stream)
  const text=frames.filter((item)=>item.type==='delta').map((item)=>item.text).join('')
  assert.match(text,/red/i)
  assert.ok(text.includes(marker),'Model must read the attached text file')
  const conversationId=frames.find((item)=>item.type==='done').conversationId
  const history=await (await request(`/api/conversations?id=${conversationId}`)).json()
  const saved=history.conversation.messages.find((message)=>message.role==='USER')
  assert.equal(saved.attachments.length,2)
  assert.equal(saved.attachments[0].data,undefined,'History must not embed image bytes')
  assert.equal(saved.attachments[1].text,`Marker: ${marker}`)
  const imageUrl=saved.attachments[0].url
  const image=await request(imageUrl)
  assert.equal(image.status,200)
  assert.equal(image.headers.get('content-type'),'image/jpeg')
  assert.match(image.headers.get('cache-control'),/no-store/)
  assert.ok((await image.arrayBuffer()).byteLength>0)
  const follow=await request('/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({modelId:model.id,requestId:randomUUID(),conversationId,message:'What was the image color again? Answer with only the color.',maxOutputTokens:512})})
  const followStream=await follow.text()
  assert.equal(follow.status,200,followStream)
  assert.match(followStream,/red/i)
  assert.match(followStream,/"type":"done"/)
  const imageOnly=await request('/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({modelId:model.id,requestId:randomUUID(),message:'',attachments:[{kind:'image',name:'color.png',mimeType:'image/png',data}],maxOutputTokens:512})})
  const imageOnlyStream=await imageOnly.text()
  assert.equal(imageOnly.status,200,imageOnlyStream)
  assert.match(imageOnlyStream,/red/i)
  assert.match(imageOnlyStream,/"type":"done"/)
  const invalid=await request('/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({modelId:model.id,requestId:randomUUID(),message:'test',attachments:[{kind:'image',name:'fake.png',mimeType:'image/png',data:Buffer.from('<svg>bad</svg>').toString('base64')}]})})
  assert.equal(invalid.status,400)
  const otherId=randomUUID(),otherEmail=`${otherId}@example.invalid`,otherPassword=randomUUID()
  await pool.query('INSERT INTO users (id,email,password_hash,email_verified,updated_at) VALUES ($1,$2,$3,NOW(),NOW())',[otherId,otherEmail,await hash(otherPassword,12)])
  jar.clear()
  assert.equal((await request(imageUrl)).status,401)
  const otherCsrf=await (await request('/api/auth/csrf')).json()
  await request('/api/auth/callback/credentials',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({csrfToken:otherCsrf.csrfToken,email:otherEmail,password:otherPassword,callbackUrl:base+'/workspace'})})
  assert.equal((await request(imageUrl)).status,404,'Other accounts cannot fetch the image')
  assert.equal((await request(`/api/conversations?id=${conversationId}`)).status,404)
  console.log('PASS: real Gemini image/text-file and image-only understanding, follow-up history, private image retrieval, invalid-image rejection, and cross-account isolation')
  process.exitCode=0
 } else {
 const dots = providerKey === 'freellmapi' && providerModelId === 'dots3-note-preview'
 const allowProviderDataUse = process.env.TEST_ALLOW_PROVIDER_DATA_USE === 'true'
 if (dots) {
  const denied = await request('/api/chat', { method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({modelId:model.id,requestId:randomUUID(),message:'Controlled consent-refusal fixture.'}) })
  assert.equal(denied.status,403); assert.match(await denied.text(),/consent/i)
  assert.equal(Number((await pool.query('SELECT count(*) FROM conversations WHERE user_id=$1',[id])).rows[0].count),0,'Consent refusal must not persist a private prompt')
  const auto = await request('/api/models/recommend',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt:'Controlled routing fixture.',profile:'INTELLIGENCE',preferredModelId:model.id})})
  assert.equal(auto.status,404,'An account entitled only to Dots3 must not auto-route to it without explicit manual choice')
  if (!allowProviderDataUse) throw new Error('Set TEST_ALLOW_PROVIDER_DATA_USE=true only for these public controlled verification prompts.')
 }
 const marker=`DOTS_FIXTURE_${randomUUID().slice(0,8)}`
 const response = await request('/api/chat', { method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({modelId:model.id,requestId:randomUUID(),message:dots?'Read the attached text file and reply with only its marker.':'Say a short greeting.',attachments:dots?[{kind:'text',name:'public-verification.txt',text:`Public controlled test marker: ${marker}`}]:[],allowProviderDataUse,maxOutputTokens:providerKey === 'ollama' ? 64 : providerKey === 'freellmapi' ? 2048 : 512}) })
 const stream = await response.text()
 assert.equal(response.status,200,stream)
 assert.match(stream,/delta/)
 assert.doesNotMatch(stream,/"type":"error"/)
 if(dots) {
  const content=stream.split('\n\n').filter((part)=>part.startsWith('data: ')).map((part)=>JSON.parse(part.slice(6))).filter((frame)=>frame.type==='delta').map((frame)=>frame.text).join('')
  assert.ok(content.includes(marker),'Dots3 must read the controlled attached text across stream chunks')
 }
 assert.ok(Number((await pool.query('SELECT count(*) FROM usage_records WHERE user_id=$1 AND success=TRUE',[id])).rows[0].count)>0,stream)
 if (process.env.TEST_COMPARE === 'true') {
  const planId = randomUUID()
  await pool.query("INSERT INTO subscription_plans(id,key,name,monthly_token_allowance,feature_entitlements,updated_at) SELECT $1,$2,'Comparison fixture',monthly_token_allowance,jsonb_set(feature_entitlements,'{features}','[\"chat\",\"compare\"]'::jsonb),NOW() FROM subscription_plans WHERE key='local-free'", [planId,`fixture-${id}`])
  await pool.query('UPDATE subscriptions SET plan_id=$1 WHERE user_id=$2',[planId,id])
  const comparison = await request('/api/compare',{ method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({requestId:randomUUID(),prompt:'Say hello in one sentence.',modelIds:models.slice(0,2).map((value)=>value.id),maxOutputTokens:64}) })
  const output = await comparison.text()
  assert.equal(comparison.status,200,output)
  assert.equal(Number((await pool.query('SELECT count(*) FROM comparison_results r JOIN comparison_runs c ON c.id=r.comparison_run_id WHERE c.user_id=$1 AND r.status=\'SUCCESS\'',[id])).rows[0].count),2,output)
  console.log('PASS: two real local model comparison results persisted successfully')
 }
 console.log(`PASS: authenticated selector, real ${model.providerModelId} stream, and successful persisted usage`)
 }
} finally {
 // Usage ledger is intentionally immutable; preserve successful fixture evidence.
 await pool.end()
}
