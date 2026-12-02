import assert from 'node:assert/strict'
import test from 'node:test'
import { pool } from '../src/config/db.js'
import {
  downloadCandidateApplicationDocument,
  downloadCustomerSharedDocument,
  getCandidateDocumentRequest,
  listCustomerDocumentShares,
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

test('candidate document download is scoped to the signed-in candidate and shortlisted request', async () => {
  const originalExecute = pool.execute
  const calls = []
  try {
    pool.execute = async (sql, params) => {
      calls.push({ sql, params })
      if (calls.length === 1) return [[{
        request_id: 4,
        application_id: 5,
        request_status: 'OPEN',
        application_status: 'SHORTLISTED',
      }], []]
      return [[], []]
    }
    let forwardedError
    await downloadCandidateApplicationDocument({
      params: { requestId: '4', itemId: '9' },
      authUser: { user_id: 12, role: 'CANDIDATE' },
    }, responseRecorder(), (error) => { forwardedError = error })

    assert.equal(calls[0].params[1], 12)
    assert.deepEqual(calls[1].params, [9, 4])
    assert.equal(forwardedError.statusCode, 404)
  } finally {
    pool.execute = originalExecute
  }
})

test('customer shared-document listing scopes visibility to active contacts at the same customer', async () => {
  const originalExecute = pool.execute
  let query
  let params
  try {
    pool.execute = async (sql, queryParams) => {
      query = sql
      params = queryParams
      return [[], []]
    }
    let forwardedError
    await listCustomerDocumentShares({
      authUser: { user_id: 22, role: 'CUSTOMER' },
    }, responseRecorder(), (error) => { forwardedError = error })

    assert.equal(forwardedError, undefined)
    assert.deepEqual(params, ['CUSTOMER', 22])
    assert.match(query, /viewer_contact\.customer_id = agreement\.customer_id/)
    assert.match(query, /viewer_contact\.status = 'ACTIVE'/)
    assert.match(query, /viewer\.status = 'ACTIVE'/)
  } finally {
    pool.execute = originalExecute
  }
})

test('customer shared-document download uses the same company-wide active-contact authorization', async () => {
  const originalExecute = pool.execute
  let query
  let params
  try {
    pool.execute = async (sql, queryParams) => {
      query = sql
      params = queryParams
      return [[], []]
    }
    let forwardedError
    await downloadCustomerSharedDocument({
      params: { shareId: '44' },
      authUser: { user_id: 22, role: 'CUSTOMER' },
    }, responseRecorder(), (error) => { forwardedError = error })

    assert.deepEqual(params, [44, 'CUSTOMER', 22])
    assert.match(query, /viewer_contact\.customer_id = agreement\.customer_id/)
    assert.match(query, /viewer_contact\.status = 'ACTIVE'/)
    assert.match(query, /viewer\.status = 'ACTIVE'/)
    assert.equal(forwardedError.statusCode, 404)
  } finally {
    pool.execute = originalExecute
  }
})
