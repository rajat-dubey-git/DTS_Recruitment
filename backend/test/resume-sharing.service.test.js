import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createCustomerResumeShare,
  isResumeDocumentShareable,
  shareEligibleCandidateApplications,
} from '../src/recruiter/resume-sharing.service.js'

function createConnection({
  hasVerifiedResume = true,
  candidateSource = 'RECRUITER_ADDED',
  uploaderRole = 'RECRUITER',
  activeShareId = null,
  hasActiveConsent = true,
  verificationStatus = 'PENDING',
  malwareScanStatus = 'PENDING',
} = {}) {
  const statements = []
  return {
    statements,
    async execute(query, values = []) {
      statements.push({ query, values })
      if (query.includes('FROM applications a')) {
        return [[{
          application_id: 17,
          requirement_id: 23,
          candidate_id: 31,
          recruiter_id: 41,
          requirement_number: 'REQ-2026-001',
          job_title: 'Recruitment consultant',
          customer_id: 51,
          candidate_source: candidateSource,
        }], []]
      }
      if (query.includes('FROM candidate_consents')) {
        return [hasActiveConsent ? [{ candidate_consent_id: 1 }] : [], []]
      }
      if (query.includes('SELECT cc.contact_id')) return [[{ contact_id: 61 }], []]
      if (query.includes('FROM candidate_documents')) {
        if (hasVerifiedResume) {
          return [[{
            document_id: 71,
            verification_status: 'VERIFIED',
            malware_scan_status: 'CLEAN',
            candidate_source: candidateSource,
            uploaded_by_role: uploaderRole,
          }], []]
        }
        return [[{
          document_id: 71,
          verification_status: verificationStatus,
          malware_scan_status: malwareScanStatus,
          candidate_source: candidateSource,
          uploaded_by_role: uploaderRole,
        }], []]
      }
      if (query.includes('FROM resume_shares')) {
        return [activeShareId ? [{ share_id: activeShareId }] : [], []]
      }
      if (query.startsWith('INSERT INTO resume_shares')) return [{ insertId: 81 }, []]
      if (query.startsWith('INSERT INTO resume_share_events')) return [{ affectedRows: 1 }, []]
      if (query.includes('SELECT DISTINCT cc.user_id')) return [[{ user_id: 91 }], []]
      if (query.startsWith('INSERT INTO notifications')) return [{ affectedRows: 1 }, []]
      throw new Error(`Unexpected query: ${query}`)
    },
  }
}

test('shares an eligible submitted candidate and notifies the customer', async () => {
  const connection = createConnection()

  const result = await createCustomerResumeShare(connection, 17, 41)

  assert.deepEqual(result, { shareId: 81, alreadyShared: false })
  assert.ok(connection.statements.some(({ query }) => query.startsWith('INSERT INTO resume_share_events')))
  const notification = connection.statements.find(({ query }) => query.startsWith('INSERT INTO notifications'))
  assert.equal(notification.values[4], '/app/my-requirements')
  assert.match(notification.values[2], /REQ-2026-001/)
  assert.match(notification.values[3], /Recruitment consultant/)
})

test('does not share recruiter-uploaded resumes until verification and scanning are complete', async () => {
  const connection = createConnection({ hasVerifiedResume: false })

  const result = await createCustomerResumeShare(connection, 17, 41)

  assert.equal(result.shareId, null)
  assert.match(result.reason, /verification and malware scanning are complete/)
  const documentQuery = connection.statements.find(({ query }) => query.includes('FROM candidate_documents'))
  assert.match(documentQuery.query, /uploaded_by_role/)
  assert.equal(connection.statements.some(({ query }) => query.startsWith('UPDATE candidate_documents')), false)
})

test('does not share other pending resumes even when active candidate consent exists', async () => {
  const connection = createConnection({
    hasVerifiedResume: false,
    candidateSource: 'PORTAL',
    uploaderRole: 'CUSTOMER',
  })

  const result = await createCustomerResumeShare(connection, 17, 41)

  assert.equal(result.shareId, null)
  assert.match(result.reason, /verification and malware scanning are complete/)
  assert.equal(connection.statements.some(({ query }) => query.startsWith('INSERT INTO resume_shares')), false)
})

test('does not share a pending resume without active candidate consent', async () => {
  const connection = createConnection({
    hasVerifiedResume: false,
    candidateSource: 'PORTAL',
    uploaderRole: 'CUSTOMER',
    hasActiveConsent: false,
  })

  const result = await createCustomerResumeShare(connection, 17, 41)

  assert.equal(result.shareId, null)
  assert.match(result.reason, /Active candidate consent is required/)
  assert.equal(connection.statements.some(({ query }) => query.startsWith('INSERT INTO resume_shares')), false)
})

test('does not share rejected or failed resumes even when consent is active', async () => {
  const connection = createConnection({
    hasVerifiedResume: false,
    candidateSource: 'PORTAL',
    uploaderRole: 'CUSTOMER',
    verificationStatus: 'REJECTED',
    malwareScanStatus: 'ERROR',
  })

  const result = await createCustomerResumeShare(connection, 17, 41)

  assert.equal(result.shareId, null)
  assert.match(result.reason, /verification and malware scanning are complete/)
  assert.equal(connection.statements.some(({ query }) => query.startsWith('INSERT INTO resume_shares')), false)
})

test('only verified resumes with a clean malware scan are shareable', () => {
  const pendingResume = {
    verification_status: 'PENDING',
    malware_scan_status: 'PENDING',
    candidate_source: 'PORTAL',
    uploaded_by_role: 'CUSTOMER',
  }

  assert.equal(isResumeDocumentShareable(pendingResume), false)
  assert.equal(isResumeDocumentShareable({ ...pendingResume, verification_status: 'PENDING', malware_scan_status: 'CLEAN' }), false)
  assert.equal(isResumeDocumentShareable({ ...pendingResume, verification_status: 'VERIFIED', malware_scan_status: 'PENDING' }), false)
  assert.equal(isResumeDocumentShareable({ ...pendingResume, verification_status: 'VERIFIED', malware_scan_status: 'CLEAN' }), true)
  assert.equal(isResumeDocumentShareable({
    ...pendingResume,
    verification_status: 'REJECTED',
    malware_scan_status: 'CLEAN',
  }), false)
})

test('reuses an active share instead of creating duplicates', async () => {
  const connection = createConnection({ activeShareId: 99 })

  const result = await createCustomerResumeShare(connection, 17, 41)

  assert.deepEqual(result, { shareId: 99, alreadyShared: true })
  assert.equal(connection.statements.some(({ query }) => query.startsWith('INSERT INTO resume_shares')), false)
})

test('releases eligible pending submissions after resume clearance', async () => {
  const connection = createConnection()

  const sharedCount = await shareEligibleCandidateApplications(connection, 31, 91)

  assert.equal(sharedCount, 1)
  assert.ok(connection.statements.some(({ query }) => query.startsWith('INSERT INTO resume_shares')))
})
