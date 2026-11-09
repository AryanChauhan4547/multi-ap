import test from 'node:test'
import assert from 'node:assert/strict'
import { watchGenerationPause, requestGenerationPause } from '../src/lib/pause-generation.ts'

test('pause flag targets only the authenticated user active request',async()=>{
 let query
 assert.equal(await requestGenerationPause({usageReservation:{updateMany:async value=>{query=value;return{count:1}}}},'owner','request'),true)
 assert.equal(query.where.userId,'owner')
 assert.equal(query.where.requestId,'request')
 assert.ok(query.where.expiresAt.gt instanceof Date)
})
test('pause watcher aborts generation and ignores late results after settlement',async()=>{
 const controller=new AbortController(),watcher=watchGenerationPause(async()=>true,controller)
 await watcher.check();watcher.stop()
 assert.equal(controller.signal.reason.message,'GENERATION_PAUSED')
 let resolve
 const other=new AbortController(),pending=watchGenerationPause(()=>new Promise(done=>{resolve=done}),other)
 const checked=pending.check();pending.stop();resolve(true);await checked
 assert.equal(other.signal.aborted,false)
})
test('pause watcher fails closed if generation state cannot be read',async()=>{
 const controller=new AbortController(),watcher=watchGenerationPause(async()=>{throw new Error('DB unavailable')},controller)
 await watcher.check();watcher.stop()
 assert.equal(controller.signal.reason.message,'GENERATION_STATE_UNAVAILABLE')
})
