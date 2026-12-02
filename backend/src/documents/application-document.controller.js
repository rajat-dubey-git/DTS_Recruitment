import { createReadStream } from 'node:fs'
import { open, rename, stat } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { pool } from '../config/db.js'
import { ensurePrivateStorageDirectory, fileMetadata, removePrivateFile, resolvePrivateStoragePath } from '../agreements/document-storage.js'
import {
  createNotification,
  notifyAssignedRecruiters,
} from '../notifications/notification.service.js'
import {
  sendApplicationDocumentRequestEmail,
  sendCustomerDocumentShareEmail,
  sendRecruiterDocumentUpdateEmail,
  sendEmail,
} from '../services/email.service.js'
import { parseDatabaseDateTime } from '../date-time.js'
import {
  assertApplicationDocumentStatus,
  recruiterDocumentScope,
} from './application-document.rules.js'

const DOCUMENT_OPTIONS = [
  'Aadhar card',
  'PAN card',
  'Passport',
  'Education marksheets',
  'Education certificates',
  'Experience letters',
  'Last 3 months salary slips',
  'Bank statements',
  'Relieving letter',
  'Address proof',
]

function httpError(statusCode, message) {
  return Object.assign(new Error(message), { statusCode })
}

function positiveId(value, label) {
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 1) throw httpError(400, `Invalid ${label}.`)
  return parsed
}

function cleanText(value, label, maxLength, { required = false } = {}) {
  if (value === undefined || value === null) value = ''
  if (typeof value !== 'string') throw httpError(400, `${label} must be text.`)
  const result = value.trim()
  if (required && !result) throw httpError(400, `${label} is required.`)
  if (result.length > maxLength) throw httpError(400, `${label} must be ${maxLength} characters or fewer.`)
  return result || null
}

async function getRecruiterApplication(executor, applicationId, user, { lock = false } = {}) {
  const scope = recruiterDocumentScope(user)
  const [rows] = await executor.execute(
    `SELECT a.application_id, a.application_number, a.status, a.recruiter_id,
            a.candidate_id, c.user_id AS candidate_user_id,
            c.email AS candidate_email,
            candidate_user.status AS candidate_user_status,
            CONCAT_WS(' ', c.first_name, c.last_name) AS candidate_name,
            r.requirement_id, r.requirement_number, r.job_title,
            agreement.customer_id, customer.company_name,
            owner.full_name AS recruiter_name, owner.email AS recruiter_email
     FROM applications a
     INNER JOIN candidates c ON c.candidate_id = a.candidate_id
     LEFT JOIN users candidate_user ON candidate_user.user_id = c.user_id
     INNER JOIN job_requirements r ON r.requirement_id = a.requirement_id
     INNER JOIN service_orders so ON so.service_order_id = r.service_order_id
     INNER JOIN agreements agreement ON agreement.agreement_id = so.agreement_id
     INNER JOIN customers customer ON customer.customer_id = agreement.customer_id
     LEFT JOIN users owner ON owner.user_id = a.recruiter_id
     WHERE a.application_id = ? AND ${scope.sql}
     LIMIT 1${lock ? ' FOR UPDATE' : ''}`,
    [applicationId, ...scope.values],
  )
  if (!rows[0]) throw httpError(404, 'Application not found or not assigned to you.')
  return rows[0]
}

async function getCandidateRequest(executor, requestId, userId, { lock = false } = {}) {
  const [rows] = await executor.execute(
    `SELECT dr.request_id, dr.application_id, dr.status AS request_status,
            dr.notes, dr.deadline, dr.requested_at, dr.submitted_at,
            a.status AS application_status, a.application_number,
            c.candidate_id, c.user_id AS candidate_user_id,
            CONCAT_WS(' ', c.first_name, c.last_name) AS candidate_name,
            r.requirement_number, r.job_title
     FROM application_document_requests dr
     INNER JOIN applications a ON a.application_id = dr.application_id
     INNER JOIN candidates c ON c.candidate_id = a.candidate_id
     INNER JOIN job_requirements r ON r.requirement_id = a.requirement_id
     WHERE dr.request_id = ? AND c.user_id = ?
     LIMIT 1${lock ? ' FOR UPDATE' : ''}`,
    [requestId, userId],
  )
  if (!rows[0]) throw httpError(404, 'Document request not found.')
  assertApplicationDocumentStatus(rows[0].application_status, 403)
  if (!['OPEN', 'SUBMITTED', 'IN_REVIEW'].includes(rows[0].request_status)) {
    throw httpError(404, 'Pending document request not found.')
  }
  return rows[0]
}

async function getRequestItems(executor, requestIds) {
  if (!requestIds.length) return new Map()
  const [rows] = await executor.execute(
    `SELECT item.item_id, item.request_id, item.document_name, item.is_custom,
            item.status, item.review_remark, item.reviewed_at,
            file.file_id, file.file_name, file.detected_mime_type,
            file.file_size_bytes, file.uploaded_at
     FROM application_document_items item
     LEFT JOIN application_document_files file
       ON file.item_id = item.item_id AND file.is_current = 1
     WHERE item.request_id IN (${requestIds.map(() => '?').join(',')})
     ORDER BY item.item_id`,
    requestIds,
  )
  const grouped = new Map()
  for (const row of rows) {
    const items = grouped.get(Number(row.request_id)) || []
    items.push({
      itemId: Number(row.item_id),
      name: row.document_name,
      custom: Boolean(row.is_custom),
      status: row.status,
      reviewRemark: row.review_remark,
      reviewedAt: row.reviewed_at,
      file: row.file_id ? {
        fileId: Number(row.file_id),
        fileName: row.file_name,
        mimeType: row.detected_mime_type,
        sizeBytes: Number(row.file_size_bytes),
        uploadedAt: row.uploaded_at,
      } : null,
    })
    grouped.set(Number(row.request_id), items)
  }
  return grouped
}

async function recordDocumentEvent(executor, {
  requestId,
  itemId = null,
  fileId = null,
  shareId = null,
  actorUserId = null,
  eventCode,
  details = null,
}) {
  await executor.execute(
    `INSERT INTO application_document_events
      (request_id, item_id, file_id, share_id, actor_user_id, event_code, details)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      requestId,
      itemId,
      fileId,
      shareId,
      actorUserId,
      eventCode,
      details ? JSON.stringify(details) : null,
    ],
  )
}

function requestedDocuments(input) {
  if (!Array.isArray(input) || input.length < 1 || input.length > 30) {
    throw httpError(400, 'Choose between 1 and 30 required documents.')
  }
  const seen = new Set()
  return input.map((document) => {
    const name = cleanText(document?.name, 'Document name', 150, { required: true })
    const key = name.toLocaleLowerCase()
    if (seen.has(key)) throw httpError(400, 'Required document names must be unique.')
    seen.add(key)
    const custom = document?.custom === true
    if (!custom && !DOCUMENT_OPTIONS.includes(name)) {
      throw httpError(400, 'Select a predefined document or mark the name as custom.')
    }
    return { name, custom }
  })
}

async function recruiterEmailRecipients(executor, application) {
  const [rows] = await executor.execute(
    `SELECT DISTINCT u.user_id, u.email, u.full_name
     FROM users u
     WHERE u.status = 'ACTIVE' AND u.role = 'RECRUITER'
       AND (
         u.user_id = ?
         OR EXISTS (
           SELECT 1 FROM requirement_assignments ra
           WHERE ra.requirement_id = ? AND ra.recruiter_id = u.user_id
             AND ra.unassigned_at IS NULL
         )
       )`,
    [application.recruiter_id, application.requirement_id],
  )
  return rows.filter((row) => row.email)
}

async function sendRecruiterDocumentEmails(recipients, application, message) {
  const warnings = []
  for (const recipient of recipients) {
    try {
      await sendRecruiterDocumentUpdateEmail({
        to: recipient.email,
        recruiterName: recipient.full_name,
        candidateName: application.candidate_name,
        jobTitle: application.job_title,
        applicationId: application.application_id,
        applicationNumber: application.application_number,
        message,
      })
    } catch (error) {
      console.error('Recruiter document notification email failed:', error?.code ?? error?.name ?? 'unknown error')
      warnings.push(`Email to ${recipient.email} failed: ${error.message}`)
    }
  }
  return warnings
}

export async function getRecruiterDocumentOptions(_req, res) {
  return res.json({ documents: DOCUMENT_OPTIONS })
}

export async function createApplicationDocumentRequest(req, res, next) {
  const connection = await pool.getConnection()
  let transactionStarted = false
  try {
    const applicationId = positiveId(req.params.applicationId, 'application ID')
    const documents = requestedDocuments(req.body?.documents)
    const notes = cleanText(req.body?.notes, 'Notes', 2000)
    const deadline = cleanText(req.body?.deadline, 'Deadline', 10)
    const deadlineDate = deadline ? new Date(`${deadline}T00:00:00Z`) : null
    if (deadline && (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)
      || Number.isNaN(deadlineDate.getTime())
      || deadlineDate.toISOString().slice(0, 10) !== deadline)) {
      throw httpError(400, 'Deadline must be a valid YYYY-MM-DD date.')
    }

    await connection.beginTransaction()
    transactionStarted = true
    const application = await getRecruiterApplication(connection, applicationId, req.authUser, { lock: true })
    assertApplicationDocumentStatus(application.status)
    if (!application.candidate_email) {
      throw httpError(409, 'A candidate personal email is required before requesting documents.')
    }
    const [requestResult] = await connection.execute(
      `INSERT INTO application_document_requests
        (application_id, requested_by, notes, deadline)
       VALUES (?, ?, ?, ?)`,
      [applicationId, req.authUser.user_id, notes, deadline],
    )
    const requestId = Number(requestResult.insertId)
    for (const document of documents) {
      const [itemResult] = await connection.execute(
        `INSERT INTO application_document_items (request_id, document_name, is_custom)
         VALUES (?, ?, ?)`,
        [requestId, document.name, document.custom ? 1 : 0],
      )
      await recordDocumentEvent(connection, {
        requestId,
        itemId: Number(itemResult.insertId),
        actorUserId: req.authUser.user_id,
        eventCode: 'DOCUMENT_REQUESTED',
        details: { documentName: document.name, custom: document.custom },
      })
    }
    await recordDocumentEvent(connection, {
      requestId,
      actorUserId: req.authUser.user_id,
      eventCode: 'REQUEST_CREATED',
      details: { applicationId, itemCount: documents.length },
    })
    if (application.candidate_user_id) {
      await createNotification(connection, {
        userId: application.candidate_user_id,
        type: 'APPLICATION_DOCUMENT_REQUEST',
        title: `Documents requested: ${application.requirement_number}`,
        message: `Upload the requested documents for ${application.job_title}.`,
        targetUrl: '/app/candidate/document-requests',
      })
    }
    await connection.commit()
    transactionStarted = false

    let emailWarning
    try {
      await sendApplicationDocumentRequestEmail({
        to: application.candidate_email,
        candidateName: application.candidate_name,
        jobTitle: application.job_title,
        requirementNumber: application.requirement_number,
        documentNames: documents.map((item) => item.name),
        notes,
        deadline,
        hasCandidateAccount: application.candidate_user_status === 'ACTIVE',
      })
    } catch (error) {
      console.error('Candidate document request email failed:', error?.code ?? error?.name ?? 'unknown error')
      emailWarning = `The request was saved, but the candidate email could not be delivered. ${error.message}`
    }
    return res.status(201).json({
      requestId,
      message: 'Document request created.',
      emailSent: !emailWarning,
      ...(emailWarning ? { emailWarning } : {}),
    })
  } catch (error) {
    if (transactionStarted) await connection.rollback()
    return next(error)
  } finally {
    connection.release()
  }
}

export async function listCandidateDocumentRequests(req, res, next) {
  try {
    const [requests] = await pool.execute(
      `SELECT dr.request_id, dr.application_id, dr.status AS request_status,
              dr.notes, dr.deadline, dr.requested_at, dr.submitted_at,
              a.application_number, a.status AS application_status,
              r.requirement_number, r.job_title, customer.company_name
       FROM application_document_requests dr
       INNER JOIN applications a ON a.application_id = dr.application_id
       INNER JOIN candidates c ON c.candidate_id = a.candidate_id
       INNER JOIN job_requirements r ON r.requirement_id = a.requirement_id
       INNER JOIN service_orders so ON so.service_order_id = r.service_order_id
       INNER JOIN agreements agreement ON agreement.agreement_id = so.agreement_id
       INNER JOIN customers customer ON customer.customer_id = agreement.customer_id
       WHERE c.user_id = ?
         AND a.status IN ('SHORTLISTED','SELECTED')
         AND dr.status IN ('OPEN','SUBMITTED','IN_REVIEW')
       ORDER BY dr.requested_at DESC, dr.request_id DESC`,
      [req.authUser.user_id],
    )
    const itemGroups = await getRequestItems(pool, requests.map((request) => Number(request.request_id)))
    return res.json({
      requests: requests.map((request) => ({
        requestId: Number(request.request_id),
        applicationId: Number(request.application_id),
        applicationNumber: request.application_number,
        applicationStatus: request.application_status,
        requestStatus: request.request_status,
        requirementNumber: request.requirement_number,
        jobTitle: request.job_title,
        customerName: request.company_name,
        notes: request.notes,
        deadline: request.deadline,
        requestedAt: request.requested_at,
        submittedAt: request.submitted_at,
        items: itemGroups.get(Number(request.request_id)) || [],
      })),
    })
  } catch (error) {
    return next(error)
  }
}

export async function getCandidateDocumentRequest(req, res, next) {
  try {
    const requestId = positiveId(req.params.requestId, 'document request ID')
    const request = await getCandidateRequest(pool, requestId, req.authUser.user_id)
    const itemGroups = await getRequestItems(pool, [requestId])
    return res.json({
      request: {
        requestId,
        applicationId: Number(request.application_id),
        applicationNumber: request.application_number,
        applicationStatus: request.application_status,
        requestStatus: request.request_status,
        requirementNumber: request.requirement_number,
        jobTitle: request.job_title,
        notes: request.notes,
        deadline: request.deadline,
        requestedAt: request.requested_at,
        submittedAt: request.submitted_at,
        items: itemGroups.get(requestId) || [],
      },
    })
  } catch (error) {
    return next(error)
  }
}

export async function downloadCandidateApplicationDocument(req, res, next) {
  try {
    if (req.authUser.role !== 'CANDIDATE') throw httpError(403, 'Candidate access required.')
    const requestId = positiveId(req.params.requestId, 'document request ID')
    const itemId = positiveId(req.params.itemId, 'document item ID')
    const request = await getCandidateRequest(pool, requestId, req.authUser.user_id)
    const [rows] = await pool.execute(
      `SELECT file.file_id, file.storage_key, file.file_name, file.detected_mime_type,
              file.file_size_bytes, item.item_id
       FROM application_document_files file
       INNER JOIN application_document_items item ON item.item_id = file.item_id
       WHERE item.item_id = ? AND item.request_id = ? AND file.is_current = 1
       LIMIT 1`,
      [itemId, requestId],
    )
    const file = rows[0]
    if (!file) throw httpError(404, 'Uploaded document not found.')
    const fullPath = resolvePrivateStoragePath(file.storage_key)
    let fileStats
    try {
      fileStats = await stat(fullPath)
    } catch (error) {
      if (error.code === 'ENOENT') throw httpError(404, 'Uploaded document file is unavailable.')
      throw error
    }
    await recordDocumentEvent(pool, {
      requestId,
      itemId: file.item_id,
      fileId: file.file_id,
      actorUserId: req.authUser.user_id,
      eventCode: 'CANDIDATE_VIEWED_FILE',
      details: { applicationId: request.application_id },
    })
    res.setHeader('Content-Type', file.detected_mime_type)
    res.setHeader('Content-Length', fileStats.size)
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${String(file.file_name).replace(/[^a-zA-Z0-9._-]/g, '_')}"`,
    )
    return createReadStream(fullPath).pipe(res)
  } catch (error) {
    return next(error)
  }
}

async function uploadedFileDetails(file) {
  if (!file?.path) throw httpError(400, 'Choose a document file to upload.')
  const fileHandle = await open(file.path, 'r')
  let signature
  try {
    signature = Buffer.alloc(8)
    const { bytesRead } = await fileHandle.read(signature, 0, signature.length, 0)
    signature = signature.subarray(0, bytesRead)
  } finally {
    await fileHandle.close()
  }
  const originalName = String(file.originalname || '')
  const extension = path.posix.extname(originalName.replace(/\\/g, '/')).toLowerCase()
  let mimeType
  let safeExtension
  if (signature.subarray(0, 5).toString('ascii') === '%PDF-' && extension === '.pdf') {
    mimeType = 'application/pdf'
    safeExtension = '.pdf'
  } else if (
    signature.length >= 3 && signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff
    && ['.jpg', '.jpeg'].includes(extension)
  ) {
    mimeType = 'image/jpeg'
    safeExtension = '.jpg'
  } else if (
    signature.length === 8
    && signature.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    && extension === '.png'
  ) {
    mimeType = 'image/png'
    safeExtension = '.png'
  } else {
    throw httpError(400, 'The uploaded file content does not match a PDF, JPG, or PNG file.')
  }

  const basename = path.posix.basename(originalName.replace(/\\/g, '/'))
  const safeName = basename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-255)
  if (!safeName) throw httpError(400, 'The uploaded filename is invalid.')
  return { mimeType, safeExtension, safeName, metadata: await fileMetadata(file.path) }
}

export async function uploadCandidateApplicationDocument(req, res, next) {
  let connection
  let transactionStarted = false
  let destinationPath
  try {
    const requestId = positiveId(req.params.requestId, 'document request ID')
    const itemId = positiveId(req.params.itemId, 'document item ID')
    const file = await uploadedFileDetails(req.file)

    connection = await pool.getConnection()
    await connection.beginTransaction()
    transactionStarted = true
    const request = await getCandidateRequest(connection, requestId, req.authUser.user_id, { lock: true })
    if (!['OPEN'].includes(request.request_status)) {
      throw httpError(409, 'This document request is locked until the recruiter responds.')
    }
    const [items] = await connection.execute(
      `SELECT status, document_name
       FROM application_document_items
       WHERE item_id = ? AND request_id = ?
       LIMIT 1
       FOR UPDATE`,
      [itemId, requestId],
    )
    if (!items[0]) throw httpError(404, 'Requested document item not found.')
    if (items[0].status === 'ACCEPTED') throw httpError(409, 'An accepted document cannot be replaced.')

    const [versions] = await connection.execute(
      `SELECT COALESCE(MAX(version_number), 0) AS latest_version
       FROM application_document_files
       WHERE item_id = ?`,
      [itemId],
    )
    const versionNumber = Number(versions[0].latest_version) + 1
    if (versionNumber > 65535) throw httpError(409, 'This document has reached the maximum number of replacement versions.')

    const relativeDirectory = path.join(
      'candidates',
      String(request.candidate_id),
      'applications',
      String(request.application_id),
      'documents',
    )
    const directory = await ensurePrivateStorageDirectory(relativeDirectory)
    const storedName = `${randomUUID()}${file.safeExtension}`
    destinationPath = path.join(directory, storedName)
    const storageKey = path.join(relativeDirectory, storedName)
    await rename(req.file.path, destinationPath)

    await connection.execute(
      `UPDATE application_document_files
       SET is_current = 0
       WHERE item_id = ? AND is_current = 1`,
      [itemId],
    )
    const [insertResult] = await connection.execute(
      `INSERT INTO application_document_files
        (item_id, version_number, file_name, storage_key, detected_mime_type,
         file_size_bytes, sha256, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        itemId,
        versionNumber,
        file.safeName,
        storageKey,
        file.mimeType,
        file.metadata.size,
        file.metadata.sha256,
        req.authUser.user_id,
      ],
    )
    const fileId = Number(insertResult.insertId)
    await connection.execute(
      `UPDATE application_document_items
       SET status = 'UPLOADED', review_remark = NULL,
           reviewed_by = NULL, reviewed_at = NULL
       WHERE item_id = ?`,
      [itemId],
    )
    await recordDocumentEvent(connection, {
      requestId,
      itemId,
      fileId,
      actorUserId: req.authUser.user_id,
      eventCode: versionNumber > 1 ? 'FILE_REPLACED' : 'FILE_UPLOADED',
      details: {
        fileName: file.safeName,
        mimeType: file.mimeType,
        sizeBytes: file.metadata.size,
        versionNumber,
      },
    })
    const application = await getRecruiterApplication(connection, Number(request.application_id), {
      role: 'ADMIN',
      user_id: req.authUser.user_id,
    })
    const recipients = await recruiterEmailRecipients(connection, application)
    await notifyAssignedRecruiters(connection, Number(application.requirement_id), {
      type: 'APPLICATION_DOCUMENT_UPLOADED',
      title: `Candidate document uploaded: ${application.application_number}`,
      message: `${request.candidate_name} uploaded ${items[0].document_name}.`,
      targetUrl: `/app/recruiter/applications?documentsFor=${application.application_id}`,
    })
    await connection.commit()
    transactionStarted = false
    destinationPath = null

    const emailWarnings = await sendRecruiterDocumentEmails(
      recipients,
      application,
      `uploaded ${items[0].document_name}`,
    )
    return res.status(201).json({
      fileId,
      message: 'Document uploaded.',
      ...(emailWarnings.length ? { emailWarning: emailWarnings.join(' ') } : {}),
    })
  } catch (error) {
    if (transactionStarted) await connection.rollback()
    if (destinationPath) await removePrivateFile(destinationPath)
    if (req.file?.path) await removePrivateFile(req.file.path)
    return next(error)
  } finally {
    connection?.release()
  }
}

export async function submitCandidateDocumentRequest(req, res, next) {
  const connection = await pool.getConnection()
  let transactionStarted = false
  try {
    const requestId = positiveId(req.params.requestId, 'document request ID')
    await connection.beginTransaction()
    transactionStarted = true
    const request = await getCandidateRequest(connection, requestId, req.authUser.user_id, { lock: true })
    if (request.request_status !== 'OPEN') throw httpError(409, 'This document request is not open for submission.')
    const [items] = await connection.execute(
      `SELECT item_id, status FROM application_document_items
       WHERE request_id = ? FOR UPDATE`,
      [requestId],
    )
    if (!items.length) throw httpError(409, 'This request has no required documents.')
    const incomplete = items.some((item) => !['UPLOADED', 'ACCEPTED'].includes(item.status))
    if (incomplete) throw httpError(409, 'Upload every requested document before submitting.')
    await connection.execute(
      `UPDATE application_document_requests
       SET status = 'SUBMITTED', submitted_at = CURRENT_TIMESTAMP
       WHERE request_id = ? AND status = 'OPEN'`,
      [requestId],
    )
    await recordDocumentEvent(connection, {
      requestId,
      actorUserId: req.authUser.user_id,
      eventCode: 'REQUEST_SUBMITTED',
      details: { itemCount: items.length },
    })
    const application = await getRecruiterApplication(connection, Number(request.application_id), {
      role: 'ADMIN',
      user_id: req.authUser.user_id,
    })
    const recipients = await recruiterEmailRecipients(connection, application)
    await notifyAssignedRecruiters(connection, Number(application.requirement_id), {
      type: 'APPLICATION_DOCUMENTS_SUBMITTED',
      title: `Documents submitted: ${application.application_number}`,
      message: `${request.candidate_name} submitted the requested documents for review.`,
      targetUrl: `/app/recruiter/applications?documentsFor=${application.application_id}`,
    })
    await connection.commit()
    transactionStarted = false

    const emailWarnings = await sendRecruiterDocumentEmails(
      recipients,
      application,
      'submitted the requested documents for review',
    )
    return res.json({
      message: 'Documents saved and submitted for recruiter review.',
      ...(emailWarnings.length ? { emailWarning: emailWarnings.join(' ') } : {}),
    })
  } catch (error) {
    if (transactionStarted) await connection.rollback()
    return next(error)
  } finally {
    connection.release()
  }
}

export async function listRecruiterDocumentRequests(req, res, next) {
  try {
    const applicationId = positiveId(req.params.applicationId, 'application ID')
    const application = await getRecruiterApplication(pool, applicationId, req.authUser)
    const [requests] = await pool.execute(
      `SELECT request_id, application_id, status AS request_status,
              notes, deadline, requested_at, submitted_at
       FROM application_document_requests
       WHERE application_id = ? AND status <> 'CANCELLED'
       ORDER BY requested_at DESC, request_id DESC`,
      [applicationId],
    )
    const itemGroups = await getRequestItems(pool, requests.map((request) => Number(request.request_id)))
    const [customerContacts] = await pool.execute(
      `SELECT cc.contact_id, u.full_name, u.email
       FROM customer_contacts cc
       INNER JOIN users u ON u.user_id = cc.user_id
       WHERE cc.customer_id = ? AND cc.status = 'ACTIVE'
         AND u.role = 'CUSTOMER' AND u.status = 'ACTIVE'
       ORDER BY u.full_name, cc.contact_id`,
      [application.customer_id],
    )
    return res.json({
      requests: requests.map((request) => ({
        requestId: Number(request.request_id),
        applicationId: Number(request.application_id),
        requestStatus: request.request_status,
        notes: request.notes,
        deadline: request.deadline,
        requestedAt: request.requested_at,
        submittedAt: request.submitted_at,
        items: itemGroups.get(Number(request.request_id)) || [],
      })),
      customerContacts: customerContacts.map((contact) => ({
        contactId: Number(contact.contact_id),
        name: contact.full_name,
        email: contact.email,
      })),
    })
  } catch (error) {
    return next(error)
  }
}

export async function getRecruiterDocumentRequest(req, res, next) {
  try {
    const applicationId = positiveId(req.params.applicationId, 'application ID')
    const requestId = positiveId(req.params.requestId, 'document request ID')
    await getRecruiterApplication(pool, applicationId, req.authUser)
    const [requests] = await pool.execute(
      `SELECT request_id, application_id, status AS request_status,
              notes, deadline, requested_at, submitted_at
       FROM application_document_requests
       WHERE request_id = ? AND application_id = ?
       LIMIT 1`,
      [requestId, applicationId],
    )
    if (!requests[0]) throw httpError(404, 'Document request not found.')
    const itemGroups = await getRequestItems(pool, [requestId])
    return res.json({
      request: {
        requestId,
        applicationId,
        requestStatus: requests[0].request_status,
        notes: requests[0].notes,
        deadline: requests[0].deadline,
        requestedAt: requests[0].requested_at,
        submittedAt: requests[0].submitted_at,
        items: itemGroups.get(requestId) || [],
      },
    })
  } catch (error) {
    return next(error)
  }
}

export async function downloadRecruiterApplicationDocument(req, res, next) {
  try {
    const applicationId = positiveId(req.params.applicationId, 'application ID')
    const fileId = positiveId(req.params.fileId, 'document file ID')
    await getRecruiterApplication(pool, applicationId, req.authUser)
    const [rows] = await pool.execute(
      `SELECT file.file_id, file.storage_key, file.file_name,
              file.detected_mime_type, file.item_id, item.request_id
       FROM application_document_files file
       INNER JOIN application_document_items item ON item.item_id = file.item_id
       INNER JOIN application_document_requests dr ON dr.request_id = item.request_id
       WHERE file.file_id = ? AND dr.application_id = ?
       LIMIT 1`,
      [fileId, applicationId],
    )
    if (!rows[0]) throw httpError(404, 'Application document not found.')
    const fullPath = resolvePrivateStoragePath(rows[0].storage_key)
    let fileStats
    try {
      fileStats = await stat(fullPath)
    } catch (error) {
      if (error.code === 'ENOENT') throw httpError(404, 'Document file is unavailable.')
      throw error
    }
    await recordDocumentEvent(pool, {
      requestId: rows[0].request_id,
      itemId: rows[0].item_id,
      fileId,
      actorUserId: req.authUser.user_id,
      eventCode: 'FILE_DOWNLOADED',
    })
    res.setHeader('Content-Type', rows[0].detected_mime_type)
    res.setHeader('Content-Length', fileStats.size)
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${String(rows[0].file_name).replace(/[^a-zA-Z0-9._-]/g, '_')}"`,
    )
    return createReadStream(fullPath).pipe(res)
  } catch (error) {
    return next(error)
  }
}

export async function reviewApplicationDocument(req, res, next) {
  const connection = await pool.getConnection()
  let transactionStarted = false
  try {
    const applicationId = positiveId(req.params.applicationId, 'application ID')
    const fileId = positiveId(req.params.fileId, 'document file ID')
    const decision = req.body?.decision
    const remark = cleanText(req.body?.remark, 'Review remark', 1000)
    if (!['ACCEPTED', 'REJECTED'].includes(decision)) {
      throw httpError(400, 'Choose ACCEPTED or REJECTED.')
    }
    if (decision === 'REJECTED' && !remark) {
      throw httpError(400, 'A rejection remark is required.')
    }

    await connection.beginTransaction()
    transactionStarted = true
    const application = await getRecruiterApplication(connection, applicationId, req.authUser, { lock: true })
    const [rows] = await connection.execute(
      `SELECT dr.request_id, dr.status AS request_status, item.item_id,
              item.status AS item_status, file.file_id
       FROM application_document_files file
       INNER JOIN application_document_items item ON item.item_id = file.item_id
       INNER JOIN application_document_requests dr ON dr.request_id = item.request_id
       WHERE file.file_id = ? AND file.is_current = 1 AND dr.application_id = ?
       LIMIT 1
       FOR UPDATE`,
      [fileId, applicationId],
    )
    const document = rows[0]
    if (!document) throw httpError(404, 'Current application document not found.')
    if (!['SUBMITTED', 'IN_REVIEW'].includes(document.request_status)) {
      throw httpError(409, 'Documents can be reviewed only after candidate submission.')
    }
    if (!['UPLOADED', 'ACCEPTED'].includes(document.item_status)) {
      throw httpError(409, 'This document is not ready for review.')
    }
    await connection.execute(
      `UPDATE application_document_items
       SET status = ?, review_remark = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP
       WHERE item_id = ?`,
      [decision, remark, req.authUser.user_id, document.item_id],
    )
    const [counts] = await connection.execute(
      `SELECT COUNT(*) AS item_count,
              SUM(status <> 'ACCEPTED') AS outstanding_count,
              SUM(status = 'REJECTED') AS rejected_count
       FROM application_document_items
       WHERE request_id = ?`,
      [document.request_id],
    )
    const requestStatus = Number(counts[0].rejected_count) > 0
      ? 'OPEN'
      : Number(counts[0].outstanding_count) === 0 ? 'COMPLETED' : 'IN_REVIEW'
    await connection.execute(
      `UPDATE application_document_requests
       SET status = ?, completed_at = CASE WHEN ? = 'COMPLETED' THEN CURRENT_TIMESTAMP ELSE NULL END
       WHERE request_id = ?`,
      [
        requestStatus,
        requestStatus,
        document.request_id,
      ],
    )
    await recordDocumentEvent(connection, {
      requestId: document.request_id,
      itemId: document.item_id,
      fileId,
      actorUserId: req.authUser.user_id,
      eventCode: decision === 'ACCEPTED' ? 'FILE_ACCEPTED' : 'FILE_REJECTED',
      details: { remark },
    })
    if (application.candidate_user_id) {
      await createNotification(connection, {
        userId: application.candidate_user_id,
        type: 'APPLICATION_DOCUMENT_REVIEWED',
        title: `Document ${decision.toLowerCase()}: ${application.application_number}`,
        message: decision === 'REJECTED'
          ? `A document was rejected. ${remark}`
          : `A document was accepted for ${application.job_title}.`,
        targetUrl: '/app/candidate/document-requests',
      })
    }
    await connection.commit()
    transactionStarted = false

    let emailWarning
    if (application.candidate_email) {
      try {
        await sendEmail({
          to: application.candidate_email,
          subject: `Document ${decision.toLowerCase()}: ${application.job_title}`,
          text: decision === 'REJECTED'
            ? `A requested document for ${application.job_title} was rejected. Please sign in to replace it. Remark: ${remark}`
            : `A requested document for ${application.job_title} was accepted. Sign in to view your document request status.`,
        })
      } catch (error) {
        console.error('Candidate document review email failed:', error?.code ?? error?.name ?? 'unknown error')
        emailWarning = `Review was saved, but candidate email could not be delivered. ${error.message}`
      }
    }
    return res.json({
      message: decision === 'REJECTED' ? 'Document rejected; candidate can re-upload.' : 'Document accepted.',
      requestStatus,
      ...(emailWarning ? { emailWarning } : {}),
    })
  } catch (error) {
    if (transactionStarted) await connection.rollback()
    return next(error)
  } finally {
    connection.release()
  }
}

export async function shareApplicationDocumentsWithCustomer(req, res, next) {
  const connection = await pool.getConnection()
  let transactionStarted = false
  try {
    const applicationId = positiveId(req.params.applicationId, 'application ID')
    const requestId = positiveId(req.params.requestId, 'document request ID')
    const contactId = positiveId(req.body?.contactId, 'customer contact ID')
    const fileIds = req.body?.fileIds
    if (!Array.isArray(fileIds) || fileIds.length < 1 || fileIds.length > 30) {
      throw httpError(400, 'Choose between 1 and 30 accepted documents to share.')
    }
    const normalizedFileIds = [...new Set(fileIds.map((id) => positiveId(id, 'document file ID')))]
    if (normalizedFileIds.length !== fileIds.length) throw httpError(400, 'Document file IDs must be unique.')

    await connection.beginTransaction()
    transactionStarted = true
    const application = await getRecruiterApplication(connection, applicationId, req.authUser, { lock: true })
    const [contacts] = await connection.execute(
      `SELECT cc.contact_id, cc.user_id, u.email, u.full_name
       FROM customer_contacts cc
       INNER JOIN users u ON u.user_id = cc.user_id
       WHERE cc.contact_id = ? AND cc.customer_id = ? AND cc.status = 'ACTIVE'
         AND u.role = 'CUSTOMER' AND u.status = 'ACTIVE'
       LIMIT 1
       FOR UPDATE`,
      [contactId, application.customer_id],
    )
    const contact = contacts[0]
    if (!contact) throw httpError(404, 'Active customer contact not found for this application.')
    const [files] = await connection.execute(
      `SELECT file.file_id, file.file_name, file.item_id,
              item.document_name, item.status AS item_status,
              dr.request_id, dr.status AS request_status
       FROM application_document_files file
       INNER JOIN application_document_items item ON item.item_id = file.item_id
       INNER JOIN application_document_requests dr ON dr.request_id = item.request_id
       WHERE file.is_current = 1 AND dr.application_id = ? AND dr.request_id = ?
         AND file.file_id IN (${normalizedFileIds.map(() => '?').join(',')})
       FOR UPDATE`,
      [applicationId, requestId, ...normalizedFileIds],
    )
    if (files.length !== normalizedFileIds.length) throw httpError(404, 'One or more application documents were not found.')
    if (files.some((file) => file.item_status !== 'ACCEPTED' || file.request_status !== 'COMPLETED')) {
      throw httpError(409, 'Only accepted documents from completed requests can be shared with a customer.')
    }

    const shares = []
    for (const file of files) {
      const [result] = await connection.execute(
        `INSERT INTO application_document_shares
          (application_id, request_id, file_id, shared_with_contact_id, shared_by, access_expires_at)
         VALUES (?, ?, ?, ?, ?, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 7 DAY))`,
        [applicationId, file.request_id, file.file_id, contactId, req.authUser.user_id],
      )
      const shareId = Number(result.insertId)
      shares.push({ shareId, fileId: Number(file.file_id), documentName: file.document_name })
      await recordDocumentEvent(connection, {
        requestId: file.request_id,
        itemId: file.item_id,
        fileId: file.file_id,
        shareId,
        actorUserId: req.authUser.user_id,
        eventCode: 'FILE_SHARED_WITH_CUSTOMER',
        details: { contactId, customerEmail: contact.email, documentName: file.document_name },
      })
    }
    if (contact.user_id) {
      await createNotification(connection, {
        userId: contact.user_id,
        type: 'APPLICATION_DOCUMENTS_SHARED',
        title: `Candidate documents shared: ${application.application_number}`,
        message: `${shares.length} document(s) were shared for ${application.job_title}.`,
        targetUrl: '/app/customer/document-shares',
      })
    }
    await connection.commit()
    transactionStarted = false

    let emailWarning
    if (contact.email) {
      try {
        await sendCustomerDocumentShareEmail({
          to: contact.email,
          candidateName: application.candidate_name,
          jobTitle: application.job_title,
          documentNames: shares.map((share) => share.documentName),
        })
      } catch (error) {
        console.error('Customer document-share email failed:', error?.code ?? error?.name ?? 'unknown error')
        emailWarning = `Documents were shared, but the customer email could not be delivered. ${error.message}`
      }
    } else {
      emailWarning = 'Documents were shared, but the customer contact has no email address.'
    }
    return res.status(201).json({
      message: 'Documents shared with the customer.',
      shares,
      emailSent: !emailWarning,
      ...(emailWarning ? { emailWarning } : {}),
    })
  } catch (error) {
    if (transactionStarted) await connection.rollback()
    return next(error)
  } finally {
    connection.release()
  }
}

export async function listCustomerDocumentShares(req, res, next) {
  try {
    if (!['CUSTOMER', 'ADMIN'].includes(req.authUser.role)) {
      throw httpError(403, 'Customer or Admin access required.')
    }
    const [shares] = await pool.execute(
      `SELECT share.share_id, share.application_id, share.status AS share_status,
              share.shared_at, share.access_expires_at,
              file.file_id, file.file_name, file.detected_mime_type,
              item.document_name, app.application_number,
              CONCAT_WS(' ', candidate.first_name, candidate.last_name) AS candidate_name,
              requirement.requirement_number, requirement.job_title,
              customer.company_name, sharer.full_name AS shared_by_name
       FROM application_document_shares share
       INNER JOIN customer_contacts recipient ON recipient.contact_id = share.shared_with_contact_id
       INNER JOIN application_document_files file ON file.file_id = share.file_id
       INNER JOIN application_document_items item ON item.item_id = file.item_id
       INNER JOIN applications app ON app.application_id = share.application_id
       INNER JOIN candidates candidate ON candidate.candidate_id = app.candidate_id
       INNER JOIN job_requirements requirement ON requirement.requirement_id = app.requirement_id
       INNER JOIN service_orders so ON so.service_order_id = requirement.service_order_id
       INNER JOIN agreements agreement ON agreement.agreement_id = so.agreement_id
       INNER JOIN customers customer ON customer.customer_id = agreement.customer_id
       INNER JOIN users sharer ON sharer.user_id = share.shared_by
       WHERE recipient.customer_id = agreement.customer_id
         AND share.status IN ('SHARED','VIEWED')
         AND share.access_expires_at > CURRENT_TIMESTAMP
         AND (
           (? = 'ADMIN')
           OR EXISTS (
             SELECT 1
             FROM customer_contacts viewer_contact
             INNER JOIN users viewer ON viewer.user_id = viewer_contact.user_id
             WHERE viewer_contact.user_id = ?
               AND viewer_contact.customer_id = agreement.customer_id
               AND viewer_contact.status = 'ACTIVE'
               AND viewer.role = 'CUSTOMER'
               AND viewer.status = 'ACTIVE'
           )
         )
       ORDER BY share.shared_at DESC, share.share_id DESC`,
      [req.authUser.role, req.authUser.user_id],
    )
    return res.json({
      shares: shares.map((share) => ({
        shareId: Number(share.share_id),
        applicationId: Number(share.application_id),
        applicationNumber: share.application_number,
        candidateName: share.candidate_name,
        requirementNumber: share.requirement_number,
        jobTitle: share.job_title,
        customerName: share.company_name,
        documentName: share.document_name,
        fileName: share.file_name,
        mimeType: share.detected_mime_type,
        status: share.share_status,
        sharedBy: share.shared_by_name,
        sharedAt: share.shared_at,
        expiresAt: share.access_expires_at,
      })),
    })
  } catch (error) {
    return next(error)
  }
}

export async function downloadCustomerSharedDocument(req, res, next) {
  try {
    if (!['CUSTOMER', 'ADMIN'].includes(req.authUser.role)) {
      throw httpError(403, 'Customer or Admin access required.')
    }
    const shareId = positiveId(req.params.shareId, 'document share ID')
    const [rows] = await pool.execute(
      `SELECT share.share_id, share.request_id, share.file_id,
              share.status AS share_status, share.access_expires_at,
              file.storage_key, file.file_name, file.detected_mime_type,
              item.item_id, recipient.customer_id
       FROM application_document_shares share
       INNER JOIN customer_contacts recipient ON recipient.contact_id = share.shared_with_contact_id
       INNER JOIN applications app ON app.application_id = share.application_id
       INNER JOIN job_requirements requirement ON requirement.requirement_id = app.requirement_id
       INNER JOIN service_orders so ON so.service_order_id = requirement.service_order_id
       INNER JOIN agreements agreement ON agreement.agreement_id = so.agreement_id
       INNER JOIN application_document_files file ON file.file_id = share.file_id
       INNER JOIN application_document_items item ON item.item_id = file.item_id
       WHERE share.share_id = ?
         AND (
           (? = 'ADMIN')
           OR EXISTS (
             SELECT 1
             FROM customer_contacts viewer_contact
             INNER JOIN users viewer ON viewer.user_id = viewer_contact.user_id
             WHERE viewer_contact.user_id = ?
               AND viewer_contact.customer_id = agreement.customer_id
               AND viewer_contact.status = 'ACTIVE'
               AND viewer.role = 'CUSTOMER'
               AND viewer.status = 'ACTIVE'
           )
         )
       LIMIT 1`,
      [shareId, req.authUser.role, req.authUser.user_id],
    )
    const share = rows[0]
    if (!share) throw httpError(404, 'Shared document not found.')
    const expiresAt = parseDatabaseDateTime(share.access_expires_at)
    if (share.share_status === 'REVOKED' || share.share_status === 'EXPIRED'
      || !expiresAt || expiresAt.getTime() <= Date.now()) {
      throw httpError(410, 'This document share has expired or been revoked.')
    }
    const fullPath = resolvePrivateStoragePath(share.storage_key)
    let fileStats
    try {
      fileStats = await stat(fullPath)
    } catch (error) {
      if (error.code === 'ENOENT') throw httpError(404, 'Shared document file is unavailable.')
      throw error
    }
    await pool.execute(
      `UPDATE application_document_shares
       SET status = 'VIEWED', viewed_at = COALESCE(viewed_at, CURRENT_TIMESTAMP)
       WHERE share_id = ? AND status = 'SHARED'`,
      [shareId],
    )
    await recordDocumentEvent(pool, {
      requestId: share.request_id,
      itemId: share.item_id,
      fileId: share.file_id,
      shareId,
      actorUserId: req.authUser.user_id,
      eventCode: 'CUSTOMER_VIEWED_SHARED_FILE',
      details: { customerId: share.customer_id },
    })
    res.setHeader('Content-Type', share.detected_mime_type)
    res.setHeader('Content-Length', fileStats.size)
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${String(share.file_name).replace(/[^a-zA-Z0-9._-]/g, '_')}"`,
    )
    return createReadStream(fullPath).pipe(res)
  } catch (error) {
    return next(error)
  }
}
