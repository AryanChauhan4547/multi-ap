import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { randomUUID } from 'node:crypto'
import ts from 'typescript'
import { PrismaPg } from '@prisma/adapter-pg'
import * as generated from '../src/generated/prisma/client.ts'

const url = process.env.DATABASE_URL
if (!url || new URL(url).pathname !== '/omniai_development') throw new Error('Local development database required')
const root = fileURLToPath(new URL('../', import.meta.url)), cache = new Map()
function load(path) {
 if(cache.has(path)) return cache.get(path)
 const exports={};cache.set(path,exports)
 runInNewContext(ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{
  exports,process,Buffer,TextEncoder,TextDecoder,Date,console,
  require(name){if(name==='server-only')return{};if(name==='@/generated/prisma/client')return generated;const target=name.startsWith('@/')?resolve(root,'src',name.slice(2)):resolve(dirname(path),name);return load(target.endsWith('.ts')?target:target+'.ts')},
 })
 return exports
}
const {reserveChatRequest,ConversationNotFoundError,ConversationBusyError,DuplicateRequestError,EntitlementError}=load(resolve(root,'src/lib/usage-quota.ts'))
const db=new generated.PrismaClient({adapter:new PrismaPg({connectionString:url})})
const fixtureId=randomUUID()
let account,conversation
try{
 const model=await db.aIModel.findFirstOrThrow({where:{provider:{key:'gemini'},providerModelId:'gemini-3.5-flash'}})
 const plan=await db.subscriptionPlan.create({data:{key:`continuation-fixture-${fixtureId}`,name:'Database-only continuation fixture',monthlyTokenAllowance:1000000n,featureEntitlements:{features:['chat'],modelIds:[`gemini:${model.providerModelId}`]}}})
 account=await db.user.create({data:{email:`${fixtureId}@example.invalid`,emailVerified:new Date(),subscriptions:{create:{planId:plan.id,status:'ACTIVE',currentPeriodEndsAt:new Date(Date.now()+86400000)}}},include:{subscriptions:{include:{plan:true}}}})
 conversation=await db.conversation.create({data:{userId:account.id,title:'Database-only fixture: no model generation'}})
 await db.message.create({data:{conversationId:conversation.id,role:'USER',content:'Fixture question; no provider call.',createdAt:new Date(Date.now()-2000)}})
 const partial=await db.message.create({data:{conversationId:conversation.id,role:'ASSISTANT',modelId:model.id,content:'Fixture partial text for database validation, not an AI-generated response.',isComplete:false,createdAt:new Date(Date.now()-1000)}})
 const input={user:account,modelId:model.id,modelKey:`gemini:${model.providerModelId}`,prompt:'',conversationId:conversation.id,continuationMessageId:partial.id,maxOutputTokens:8192}
 const requestId=randomUUID()
 const result=await reserveChatRequest(db,{...input,requestId})
 assert.ok(result.history.some(item=>item.content===partial.content))
 assert.equal(result.maxOutputTokens,8192)
 const reservation=await db.usageReservation.findUniqueOrThrow({where:{requestId}})
 assert.ok(reservation.reservedUnits>=8192n)
 assert.equal((await db.message.findUniqueOrThrow({where:{id:reservation.userMessageId}})).continuationOfId,partial.id)
 await assert.rejects(reserveChatRequest(db,{...input,requestId}),DuplicateRequestError)
 await assert.rejects(reserveChatRequest(db,{...input,requestId:randomUUID()}),ConversationBusyError)
 await db.usageReservation.delete({where:{requestId}}) // This fixture never dispatches inference.
 const retryId=randomUUID()
 const retried=await reserveChatRequest(db,{...input,requestId:retryId})
 assert.equal(retried.history.filter(item=>item.content===partial.content).length,1)
 await db.usageReservation.delete({where:{requestId:retryId}})
 const other=await db.user.create({data:{email:`other-${fixtureId}@example.invalid`,emailVerified:new Date(),subscriptions:{create:{planId:plan.id,status:'ACTIVE',currentPeriodEndsAt:new Date(Date.now()+86400000)}}},include:{subscriptions:{include:{plan:true}}}})
 await assert.rejects(reserveChatRequest(db,{...input,user:other,requestId:randomUUID()}),ConversationNotFoundError)
 await db.message.create({data:{conversationId:conversation.id,role:'ASSISTANT',modelId:model.id,content:'Completed database fixture; no provider generation.',isComplete:true}})
 await assert.rejects(reserveChatRequest(db,{...input,requestId:randomUUID()}),EntitlementError)
 assert.equal((await db.message.findUniqueOrThrow({where:{id:partial.id}})).isComplete,false)
 console.log('PASS: real PostgreSQL continuation link/history/quota reservation, failed-attempt retry, overlap/idempotency, foreign-account and stale-source rejection. No provider calls or fabricated inference usage.')
}finally{
 if(account&&conversation)await db.usageReservation.deleteMany({where:{userId:account.id,conversationId:conversation.id}})
 await db.$disconnect()
}
