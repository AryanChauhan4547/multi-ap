import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildDeterministicBriefingPack,
  isNearIdenticalQuestion,
  QUESTION_INTEL_MODES,
} from '../src/lib/research-question-intel.ts'

test('isNearIdenticalQuestion detects identical and lightly paraphrased questions', () => {
  assert.equal(isNearIdenticalQuestion('Quantum computing impact on RSA', 'Quantum computing impact on RSA.'), true)
  assert.equal(
    isNearIdenticalQuestion(
      'Impact of quantum computing on RSA encryption',
      'What is the impact of quantum computing on RSA encryption?',
    ),
    true,
  )
  assert.equal(
    isNearIdenticalQuestion(
      'Artificial intelligence',
      'How are generative AI systems transforming enterprise workflows, and what measurable productivity benefits and risks have been reported since 2022?',
    ),
    false,
  )
})

test('all 12 Question Intelligence modes produce structured non-identical briefing packs', () => {
  assert.equal(QUESTION_INTEL_MODES.length, 12)
  for (const mode of QUESTION_INTEL_MODES) {
    const pack = buildDeterministicBriefingPack('Artificial intelligence in healthcare', mode.id)
    assert.equal(pack.mode, mode.id)
    assert.equal(pack.provenance, 'deterministic')
    assert.equal(pack.meaningfulDifference, true, `Mode ${mode.id} should produce a meaningful improvement`)
    assert.ok(pack.subQuestions.length >= 4 && pack.subQuestions.length <= 8)
    assert.ok(pack.objectives.length >= 4)
    assert.ok(pack.recommendedSources.length >= 2)
    assert.ok(pack.scopeSuggestions.length >= 2)
    assert.ok(pack.alternativeAngles.length >= 2)
  }
})
