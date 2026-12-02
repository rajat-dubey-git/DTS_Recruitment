const eligibleStatuses = new Set(['SHORTLISTED', 'SELECTED'])

function httpError(statusCode, message) {
  return Object.assign(new Error(message), { statusCode })
}

export function assertApplicationDocumentStatus(status, statusCode = 409) {
  if (!eligibleStatuses.has(status)) {
    throw httpError(statusCode, 'Documents are available only for shortlisted or selected applications.')
  }
}

export function recruiterDocumentScope(user) {
  if (user.role === 'ADMIN') return { sql: '1 = 1', values: [] }
  if (user.role !== 'RECRUITER') throw httpError(403, 'Recruiter or Admin access required.')
  return {
    sql: `(a.recruiter_id = ? OR EXISTS (
      SELECT 1 FROM requirement_assignments ra
      WHERE ra.requirement_id = a.requirement_id
        AND ra.recruiter_id = ? AND ra.unassigned_at IS NULL
    ))`,
    values: [user.user_id, user.user_id],
  }
}
