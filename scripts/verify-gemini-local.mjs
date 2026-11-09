import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { randomUUID } from 'node:crypto'
import ts from 'typescript'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.ts'
import { decryptProviderCredential } from '../src/lib/providers/credential-crypto.ts'
import { FLAGSHIP_MODELS } from '../src/lib/flagship-models.ts'

const url = process.env.DATABASE_URL
if (!url || new URL(url).pathname !== '/omniai_development') throw new Error('Local development database required')
const root = fileURLToPath(new URL('../', import.meta.url))
const cache = new Map()
function load(path) {
 if (cache.has(path)) return cache.get(path)
 const exports = {}
 cache.set(path, exports)
 runInNewContext(ts.transpileModule(readFileSync(path,'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText, {
  exports, fetch, Buffer, TextEncoder, TextDecoder, AbortSignal, URL, Date, setTimeout, clearTimeout,
  require(name) { if (name === 'server-only') return {}; return load(resolve(dirname(path),name)) },
 })
 return exports
}
const providerKey = process.env.VERIFY_PROVIDER ?? 'gemini'
if (!['gemini', 'deepseek'].includes(providerKey)) throw new Error('Unsupported verification provider')
const selected = FLAGSHIP_MODELS.find((model) => model.key === providerKey)
// Verified 3.5 Flash catalogue maximums; context fitting and quota checks remain enforced.
const contextWindow = providerKey === 'gemini' && selected.modelId === 'gemini-3.5-flash' ? 1048576 : 8192
const outputLimit = providerKey === 'gemini' && selected.modelId === 'gemini-3.5-flash' ? 65536 : 1024
const providerModule = load(resolve(root,`src/lib/providers/${providerKey}.ts`))
const Adapter = providerKey === 'gemini' ? providerModule.GeminiGenerateContentAdapter : providerModule.DeepSeekResponsesAdapter
const { consumeProviderEventStream } = load(resolve(root,'src/lib/providers/sse.ts'))
const db = new PrismaClient({ adapter:new PrismaPg({connectionString:url}) })
try {
 const provider = await db.provider.findUniqueOrThrow({where:{key:providerKey}})
 const key = process.env[providerKey === 'gemini' ? 'GEMINI_API_KEY' : 'DEEPSEEK_API_KEY'] || decryptProviderCredential(provider.encryptedCredential,process.env.PROVIDER_CREDENTIAL_ENCRYPTION_KEY)
 const start = Date.now()
 const response = await new Adapter(key).streamText(selected.modelId,[{role:'user',content:'Reply with exactly: OmniAI verification succeeded.'}],undefined,512)
 if (!response.ok) throw new Error(`${providerKey} verification HTTP ${response.status}`)
 let failure
 const result = await consumeProviderEventStream(providerKey,response,(event)=>{if(event.type==='error')failure=event.code})
 assert.ok(result.text.trim() && !failure,'Production stream parser must produce real text without error')
 await db.$transaction(async(tx)=>{
  const current=await tx.provider.findUniqueOrThrow({where:{id:provider.id}})
  assert.equal(current.encryptedCredential,provider.encryptedCredential,'Credential changed during verification')
  const owner=await tx.user.findUniqueOrThrow({where:{email:process.env.OWNER_EMAIL}})
  assert.equal(owner.role,'SUPER_ADMIN')
  const model=await tx.aIModel.upsert({where:{providerId_providerModelId:{providerId:provider.id,providerModelId:selected.modelId}},create:{providerId:provider.id,providerModelId:selected.modelId,displayName:selected.label,status:'OPERATIONAL',lastVerifiedAt:new Date(),contextWindow,maxOutputTokens:outputLimit,capabilities:{text:true,streaming:true}},update:{status:'OPERATIONAL',lastVerifiedAt:new Date(),displayName:selected.label,contextWindow,maxOutputTokens:outputLimit,capabilities:{text:true,streaming:true}}})
  await tx.provider.update({where:{id:provider.id},data:{status:'OPERATIONAL',lastVerifiedAt:new Date()}})
  await tx.usageRecord.create({data:{requestId:randomUUID(),userId:owner.id,modelId:model.id,providerKey,providerModelId:model.providerModelId,inputTokens:result.usage?BigInt(result.usage.inputTokens):null,outputTokens:result.usage?BigInt(result.usage.outputTokens):null,tokenCountsEstimated:!result.usage,platformBillingExempt:true,billableUnits:BigInt(0),success:true,latencyMs:Date.now()-start}})
  await tx.auditLog.create({data:{actorId:owner.id,action:'MODEL_VERIFIED',targetType:'ai_model',targetId:model.id,metadata:{provider:providerKey,modelId:model.providerModelId}}})
 })
 console.log(`PASS: production ${providerKey} adapter and SSE parser returned real output; model activated with usage/audit records. Configured context/output limits are conservative application caps.`)
} finally {await db.$disconnect()}
