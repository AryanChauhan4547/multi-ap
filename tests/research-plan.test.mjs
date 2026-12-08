import test from 'node:test'
import assert from 'node:assert/strict'
import { getResearchPlanLimit, normalizeResearchPlan } from '../src/lib/research-plan.ts'

test('normalizes, de-duplicates, and bounds user subtopics by research depth', () => {
  assert.deepEqual(
    normalizeResearchPlan(['  Scope  ', '', 'Evidence', 'Scope', 'Limits'], 3),
    ['Scope', 'Evidence', 'Limits'],
  )
})

test('empty plans stay empty so the research route can generate objectives', () => {
  assert.deepEqual(normalizeResearchPlan(undefined, 4), [])
  assert.deepEqual(normalizeResearchPlan(['  '], 4), [])
})

test('research plan caps fit within each depth search budget after the main question', () => {
  assert.deepEqual(
    ['quick', 'standard', 'deep', 'exhaustive'].map(getResearchPlanLimit),
    [1, 2, 3, 5],
  )
})
