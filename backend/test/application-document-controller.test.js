import assert from 'node:assert/strict'
import test from 'node:test'
import { pool } from '../src/config/db.js'
import {
  getCandidateDocumentRequest,
  listRecruiterDocumentRequests,
} from '../src/documents/application-document.controller.js'

function responseRecorder() {
  return {
    statusCode: 200,
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
  }
}

test('candidate cannot read another candidate document request', async () => {
  const originalExecute = pool.execute
  let queriedUserId
  try {
    pool.execute = async (_sql, params) => {
      queriedUserId = params[1]
      return [[], []]
    }
    let forwardedError
    await getCandidateDocumentRequest({
      params: { requestId: '4' },
      authUser: { user_id: 12, role: 'CANDIDATE' },
    }, responseRecorder(), (error) => { forwardedError = error })

    assert.equal(queriedUserId, 12)
    assert.equal(forwardedError.statusCode, 404)
  } finally {
    pool.execute = originalExecute
  }
})

test('candidate cannot read or upload a request for a non-shortlisted application', async () => {
  const originalExecute = pool.execute
  try {
    pool.execute = async () => [[{
      request_id: 4,
      application_id: 5,
      request_status: 'OPEN',
      application_status: 'APPLIED',
    }], []]
    let forwardedError
    await getCandidateDocumentRequest({
      params: { requestId: '4' },
      authUser: { user_id: 12, role: 'CANDIDATE' },
    }, responseRecorder(), (error) => { forwardedError = error })

    assert.equal(forwardedError.statusCode, 403)
  } finally {
    pool.execute = originalExecute
  }
})

test('candidate role cannot read recruiter document request workspaces', async () => {
  const res = responseRecorder()
  let forwardedError
  await listRecruiterDocumentRequests({
    params: { applicationId: '5' },
    authUser: { user_id: 12, role: 'CANDIDATE' },
  }, res, (error) => { forwardedError = error })

  assert.equal(forwardedError.statusCode, 403)
})
