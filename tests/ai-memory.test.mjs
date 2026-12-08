import assert from 'node:assert/strict'
import test from 'node:test'
import {
  addUserMemory,
  deleteUserMemory,
  maybeExtractAndSaveMemory,
  readUserMemoryStore,
  retrieveRelevantMemories,
  setMemoryEnabled,
  updateUserMemory,
} from '../src/lib/ai-memory.ts'

function createMockDb() {
  const kv = new Map()
  return {
    systemSetting: {
      async findUnique({ where }) {
        return kv.has(where.key) ? { value: kv.get(where.key) } : null
      },
      async upsert({ where, create, update }) {
        kv.set(where.key, kv.has(where.key) ? update.value : create.value)
        return { value: kv.get(where.key) }
      },
    },
  }
}

test('Long-Term AI Memory full lifecycle: enable, extract, retrieve across turns, edit, delete, and isolate per user', async () => {
  const db = createMockDb()
  const userA = 'user-a'
  const userB = 'user-b'

  // 1. Disabled by default
  assert.equal((await maybeExtractAndSaveMemory(db, userA, 'Remember that my favorite color is Cobalt Blue.')), false)

  // 2. Enable memory for User A
  await setMemoryEnabled(db, userA, true)
  const saved = await maybeExtractAndSaveMemory(db, userA, 'Remember that my favorite color is Cobalt Blue.')
  assert.equal(saved, true)

  // Sensitive values are never auto-saved
  assert.equal(await maybeExtractAndSaveMemory(db, userA, 'Remember that my API key is sk-secret-12345.'), false)

  // 3. Retrieve in a separate conversation
  const retrievedA = await retrieveRelevantMemories(db, userA, 'What color should we use for the banner?')
  assert.equal(retrievedA.length, 1)
  assert.match(retrievedA[0].content, /Cobalt Blue/)

  // 4. User B isolation
  await setMemoryEnabled(db, userB, true)
  const retrievedB = await retrieveRelevantMemories(db, userB, 'What is my favorite color?')
  assert.equal(retrievedB.length, 0)

  // 5. Edit memory
  const memId = retrievedA[0].id
  await updateUserMemory(db, userA, memId, 'My favorite color is Emerald Green.', 'preference')
  const updatedA = await retrieveRelevantMemories(db, userA, 'What color do I prefer?')
  assert.match(updatedA[0].content, /Emerald Green/)

  // 6. Delete memory
  await deleteUserMemory(db, userA, memId)
  const afterDelete = await readUserMemoryStore(db, userA)
  assert.equal(afterDelete.items.length, 0)
  const retrievedAfterDelete = await retrieveRelevantMemories(db, userA, 'What color do I prefer?')
  assert.equal(retrievedAfterDelete.length, 0)
})
