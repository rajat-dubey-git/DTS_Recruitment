import assert from 'node:assert/strict'
import test from 'node:test'
import { getRecruiterApplicationDetails } from '../src/recruiter/recruiter.controller.js'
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

test('returns application status history only for an assigned recruiter', async () => {
  const originalExecute = pool.execute
  const application = {
    application_id: 51,
    application_number: 'APP-51',
    status: 'SELECTED',
    applied_at: '2026-04-04 09:00:00',
    requirement_id: 12,
    candidate_id: 8,
    candidate_name: 'Alex Example',
    requirement_number: 'REQ-12',
    job_title: 'Engineer',
    company_name: 'Example Customer',
  }
  const history = [{
    history_id: 1,
    old_status: 'SHORTLISTED',
    new_status: 'SELECTED',
    change_reason: 'Selected after review.',
    changed_at: '2026-04-05 09:00:00',
    changed_by_name: 'Recruiter',
  }]
  const queries = []

  try {
    pool.execute = async (sql, params) => {
      queries.push({ sql, params })
      if (sql.includes('FROM applications a')) return [[application], []]
      if (sql.includes('FROM application_status_history history')) return [history, []]
      assert.fail(`Unexpected query: ${sql}`)
    }

    const res = response()
    let forwardedError
    await getRecruiterApplicationDetails(
      { params: { applicationId: '51' }, authUser: { role: 'RECRUITER', user_id: 7 } },
      res,
      (error) => { forwardedError = error },
    )

    assert.equal(forwardedError, undefined)
    assert.equal(res.statusCode, 200)
    assert.equal(res.body.application, application)
    assert.deepEqual(res.body.history, history)
    assert.match(queries[0].sql, /requirement_assignments/)
    assert.deepEqual(queries[0].params, [51, 7, 7])
  } finally {
    pool.execute = originalExecute
  }
})

test('does not query application history outside the recruiter assignment scope', async () => {
  const originalExecute = pool.execute
  let historyQueries = 0

  try {
    pool.execute = async (sql) => {
      if (sql.includes('FROM applications a')) return [[], []]
      if (sql.includes('FROM application_status_history history')) historyQueries += 1
      return [[], []]
    }

    const res = response()
    let forwardedError
    await getRecruiterApplicationDetails(
      { params: { applicationId: '51' }, authUser: { role: 'RECRUITER', user_id: 7 } },
      res,
      (error) => { forwardedError = error },
    )

    assert.equal(forwardedError?.statusCode, 404)
    assert.equal(historyQueries, 0)
  } finally {
    pool.execute = originalExecute
  }
})
