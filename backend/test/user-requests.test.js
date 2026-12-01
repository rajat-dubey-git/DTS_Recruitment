import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createUserRequest,
  listUserRequests,
  updateUserRequest,
} from '../src/user-requests/user-request.controller.js'
import { pool } from '../src/config/db.js'

function response() {
  return {
    statusCode: 200,
    body: null,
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

test('recruiters see their own requests and customer requests for actively assigned customers', async () => {
  const originalExecute = pool.execute
  const calls = []

  try {
    pool.execute = async (sql, parameters) => {
      calls.push({ sql, parameters })
      if (sql.includes('COUNT(*)')) return [[{ total: 1 }], []]
      return [[{ request_id: 1, requester_role: 'CUSTOMER' }], []]
    }

    const res = response()
    let forwardedError
    await listUserRequests(
      { query: { limit: '10', offset: '0' }, authUser: { role: 'RECRUITER', user_id: 17 } },
      res,
      (error) => { forwardedError = error },
    )

    assert.equal(forwardedError, undefined)
    assert.equal(res.body.total, 1)
    assert.match(calls[0].sql, /ur\.requester_user_id = \?/)
    assert.match(calls[0].sql, /ur\.requester_role = 'CUSTOMER'/)
    assert.match(calls[0].sql, /requirement_assignments/)
    assert.match(calls[0].sql, /assigned\.unassigned_at IS NULL/)
    assert.match(calls[1].sql, /NULL AS requester_email/)
    assert.deepEqual(calls.map((call) => call.parameters), [[17, 17], [17, 17, 10, 0]])
  } finally {
    pool.execute = originalExecute
  }
})

test('customers can only list requests they submitted', async () => {
  const originalExecute = pool.execute
  const calls = []

  try {
    pool.execute = async (sql, parameters) => {
      calls.push({ sql, parameters })
      if (sql.includes('COUNT(*)')) return [[{ total: 0 }], []]
      return [[], []]
    }

    const res = response()
    let forwardedError
    await listUserRequests(
      { query: {}, authUser: { role: 'CUSTOMER', user_id: 23 } },
      res,
      (error) => { forwardedError = error },
    )

    assert.equal(forwardedError, undefined)
    assert.match(calls[0].sql, /WHERE ur\.requester_user_id = \?/)
    assert.doesNotMatch(calls[0].sql, /requirement_assignments/)
    assert.deepEqual(calls.map((call) => call.parameters), [[23], [23, 10, 0]])
  } finally {
    pool.execute = originalExecute
  }
})

test('admins can list requests from every role', async () => {
  const originalExecute = pool.execute
  const calls = []

  try {
    pool.execute = async (sql, parameters) => {
      calls.push({ sql, parameters })
      if (sql.includes('COUNT(*)')) return [[{ total: 3 }], []]
      return [[
        { request_id: 1, requester_role: 'CUSTOMER' },
        { request_id: 2, requester_role: 'RECRUITER' },
        { request_id: 3, requester_role: 'CANDIDATE' },
      ], []]
    }

    const res = response()
    let forwardedError
    await listUserRequests(
      { query: {}, authUser: { role: 'ADMIN', user_id: 2 } },
      res,
      (error) => { forwardedError = error },
    )

    assert.equal(forwardedError, undefined)
    assert.equal(res.body.total, 3)
    assert.doesNotMatch(calls[0].sql, /WHERE ur\./)
    assert.match(calls[1].sql, /ur\.requester_email AS requester_email/)
    assert.deepEqual(calls.map((call) => call.parameters), [[], [10, 0]])
  } finally {
    pool.execute = originalExecute
  }
})

test('customer request creation links only to the customer’s own requirement', async () => {
  const originalExecute = pool.execute
  const calls = []

  try {
    pool.execute = async (sql, parameters) => {
      calls.push({ sql, parameters })
      if (sql.includes('FROM customer_contacts')) return [[{ customer_id: 8 }], []]
      if (sql.includes('FROM job_requirements r')) return [[{ customer_id: 8 }], []]
      if (sql.includes('INSERT INTO user_requests')) return [{ insertId: 31 }, []]
      assert.fail(`Unexpected query: ${sql}`)
    }

    const res = response()
    let forwardedError
    await createUserRequest(
      {
        authUser: { user_id: 23, role: 'CUSTOMER', full_name: 'Customer User', email: 'customer@example.com' },
        body: {
          requestType: 'HEADCOUNT_INCREASE',
          subject: 'Increase the role headcount',
          description: 'Please increase the headcount from two to four.',
          requirementId: 42,
        },
      },
      res,
      (error) => { forwardedError = error },
    )

    assert.equal(forwardedError, undefined)
    assert.equal(res.statusCode, 201)
    assert.equal(res.body.requestId, 31)
    assert.deepEqual(calls[1].parameters, [42, 8])
    assert.deepEqual(calls[2].parameters, [
      23,
      'CUSTOMER',
      'Customer User',
      'customer@example.com',
      8,
      42,
      'HEADCOUNT_INCREASE',
      'Increase the role headcount',
      'Please increase the headcount from two to four.',
    ])
  } finally {
    pool.execute = originalExecute
  }
})

test('admins cannot submit user requests', async () => {
  const originalExecute = pool.execute

  try {
    pool.execute = async () => assert.fail('Admin request submission must not reach the database.')
    const res = response()
    let forwardedError
    await createUserRequest(
      {
        authUser: { user_id: 2, role: 'ADMIN', full_name: 'Admin User', email: 'admin@example.com' },
        body: {
          requestType: 'GENERAL',
          subject: 'Admin request',
          description: 'This submission should be rejected.',
        },
      },
      res,
      (error) => { forwardedError = error },
    )

    assert.equal(forwardedError?.statusCode, 403)
    assert.match(forwardedError?.message ?? '', /Only customers, recruiters, and candidates/)
  } finally {
    pool.execute = originalExecute
  }
})

test('admin can update request status and provide a response', async () => {
  const originalExecute = pool.execute
  const calls = []

  try {
    pool.execute = async (sql, parameters) => {
      calls.push({ sql, parameters })
      if (sql.includes('FROM user_requests')) {
        return [[{ request_id: 31, status: 'OPEN', admin_response: null, responded_by: null }], []]
      }
      if (sql.includes('UPDATE user_requests')) return [{ affectedRows: 1 }, []]
      assert.fail(`Unexpected query: ${sql}`)
    }

    const res = response()
    let forwardedError
    await updateUserRequest(
      {
        params: { requestId: '31' },
        body: { status: 'IN_PROGRESS', adminResponse: 'We are reviewing this request.' },
        authUser: { user_id: 2 },
      },
      res,
      (error) => { forwardedError = error },
    )

    assert.equal(forwardedError, undefined)
    assert.equal(res.body.request.status, 'IN_PROGRESS')
    assert.equal(res.body.request.admin_response, 'We are reviewing this request.')
    assert.deepEqual(calls[1].parameters, ['IN_PROGRESS', 'We are reviewing this request.', 1, 2, 1, 31])
  } finally {
    pool.execute = originalExecute
  }
})
