import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { finished } from 'node:stream/promises'
import test from 'node:test'
import { streamResumeDocument } from '../src/documents/document.controller.js'
import { pool } from '../src/config/db.js'

async function runResumeStream({
  hasActiveConsent = true,
  verificationStatus = 'PENDING',
  malwareScanStatus = 'PENDING',
} = {}) {
  const root = await mkdtemp(path.join(tmpdir(), 'dts-pending-resume-'))
  const previousStoragePath = process.env.PRIVATE_FILE_STORAGE_PATH
  const previousExecute = pool.execute
  const fileKey = path.join('resumes', 'pending.pdf')
  const fileContents = Buffer.from('%PDF-1.4 pending resume')
  const filePath = path.join(root, fileKey)
  await mkdir(path.dirname(filePath), { recursive: true })
  await writeFile(filePath, fileContents)
  process.env.PRIVATE_FILE_STORAGE_PATH = root
  pool.execute = async (query) => {
    if (query.includes('FROM resume_shares rs')) {
      return [[{
        share_id: 44,
        application_id: 12,
        shared_with_contact_id: 8,
        document_id: 9,
        access_expires_at: new Date(Date.now() + 60 * 60 * 1000),
        status: 'SHARED',
        candidate_id: 21,
        requirement_id: 31,
        customer_id: 41,
        candidate_name: 'Alex Example',
        file_path: fileKey,
        file_name: 'resume.pdf',
        verification_status: verificationStatus,
        malware_scan_status: malwareScanStatus,
        candidate_source: 'PORTAL',
        uploaded_by_role: 'CUSTOMER',
      }], []]
    }
    if (query.includes('FROM customer_contacts shared_contact')) return [[{ contact_id: 8 }], []]
    if (query.includes('FROM candidate_consents')) {
      return [hasActiveConsent ? [{ candidate_consent_id: 3 }] : [], []]
    }
    if (query.startsWith('UPDATE resume_shares') || query.startsWith('INSERT INTO resume_share_events')) {
      return [{ affectedRows: 1 }, []]
    }
    assert.fail(`Unexpected query: ${query}`)
  }

  const response = new PassThrough()
  const chunks = []
  response.on('data', (chunk) => chunks.push(chunk))
  response.headers = {}
  response.setHeader = (name, value) => { response.headers[name] = value }
  let forwardedError

  try {
    await streamResumeDocument(
      { params: { shareId: '44' }, authUser: { role: 'CUSTOMER', user_id: 7 } },
      response,
      (error) => { forwardedError = error },
    )
    if (!forwardedError) await finished(response)
    return {
      body: Buffer.concat(chunks),
      error: forwardedError,
      headers: response.headers,
    }
  } finally {
    pool.execute = previousExecute
    if (previousStoragePath === undefined) delete process.env.PRIVATE_FILE_STORAGE_PATH
    else process.env.PRIVATE_FILE_STORAGE_PATH = previousStoragePath
    await rm(root, { recursive: true, force: true })
  }
}

test('does not stream a pending resume even when candidate consent exists', async () => {
  const result = await runResumeStream({ hasActiveConsent: true })

  assert.equal(result.error?.statusCode, 410)
  assert.match(result.error?.message, /no longer available for sharing/)
  assert.equal(result.body.length, 0)
})

test('does not stream a clean resume after candidate consent is withdrawn', async () => {
  const result = await runResumeStream({
    hasActiveConsent: false,
    verificationStatus: 'VERIFIED',
    malwareScanStatus: 'CLEAN',
  })

  assert.equal(result.error?.statusCode, 410)
  assert.match(result.error?.message, /Candidate consent is no longer active/)
  assert.equal(result.body.length, 0)
})

test('streams a clean resume while candidate consent remains active', async () => {
  const result = await runResumeStream({
    hasActiveConsent: true,
    verificationStatus: 'VERIFIED',
    malwareScanStatus: 'CLEAN',
  })

  assert.equal(result.error, undefined)
  assert.equal(result.body.toString(), '%PDF-1.4 pending resume')
  assert.equal(result.headers['Content-Type'], 'application/pdf')
})
