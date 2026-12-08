import test from 'node:test'
import assert from 'node:assert/strict'
import { auditCitationReferences } from '../src/lib/research-citations.ts'

test('citation audit links only references backed by retrieved source IDs', () => {
  assert.deepEqual(
    auditCitationReferences('Evidence [2] agrees with [1]; unknown [9]. Repeated [2].', [{ id: 1 }, { id: 2 }, { id: 3 }]),
    { linkedReferences: [1, 2], unknownReferences: [9], uncitedSources: [3] },
  )
})

test('citation audit handles empty reports, malformed labels, and duplicate source IDs safely', () => {
  assert.deepEqual(auditCitationReferences('', []), {
    linkedReferences: [], unknownReferences: [], uncitedSources: [],
  })
  assert.deepEqual(auditCitationReferences('[0] [-1] [1.5] [abc] [1]', [{ id: 1 }, { id: 1 }]), {
    linkedReferences: [1], unknownReferences: [], uncitedSources: [],
  })
})
