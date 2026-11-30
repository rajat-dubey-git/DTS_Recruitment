import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { pool } from '../src/config/db.js'
import { createRecruiterCandidateBatch } from '../src/recruiter/candidate-intake.service.js'

test('creates multiple recruiter candidate profiles with private pending-scan resumes', async () => {
  const privateRoot = await mkdtemp(path.join(os.tmpdir(), 'dts-recruiter-intake-'))
  const originalStoragePath = process.env.PRIVATE_FILE_STORAGE_PATH
  const originalGetConnection = pool.getConnection
  const documentRows = []
  let nextCandidateId = 40
  const connection = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async execute(sql, params = []) {
      if (sql.includes('SELECT email FROM candidates')) return [[], []]
      if (sql.includes('INSERT INTO candidates')) return [{ insertId: ++nextCandidateId }, []]
      if (sql.includes('INSERT INTO candidate_documents')) {
        documentRows.push({ sql, params })
        return [{ insertId: documentRows.length }, []]
      }
      if (sql.includes('SELECT skill_id')) return [[], []]
      if (sql.includes('INSERT INTO skills')) return [{ insertId: 7 }, []]
      if (sql.includes('INSERT INTO candidate_skills')) return [{ affectedRows: 1 }, []]
      throw new Error(`Unexpected query: ${sql}`)
    },
  }
  process.env.PRIVATE_FILE_STORAGE_PATH = privateRoot
  pool.getConnection = async () => connection

  const resume = (name) => ({
    originalname: name,
    mimetype: 'application/pdf',
    size: 12,
    buffer: Buffer.from('%PDF-1.7\n'),
  })

  try {
    const result = await createRecruiterCandidateBatch(9, [
      { firstName: 'Ada', lastName: 'One', email: 'ada@example.com', mobile: '+15555550101', skills: ['Node.js'] },
      { firstName: 'Grace', lastName: 'Two', email: 'grace@example.com', mobile: '+15555550102', skills: [] },
    ], [resume('ada.pdf'), resume('grace.pdf')])

    assert.equal(result.createdCount, 2)
    assert.deepEqual(result.candidates.map((candidate) => candidate.fullName), ['Ada One', 'Grace Two'])
    assert.equal(documentRows.length, 2)
    assert.equal(documentRows[0].params[3], 9)
    assert.equal(documentRows[0].params[4], 12)
    assert.match(documentRows[0].params[1], /^ada\.pdf$/)
    assert.match(documentRows[0].sql, /'PENDING'.*'application\/pdf'.*'PENDING'/)
    for (const { params } of documentRows) {
      const filePath = path.join(privateRoot, params[2])
      assert.equal((await readFile(filePath)).toString('ascii', 0, 5), '%PDF-')
    }
  } finally {
    pool.getConnection = originalGetConnection
    if (originalStoragePath === undefined) delete process.env.PRIVATE_FILE_STORAGE_PATH
    else process.env.PRIVATE_FILE_STORAGE_PATH = originalStoragePath
    await rm(privateRoot, { recursive: true, force: true })
  }
})

test('rejects candidate batches with missing resumes or duplicate emails', async () => {
  const candidate = { firstName: 'Alex', email: 'alex@example.com', mobile: '+15555550103' }
  await assert.rejects(
    createRecruiterCandidateBatch(9, [candidate], []),
    { message: 'Upload one PDF resume for each candidate.' },
  )

  const resume = {
    originalname: 'alex.pdf',
    mimetype: 'application/pdf',
    size: 12,
    buffer: Buffer.from('%PDF-1.7\n'),
  }
  await assert.rejects(
    createRecruiterCandidateBatch(9, [candidate, { ...candidate, firstName: 'Other' }], [resume, resume]),
    { message: 'Candidate email addresses must be unique within a batch.' },
  )
})
