// Controlled provider streams + actual production route/reservation code in the isolated test DB.
// No external model request and no inference evidence is written to the development database.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import * as crypto from 'node:crypto'
import { createRequire } from 'node:module'
import ts from 'typescript'
import * as next from 'next/server.js'
import * as zod from 'zod'
import { PrismaPg } from '@prisma/adapter-pg'
import * as generated from '../src/generated/prisma/client.ts'
import { MAX_MESSAGE_CHARS } from '../src/lib/chat-attachments.ts'

const url = new URL(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || 'http://invalid')
if (!['/omniai_development','/omniai_integration'].includes(url.pathname) || !url.searchParams.get('host')?.startsWith('/private/tmp/omniai-pg-test.')) throw new Error('Isolated local test database required')
url.pathname='/omniai_integration'
process.env.NEXTAUTH_URL='http://localhost:3217' // Match this isolated fixture's request origin.
const db=new generated.PrismaClient({adapter:new PrismaPg({connectionString:url.toString()})})
const root=fileURLToPath(new URL('../',import.meta.url)),cache=new Map(),encoder=new TextEncoder()
const nativeRequire=createRequire(import.meta.url)
let currentUser, mode='partial', providerCalls=0, captured=[]
function load(path) {
 if(cache.has(path))return cache.get(path)
 const exports={};cache.set(path,exports)
 runInNewContext(ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{
  exports,process,Buffer,console,Error,TypeError,RangeError,DOMException,TextEncoder,TextDecoder,AbortSignal,AbortController,Request,Response,ReadableStream,URL,Date,setTimeout,clearTimeout,setInterval,clearInterval,
  require(name){
   if(name==='server-only')return{}
   if(name.startsWith('node:'))return nativeRequire(name)
   if(name==='next/server')return next
   if(name==='zod')return zod
   if(name==='@/generated/prisma/client')return generated
   if(name==='@/lib/prisma')return{getPrisma:()=>db}
   if(name==='@/lib/current-user')return{getCurrentUser:async()=>currentUser}
   if(name==='@/lib/validate-chat-attachments')return{attachmentSchema:zod.z.unknown(),normalizeChatAttachments:async files=>{assert.equal(files.length,0);return[]}}
   if(name==='@/lib/providers')return{
    isTextProviderConfigured:async()=>true,
    getTextProvider:async()=>({streamText:async(_model,messages,signal)=>{
     providerCalls++;captured=messages
     if(mode==='startup')return new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}))
     const frame=value=>encoder.encode(`data: ${JSON.stringify(value)}\n\n`)
     if(mode==='complete')return new Response(frame({candidates:[{content:{parts:[{text:'Controlled fixture completion; not a live AI response.'}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:20,candidatesTokenCount:10}}))
     return new Response(new ReadableStream({start(controller){
      if(mode==='partial')controller.enqueue(frame({candidates:[{content:{parts:[{text:'Controlled partial fixture text; no external generation.'}]}}]}))
      signal.addEventListener('abort',()=>controller.error(signal.reason),{once:true})
     }}))
    }}),
   }
   const target=name.startsWith('@/')?resolve(root,'src',name.slice(2)):resolve(dirname(path),name)
   return load(target.endsWith('.ts')?target:target+'.ts')
  },
 })
 return exports
}
const chat=load(resolve(root,'src/app/api/chat/route.ts')),pause=load(resolve(root,'src/app/api/chat/pause/route.ts'))
const request=(path,body,origin='http://localhost:3217')=>new Request(`http://localhost:3217${path}`,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)})
const frames=text=>text.split('\n\n').filter(item=>item.startsWith('data: ')).map(item=>JSON.parse(item.slice(6)))
try{
 const id=crypto.randomUUID()
 const provider=await db.provider.upsert({where:{key:'gemini'},create:{key:'gemini',name:'Controlled integration provider',status:'OPERATIONAL'},update:{status:'OPERATIONAL'}})
 const model=await db.aIModel.create({data:{providerId:provider.id,providerModelId:`controlled-pause-${id}`,displayName:'Isolated controlled stream fixture',status:'OPERATIONAL',contextWindow:1048576,maxOutputTokens:65536,capabilities:{text:true,streaming:true}}})
 const plan=await db.subscriptionPlan.create({data:{key:`pause-fixture-${id}`,name:'Isolated pause fixture',monthlyTokenAllowance:5000000n,featureEntitlements:{features:['chat'],modelIds:[`gemini:${model.providerModelId}`]}}})
 const makeUser=prefix=>db.user.create({data:{email:`${prefix}-${id}@example.invalid`,emailVerified:new Date(),subscriptions:{create:{planId:plan.id,status:'ACTIVE',currentPeriodEndsAt:new Date(Date.now()+86400000)}}},include:{subscriptions:{include:{plan:true}}}})
 const user=await makeUser('owner'),other=await makeUser('other');currentUser=user
 for(const initialMode of ['partial','empty','large']){
  mode=initialMode
  const requestId=crypto.randomUUID(),prefix='Large input fixture; no external call.\n',question=initialMode==='large'?prefix+'x'.repeat(MAX_MESSAGE_CHARS-prefix.length):`${initialMode} fixture question. No real provider call.`
  const response=await chat.POST(request('/api/chat',{requestId,modelId:model.id,message:question,maxOutputTokens:512}))
  assert.equal(response.status,200,response.status===200?'':await response.text())
  const reader=response.body.getReader(),decoder=new TextDecoder();let text=''
  while(!text.includes(initialMode==='partial'? '"type":"delta"':'"type":"start"')){const chunk=await reader.read();assert.equal(chunk.done,false);text+=decoder.decode(chunk.value)}
  const started=frames(text).find(item=>item.type==='start')
  currentUser=other
  assert.equal((await pause.POST(request('/api/chat/pause',{requestId}))).status,409)
  assert.equal((await db.usageReservation.findUnique({where:{requestId}})).pauseRequestedAt,null)
  currentUser=user
  assert.equal((await pause.POST(request('/api/chat/pause',{requestId},'https://attacker.invalid'))).status,403)
  assert.equal((await pause.POST(request('/api/chat/pause',{requestId}))).status,200)
  while(true){const chunk=await reader.read();if(chunk.done)break;text+=decoder.decode(chunk.value)}
  const paused=frames(text).find(item=>item.type==='error')
  assert.equal(paused.error,'GENERATION_PAUSED')
  assert.equal(paused.partialSaved,initialMode==='partial')
  assert.equal(await db.usageReservation.findUnique({where:{requestId}}),null)
  const sourceId=paused.partialMessageId??started.userMessageId
  assert.ok(sourceId)
  if(initialMode==='large')assert.equal((await db.message.findUniqueOrThrow({where:{id:sourceId}})).content,question)
  mode='complete'
  const resumed=await chat.POST(request('/api/chat',{requestId:crypto.randomUUID(),modelId:model.id,conversationId:started.conversationId,continuationMessageId:sourceId,message:'',maxOutputTokens:512}))
  const resumedText=await resumed.text()
  assert.equal(resumed.status,200,resumedText)
  assert.ok(frames(resumedText).some(item=>item.type==='done'),resumedText)
  assert.ok(captured.some(item=>item.content.includes(initialMode==='partial'?'Controlled partial fixture':question)))
  assert.equal(captured.filter(item=>item.content===question).length,1)
  assert.ok(await db.message.findFirst({where:{conversationId:started.conversationId,continuationOfId:sourceId}}))
  assert.equal((await pause.POST(request('/api/chat/pause',{requestId}))).status,409)
 }
 mode='startup'
 const startupId=crypto.randomUUID(),startupQuestion='Startup pause fixture. No external generation.'
 const starting=chat.POST(request('/api/chat',{requestId:startupId,modelId:model.id,message:startupQuestion,maxOutputTokens:512}))
 for(let attempt=0;attempt<100;attempt++){
  if(await db.usageReservation.findUnique({where:{requestId:startupId}}))break
  await new Promise(resolve=>setTimeout(resolve,20))
 }
 assert.equal((await pause.POST(request('/api/chat/pause',{requestId:startupId}))).status,200)
 const startupResponse=await starting,startupBody=await startupResponse.json()
 assert.equal(startupResponse.status,409)
 assert.equal(startupBody.paused,true)
 assert.ok(startupBody.userMessageId)
 mode='complete'
 const startupResume=await chat.POST(request('/api/chat',{requestId:crypto.randomUUID(),modelId:model.id,conversationId:startupBody.conversationId,continuationMessageId:startupBody.userMessageId,message:'',maxOutputTokens:512}))
 assert.equal(startupResume.status,200)
 assert.ok(frames(await startupResume.text()).some(item=>item.type==='done'))
 assert.equal(captured.filter(item=>item.content===startupQuestion).length,1)
 const count=providerCalls
 const accepted=await chat.POST(request('/api/chat',{requestId:crypto.randomUUID(),modelId:'does-not-exist',message:'x'.repeat(MAX_MESSAGE_CHARS),maxOutputTokens:65536}))
 assert.equal(accepted.status,404)
 const oversized=await chat.POST(request('/api/chat',{requestId:crypto.randomUUID(),modelId:model.id,message:'x'.repeat(MAX_MESSAGE_CHARS+1)}))
 assert.equal(oversized.status,400)
 const impossible=await chat.POST(request('/api/chat',{requestId:crypto.randomUUID(),modelId:model.id,message:'test',maxOutputTokens:10000000000}))
 assert.equal(impossible.status,400)
 assert.equal(providerCalls,count)
 currentUser=null
 assert.equal((await pause.POST(request('/api/chat/pause',{requestId:crypto.randomUUID()}))).status,401)
 console.log('PASS: controlled production-route pause/save/resume after partial text, before first token and before upstream headers, plus full 1M-character persistence; real PostgreSQL settlement, ownership/origin/auth checks and impossible-budget rejection. No external inference calls.')
}finally{await db.$disconnect()}
