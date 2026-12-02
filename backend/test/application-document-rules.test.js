import assert from 'node:assert/strict'
import test from 'node:test'
import {
  assertApplicationDocumentStatus,
  recruiterDocumentScope,
} from '../src/documents/application-document.rules.js'

test('allows document requests and uploads only for shortlisted or selected applications', () => {
  assert.doesNotThrow(() => assertApplicationDocumentStatus('SHORTLISTED'))
  assert.doesNotThrow(() => assertApplicationDocumentStatus('SELECTED'))
  for (const status of ['APPLIED', 'SCREENING', 'INTERVIEW', 'REJECTED', 'WITHDRAWN']) {
    assert.throws(() => assertApplicationDocumentStatus(status), { statusCode: 409 })
  }
})

test('limits recruiter access to assigned application scope and rejects other roles', () => {
  const recruiterScope = recruiterDocumentScope({ role: 'RECRUITER', user_id: 7 })
  assert.match(recruiterScope.sql, /requirement_assignments/)
  assert.deepEqual(recruiterScope.values, [7, 7])
  assert.deepEqual(recruiterDocumentScope({ role: 'ADMIN', user_id: 1 }), { sql: '1 = 1', values: [] })
  assert.throws(
    () => recruiterDocumentScope({ role: 'CANDIDATE', user_id: 22 }),
    { statusCode: 403 },
  )
})
