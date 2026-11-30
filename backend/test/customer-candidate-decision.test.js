import assert from 'node:assert/strict'
import test from 'node:test'
import { assertCustomerCandidateDecisionAllowed } from '../src/customer/candidate-decisions.js'

test('allows screening decisions before an interview is scheduled', () => {
  for (const nextDecision of ['SCREENING_PASSED', 'SCREENING_REJECTED', 'HOLD']) {
    assert.doesNotThrow(() => assertCustomerCandidateDecisionAllowed({
      currentDecision: null,
      applicationStatus: 'APPLIED',
      latestInterviewStatus: null,
      nextDecision,
    }))
    assert.doesNotThrow(() => assertCustomerCandidateDecisionAllowed({
      currentDecision: 'HOLD',
      applicationStatus: 'APPLIED',
      latestInterviewStatus: null,
      nextDecision,
    }))
  }
})

test('blocks screening decisions after screening has passed or an interview has started', () => {
  for (const applicationStatus of ['SCREENING', 'INTERVIEW']) {
    assert.throws(
      () => assertCustomerCandidateDecisionAllowed({
        currentDecision: 'SCREENING_PASSED',
        applicationStatus,
        latestInterviewStatus: 'SCHEDULED',
        nextDecision: 'SCREENING_REJECTED',
      }),
      { statusCode: 409 },
    )
  }
})

test('allows final shortlist or reject only after a completed interview', () => {
  for (const nextDecision of ['SHORTLIST', 'REJECT']) {
    assert.throws(
      () => assertCustomerCandidateDecisionAllowed({
        currentDecision: 'SCREENING_PASSED',
        applicationStatus: 'INTERVIEW',
        latestInterviewStatus: 'SCHEDULED',
        nextDecision,
      }),
      { statusCode: 409 },
    )
    assert.doesNotThrow(() => assertCustomerCandidateDecisionAllowed({
      currentDecision: 'SCREENING_PASSED',
      applicationStatus: 'INTERVIEW',
      latestInterviewStatus: 'COMPLETED',
      nextDecision,
    }))
  }
})

test('does not allow customers to change final decisions', () => {
  for (const currentDecision of ['SHORTLIST', 'REJECT', 'SCREENING_REJECTED']) {
    assert.throws(
      () => assertCustomerCandidateDecisionAllowed({
        currentDecision,
        applicationStatus: 'REJECTED',
        latestInterviewStatus: 'COMPLETED',
        nextDecision: 'HOLD',
      }),
      { statusCode: 409 },
    )
  }
})
