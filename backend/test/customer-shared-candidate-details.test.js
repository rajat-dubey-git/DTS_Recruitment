import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getCustomerSharedCandidateDetails,
  getCustomerSharedCandidates,
} from '../src/customer/customer.controller.js'
import { pool } from '../src/config/db.js'

function response() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    set(name, value) {
      this.headers[name] = value
      return this
    },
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

test('lists shared candidates for an active customer even if the original recipient contact was deactivated', async () => {
  const originalExecute = pool.execute
  const candidate = { share_id: 44, requirement_id: 12, candidate_name: 'Alex Example' }
  let listQuery = ''

  try {
    pool.execute = async (sql) => {
      if (sql.includes('SELECT customer_id FROM customer_contacts')) return [[{ customer_id: 8 }], []]
      if (sql.includes('FROM resume_shares rs')) {
        listQuery = sql
        return [[candidate], []]
      }
      assert.fail(`Unexpected query: ${sql}`)
    }

    const res = response()
    await getCustomerSharedCandidates(
      { authUser: { role: 'CUSTOMER', user_id: 7 } },
      res,
      assert.fail,
    )

    assert.deepEqual(res.body.candidates, [candidate])
    assert.equal(res.headers['Cache-Control'], 'no-store')
    assert.match(listQuery, /agreement\.customer_id = \?/)
    assert.match(listQuery, /JOIN agreements agreement/)
    assert.doesNotMatch(listQuery, /JOIN customer_contacts cc/)
  } finally {
    pool.execute = originalExecute
  }
})

test('returns full candidate details only for the customer’s active unexpired share', async () => {
  const originalExecute = pool.execute
  const queries = []
  const candidate = { candidate_id: 25, first_name: 'Alex', email: 'alex@example.test' }

  try {
    pool.execute = async (sql, params) => {
      queries.push({ sql, params })
      if (sql.includes('FROM customer_contacts') && sql.includes('SELECT customer_id')) return [[{ customer_id: 8 }], []]
      if (sql.includes('FROM resume_shares rs')) return [[candidate], []]
      if (sql.includes('FROM candidate_education')) return [[{ education_id: 1 }], []]
      if (sql.includes('FROM candidate_experience')) return [[{ experience_id: 2 }], []]
      if (sql.includes('FROM candidate_skills')) return [[{ skill_id: 3 }], []]
      assert.fail(`Unexpected query: ${sql}`)
    }

    const res = response()
    let forwardedError
    await getCustomerSharedCandidateDetails(
      { params: { shareId: '44' }, authUser: { role: 'CUSTOMER', user_id: 7 } },
      res,
      (error) => { forwardedError = error },
    )

    assert.equal(forwardedError, undefined)
    assert.equal(res.statusCode, 200)
    assert.equal(res.body.candidate, candidate)
    assert.equal(res.body.education.length, 1)
    assert.equal(res.body.experience.length, 1)
    assert.equal(res.body.skills.length, 1)
    assert.deepEqual(queries[1].params, [44, 8])
    assert.match(queries[1].sql, /rs\.access_expires_at > CURRENT_TIMESTAMP/)
    assert.match(queries[1].sql, /rs\.status IN \('SHARED', 'VIEWED'\)/)
    assert.match(queries[1].sql, /agreement\.customer_id = \?/)
    assert.match(queries[1].sql, /INNER JOIN agreements agreement/)
    assert.doesNotMatch(queries[1].sql, /customer_contacts cc/)
  } finally {
    pool.execute = originalExecute
  }
})

test('does not return candidate profile records when the share is unavailable', async () => {
  const originalExecute = pool.execute
  let detailQueries = 0

  try {
    pool.execute = async (sql) => {
      if (sql.includes('FROM customer_contacts') && sql.includes('SELECT customer_id')) return [[{ customer_id: 8 }], []]
      if (sql.includes('FROM resume_shares rs')) return [[], []]
      detailQueries += 1
      return [[], []]
    }

    const res = response()
    await getCustomerSharedCandidateDetails(
      { params: { shareId: '44' }, authUser: { role: 'CUSTOMER', user_id: 7 } },
      res,
      assert.fail,
    )

    assert.equal(res.statusCode, 404)
    assert.equal(detailQueries, 0)
  } finally {
    pool.execute = originalExecute
  }
})
