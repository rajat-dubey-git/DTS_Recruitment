function httpError(statusCode, message) {
  return Object.assign(new Error(message), { statusCode })
}

export function assertCustomerCandidateDecisionAllowed({
  currentDecision,
  applicationStatus,
  latestInterviewStatus,
  nextDecision,
}) {
  if (['SHORTLIST', 'REJECT', 'SCREENING_REJECTED'].includes(currentDecision)) {
    throw httpError(409, 'This customer decision is final and cannot be changed.')
  }

  if (['SCREENING_PASSED', 'SCREENING_REJECTED', 'HOLD'].includes(nextDecision)) {
    if (applicationStatus !== 'APPLIED' || currentDecision === 'SCREENING_PASSED') {
      throw httpError(409, 'Screening decisions are only available before the recruiter schedules an interview.')
    }
    return
  }

  if (['SHORTLIST', 'REJECT'].includes(nextDecision)) {
    if (applicationStatus !== 'INTERVIEW' || latestInterviewStatus !== 'COMPLETED') {
      throw httpError(409, 'Shortlist or reject decisions are available after a completed interview.')
    }
    return
  }

  throw httpError(400, 'Select a valid customer decision.')
}
