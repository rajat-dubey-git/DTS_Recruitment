import assert from 'node:assert/strict'
import test from 'node:test'
import bcrypt from 'bcryptjs'
import { pool } from '../src/config/db.js'
import { changeFirstLoginPassword } from '../src/auth/auth.controller.js'
import { requireAuth } from '../src/auth/auth.middleware.js'
import { validateFirstLoginPassword } from '../src/auth/password-policy.js'
import { ACCESS_COOKIE_NAME, createAccessToken } from '../src/auth/session.js'

function responseRecorder() {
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

test('validates password strength, confirmation, and mobile inequality', () => {
  assert.doesNotThrow(() => validateFirstLoginPassword('NewPass1!', 'NewPass1!', '+919876543210'))
  assert.throws(() => validateFirstLoginPassword('Short1!', 'Short1!', '+919876543210'), { statusCode: 400 })
  assert.throws(() => validateFirstLoginPassword('NewPass1!', 'Different1!', '+919876543210'), { statusCode: 400 })
  assert.throws(() => validateFirstLoginPassword('+919876543210', '+919876543210', '+919876543210'), { statusCode: 400 })
})

test('first-login password endpoint hashes the replacement and clears the gate', async () => {
  const originalGetConnection = pool.getConnection
  const statements = []
  let committed = false
  let rolledBack = false
  const connection = {
    async beginTransaction() {},
    async commit() { committed = true },
    async rollback() { rolledBack = true },
    release() {},
    async execute(sql, params) {
      statements.push({ sql, params })
      if (sql.includes('SELECT user_id, role, status, mobile')) {
        return [[{
          user_id: 16,
          role: 'CANDIDATE',
          status: 'ACTIVE',
          mobile: '+919876543210',
          must_change_password: 1,
        }], []]
      }
      return [{ affectedRows: 1 }, []]
    },
  }

  try {
    pool.getConnection = async () => connection
    const res = responseRecorder()
    let forwardedError
    await changeFirstLoginPassword({
      authUser: { user_id: 16 },
      body: { password: 'NewPass1!', confirmPassword: 'NewPass1!' },
      ip: '127.0.0.1',
    }, res, (error) => { forwardedError = error })

    assert.equal(forwardedError, undefined)
    assert.equal(committed, true)
    assert.equal(rolledBack, false)
    const update = statements.find(({ sql }) => sql.includes('UPDATE users'))
    assert.ok(update)
    assert.equal(update.params[1], 16)
    assert.notEqual(update.params[0], 'NewPass1!')
    assert.equal(await bcrypt.compare('NewPass1!', update.params[0]), true)
    assert.match(update.sql, /must_change_password = 0/)
    assert.match(res.body.message, /updated/)
  } finally {
    pool.getConnection = originalGetConnection
  }
})

test('blocks every protected API except first-login setup and session identity', async () => {
  const originalExecute = pool.execute
  const oldSecret = process.env.JWT_ACCESS_SECRET
  process.env.JWT_ACCESS_SECRET = 'test-secret-with-at-least-thirty-two-bytes'
  const user = {
    user_id: 24,
    full_name: 'Test Candidate',
    email: 'candidate@example.com',
    role: 'CANDIDATE',
    status: 'ACTIVE',
    must_change_password: 1,
  }
  try {
    pool.execute = async (sql) => {
      if (sql.includes('SELECT u.user_id')) return [[user], []]
      return [{ affectedRows: 1 }, []]
    }
    const token = createAccessToken(user, 73)
    const blocked = responseRecorder()
    let blockedNext = false
    await requireAuth({
      baseUrl: '/api/candidate',
      path: '/applications',
      method: 'GET',
      cookies: { [ACCESS_COOKIE_NAME]: token },
    }, blocked, () => { blockedNext = true })
    assert.equal(blockedNext, false)
    assert.equal(blocked.statusCode, 403)
    assert.equal(blocked.body.code, 'PASSWORD_CHANGE_REQUIRED')

    let setupNext = false
    const allowed = responseRecorder()
    await requireAuth({
      baseUrl: '/api/auth',
      path: '/first-login/change-password',
      method: 'POST',
      cookies: { [ACCESS_COOKIE_NAME]: token },
    }, allowed, () => { setupNext = true })
    assert.equal(setupNext, true)
  } finally {
    pool.execute = originalExecute
    if (oldSecret === undefined) delete process.env.JWT_ACCESS_SECRET
    else process.env.JWT_ACCESS_SECRET = oldSecret
  }
})
