import assert from 'node:assert/strict'
import test from 'node:test'
import { assertInterviewSchedulingAllowed } from '../src/recruiter/application-workflow.js'

test('allows scheduling only after the customer passes screening', () => {
  assert.doesNotThrow(() => assertInterviewSchedulingAllowed({
    applicationStatus: 'SCREENING',
    latestCustomerDecision: 'SCREENING_PASSED',
    latestInterviewStatus: null,
  }))
  assert.throws(
    () => assertInterviewSchedulingAllowed({
      applicationStatus: 'APPLIED',
      latestCustomerDecision: null,
      latestInterviewStatus: null,
    }),
    { statusCode: 409 },
  )
})

test('prevents overlapping interviews and permits a later interview round', () => {
  assert.throws(
    () => assertInterviewSchedulingAllowed({
      applicationStatus: 'INTERVIEW',
      latestCustomerDecision: 'SCREENING_PASSED',
      latestInterviewStatus: 'SCHEDULED',
    }),
    { statusCode: 409 },
  )
  assert.doesNotThrow(() => assertInterviewSchedulingAllowed({
    applicationStatus: 'INTERVIEW',
    latestCustomerDecision: 'SCREENING_PASSED',
    latestInterviewStatus: 'COMPLETED',
  }))
})
