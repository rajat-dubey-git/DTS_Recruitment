import assert from 'node:assert/strict'
import test from 'node:test'
import { shouldMarkRequirementFilled } from '../src/customer/requirement-capacity.js'

test('marks an open requirement filled once shortlisted candidates meet headcount', () => {
  assert.equal(shouldMarkRequirementFilled('OPEN', 3, 2), false)
  assert.equal(shouldMarkRequirementFilled('OPEN', 3, 3), true)
  assert.equal(shouldMarkRequirementFilled('OPEN', 3, 4), true)
})

test('does not fill a non-open requirement or accept invalid counts', () => {
  assert.equal(shouldMarkRequirementFilled('FILLED', 3, 3), false)
  assert.equal(shouldMarkRequirementFilled('OPEN', 0, 3), false)
  assert.equal(shouldMarkRequirementFilled('OPEN', 3, Number.NaN), false)
})
