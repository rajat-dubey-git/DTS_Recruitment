import assert from 'node:assert/strict'
import test from 'node:test'
import bcrypt from 'bcryptjs'
import {
  candidateLoginEmail,
  ensureCandidateLoginAccount,
} from '../src/candidate/account-provisioning.js'

test('normalizes names and handles middle names, punctuation, and a single name', () => {
  assert.equal(candidateLoginEmail('Rajat', 'Kumar Dubey', 10), 'rajat.dubey@dtsshore.com')
  assert.equal(candidateLoginEmail('Mary-Jane', "O'Connor", 11), 'maryjane.oconnor@dtsshore.com')
  assert.equal(candidateLoginEmail(' José ', 'Smith', 12), 'jose.smith@dtsshore.com')
  assert.equal(candidateLoginEmail('Rajat', '', 13), 'rajat@dtsshore.com')
  assert.equal(candidateLoginEmail('李', '雷', 14), 'candidate.14@dtsshore.com')
})

test('adds the duplicate suffix and stores only a bcrypt password hash', async () => {
  const existingEmails = new Set([
    'rajat.dubey@dtsshore.com',
    'rajat.dubey.1@dtsshore.com',
  ])
  const statements = []
  const connection = {
    async execute(sql, params) {
      statements.push({ sql, params })
      if (sql.includes('WHERE LOWER(email) = ?')) return [[], []]
      if (sql.includes('SELECT user_id FROM users WHERE email = ?')) {
        return [existingEmails.has(params[0]) ? [{ user_id: 3 }] : [], []]
      }
      if (sql.includes('INSERT INTO users')) {
        assert.equal(params[1], 'rajat.dubey.2@dtsshore.com')
        return [{ insertId: 55 }, []]
      }
      return [{ affectedRows: 1 }, []]
    },
  }

  const account = await ensureCandidateLoginAccount(connection, {
    candidate_id: 9,
    first_name: 'Rajat',
    last_name: 'Kumar Dubey',
    email: 'rajat.personal@example.com',
    mobile: '+919876543210',
  })

  assert.equal(account.email, 'rajat.dubey.2@dtsshore.com')
  assert.equal(account.created, true)
  assert.notEqual(account.initialPassword, '+919876543210')
  assert.match(account.initialPassword, /^[A-Za-z0-9_-]{40,}$/)
  const insert = statements.find(({ sql }) => sql.includes('INSERT INTO users'))
  assert.notEqual(insert.params[3], account.initialPassword)
  assert.equal(await bcrypt.compare(account.initialPassword, insert.params[3]), true)
  assert.match(insert.sql, /must_change_password/)
  assert.ok(statements.some(({ sql }) => sql.includes('UPDATE candidates SET user_id')))
})

test('keeps an existing candidate account unchanged', async () => {
  const statements = []
  const account = await ensureCandidateLoginAccount({
    async execute(sql, params) {
      statements.push({ sql, params })
      return [{ affectedRows: 1 }, []]
    },
  }, {
    candidate_id: 1,
    user_id: 22,
    user_email: 'existing@example.com',
    user_status: 'ACTIVE',
    user_role: 'CANDIDATE',
  })

  assert.deepEqual(account, {
    userId: 22,
    email: 'existing@example.com',
    userStatus: 'ACTIVE',
    created: false,
  })
  assert.equal(statements.length, 0)
})
