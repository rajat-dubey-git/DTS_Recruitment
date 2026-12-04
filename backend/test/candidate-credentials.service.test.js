import assert from 'node:assert/strict'
import test from 'node:test'
import { pool } from '../src/config/db.js'
import { resendCandidateCredentials } from '../src/admin/candidate-credentials.service.js'

test('keeps the existing temporary password when credential email delivery fails', async () => {
  const smtpKeys = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASSWORD', 'MAIL_FROM']
  const previousEnvironment = Object.fromEntries(
    [...smtpKeys, 'NODE_ENV', 'FRONTEND_URL'].map((key) => [key, process.env[key]]),
  )
  const originalGetConnection = pool.getConnection
  const statements = []
  let committed = false
  let rolledBack = false
  const connection = {
    async beginTransaction() {},
    async commit() { committed = true },
    async rollback() { rolledBack = true },
    release() {},
    async execute(sql, params = []) {
      statements.push({ sql, params })
      if (sql.includes('SELECT c.email AS personal_email')) {
        return [[{
          personal_email: 'candidate@example.com',
          candidate_name: 'Test Candidate',
          user_id: 23,
          login_email: 'test.candidate@dtsshore.com',
          must_change_password: 1,
          role: 'CANDIDATE',
          status: 'ACTIVE',
        }], []]
      }
      return [{ affectedRows: 1 }, []]
    },
  }

  for (const key of smtpKeys) delete process.env[key]
  process.env.NODE_ENV = 'test'
  process.env.FRONTEND_URL = 'http://localhost:5173'
  pool.getConnection = async () => connection

  try {
    const result = await resendCandidateCredentials(23, 7, '127.0.0.1')

    assert.equal(result.emailSent, false)
    assert.equal(committed, true)
    assert.equal(rolledBack, false)
    assert.equal(
      statements.some(({ sql }) => sql.startsWith('UPDATE users SET password_hash')),
      false,
    )
    const auditEntry = statements.find(({ sql }) => sql.includes('INSERT INTO audit_logs'))
    assert.equal(JSON.parse(auditEntry.params[2]).email_sent, false)
  } finally {
    pool.getConnection = originalGetConnection
    for (const [key, value] of Object.entries(previousEnvironment)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
})
