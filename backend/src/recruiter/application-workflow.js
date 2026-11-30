function httpError(statusCode, message) {
  return Object.assign(new Error(message), { statusCode })
}

export function assertInterviewSchedulingAllowed({
  applicationStatus,
  latestCustomerDecision,
  latestInterviewStatus,
}) {
  if (!['SCREENING', 'INTERVIEW'].includes(applicationStatus)
    || latestCustomerDecision !== 'SCREENING_PASSED') {
    throw httpError(409, 'The customer must pass screening before an interview can be scheduled.')
  }
  if (latestInterviewStatus === 'SCHEDULED') {
    throw httpError(409, 'Complete or cancel the current scheduled interview before scheduling another.')
  }
}
