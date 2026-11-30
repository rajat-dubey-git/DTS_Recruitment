import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pool } from '../config/db.js'
import { ensurePrivateStorageDirectory, removePrivateFile } from '../agreements/document-storage.js'
import { normalizeRequirementSkills } from '../admin/requirement-skills.js'

const MAX_BATCH_SIZE = 10
const MAX_RESUME_BYTES = 10 * 1024 * 1024

function httpError(statusCode, message) {
  return Object.assign(new Error(message), { statusCode })
}

function text(value, label, maxLength, { required = false } = {}) {
  if (value === undefined || value === null) value = ''
  if (typeof value !== 'string') throw httpError(400, `${label} must be text.`)
  const normalized = value.trim()
  if (required && !normalized) throw httpError(400, `${label} is required.`)
  if (normalized.length > maxLength) throw httpError(400, `${label} must be ${maxLength} characters or fewer.`)
  return normalized || null
}

function decimal(value, label, max, { integer = false } = {}) {
  if (value === undefined || value === null || value === '') return null
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > max || (integer && !Number.isSafeInteger(parsed))) {
    throw httpError(400, `${label} must be between 0 and ${max}${integer ? ' using whole numbers' : ''}.`)
  }
  return parsed
}

function normalizeBatch(candidates, files) {
  if (!Array.isArray(candidates) || candidates.length < 1 || candidates.length > MAX_BATCH_SIZE) {
    throw httpError(400, `Add between 1 and ${MAX_BATCH_SIZE} candidates per batch.`)
  }
  if (!Array.isArray(files) || files.length !== candidates.length) {
    throw httpError(400, 'Upload one PDF resume for each candidate.')
  }

  const seenEmails = new Set()
  return candidates.map((candidate, index) => {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      throw httpError(400, `Candidate ${index + 1} is invalid.`)
    }
    const firstName = text(candidate.firstName, `Candidate ${index + 1} first name`, 60, { required: true })
    const lastName = text(candidate.lastName, `Candidate ${index + 1} last name`, 60)
    const email = text(candidate.email, `Candidate ${index + 1} email`, 150, { required: true }).toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw httpError(400, `Candidate ${index + 1} email is invalid.`)
    }
    if (seenEmails.has(email)) throw httpError(400, 'Candidate email addresses must be unique within a batch.')
    seenEmails.add(email)

    const mobile = text(candidate.mobile, `Candidate ${index + 1} mobile`, 15, { required: true })
    if (!/^[+]?[0-9]{7,15}$/.test(mobile)) throw httpError(400, `Candidate ${index + 1} mobile number is invalid.`)

    const resume = files[index]
    if (!resume || resume.mimetype !== 'application/pdf'
      || !/\.pdf$/i.test(resume.originalname || '')
      || !Buffer.isBuffer(resume.buffer)
      || resume.buffer.length < 5
      || resume.buffer.subarray(0, 5).toString('ascii') !== '%PDF-'
      || resume.size > MAX_RESUME_BYTES) {
      throw httpError(400, `Candidate ${index + 1} must have a valid PDF resume up to 10 MB.`)
    }

    return {
      firstName,
      lastName,
      email,
      mobile,
      currentCity: text(candidate.currentCity, `Candidate ${index + 1} city`, 100),
      currentState: text(candidate.currentState, `Candidate ${index + 1} state`, 100),
      totalExperienceYears: decimal(candidate.totalExperienceYears, `Candidate ${index + 1} experience`, 999.9),
      currentCtc: decimal(candidate.currentCtc, `Candidate ${index + 1} current CTC`, 9999999999.99),
      expectedCtc: decimal(candidate.expectedCtc, `Candidate ${index + 1} expected CTC`, 9999999999.99),
      noticePeriodDays: decimal(candidate.noticePeriodDays, `Candidate ${index + 1} notice period`, 65535, { integer: true }),
      profileSummary: text(candidate.profileSummary, `Candidate ${index + 1} summary`, 5000),
      skills: normalizeRequirementSkills(candidate.skills),
      resume,
    }
  })
}

function storedFileName(originalName) {
  const basename = path.posix.basename(String(originalName).replace(/\\/g, '/'))
  return basename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-255) || 'resume.pdf'
}

async function attachCandidateSkills(connection, candidateId, skills) {
  for (const skillName of skills) {
    const [existing] = await connection.execute(
      `SELECT skill_id FROM skills
       WHERE LOWER(TRIM(skill_name)) = LOWER(?) LIMIT 1 FOR UPDATE`,
      [skillName],
    )
    let skillId = existing[0]?.skill_id
    if (!skillId) {
      const [created] = await connection.execute(
        'INSERT INTO skills (skill_name, skill_category) VALUES (?, NULL)',
        [skillName],
      )
      skillId = created.insertId
    }
    await connection.execute(
      `INSERT INTO candidate_skills
        (candidate_id, skill_id, experience_years, proficiency)
       VALUES (?, ?, NULL, NULL)
       ON DUPLICATE KEY UPDATE candidate_id = VALUES(candidate_id)`,
      [candidateId, skillId],
    )
  }
}

export async function createRecruiterCandidateBatch(userId, candidateInput, files) {
  const candidates = normalizeBatch(candidateInput, files)
  const connection = await pool.getConnection()
  const storedPaths = []
  const created = []
  try {
    await connection.beginTransaction()
    const emails = candidates.map((candidate) => candidate.email)
    const [existing] = await connection.execute(
      `SELECT email FROM candidates WHERE email IN (${emails.map(() => '?').join(',')})`,
      emails,
    )
    if (existing.length) {
      throw httpError(409, `A candidate profile already exists for ${existing[0].email}.`)
    }

    for (const candidate of candidates) {
      const candidateCode = `CAN-${new Date().getFullYear()}-${randomBytes(8).toString('hex').toUpperCase()}`
      const [result] = await connection.execute(
        `INSERT INTO candidates
          (candidate_code, first_name, last_name, email, mobile, current_city,
           current_state, total_experience_years, current_ctc, expected_ctc,
           notice_period_days, source, profile_summary, status, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RECRUITER_ADDED', ?, 'NEW', ?)`,
        [
          candidateCode,
          candidate.firstName,
          candidate.lastName,
          candidate.email,
          candidate.mobile,
          candidate.currentCity,
          candidate.currentState,
          candidate.totalExperienceYears,
          candidate.currentCtc,
          candidate.expectedCtc,
          candidate.noticePeriodDays,
          candidate.profileSummary,
          userId,
        ],
      )
      const candidateId = Number(result.insertId)
      const relativeDirectory = path.join('candidates', String(candidateId), 'resumes')
      const directory = await ensurePrivateStorageDirectory(relativeDirectory)
      const fileName = `${randomUUID()}.pdf`
      const absolutePath = path.join(directory, fileName)
      await writeFile(absolutePath, candidate.resume.buffer, { flag: 'wx' })
      storedPaths.push(absolutePath)
      const storageKey = path.join(relativeDirectory, fileName)
      const sha256 = createHash('sha256').update(candidate.resume.buffer).digest('hex')

      await connection.execute(
        `INSERT INTO candidate_documents
          (candidate_id, document_type, file_name, file_path, is_current,
           verification_status, uploaded_by, file_size_bytes, detected_mime_type,
           sha256, malware_scan_status)
         VALUES (?, 'RESUME', ?, ?, 1, 'PENDING', ?, ?, 'application/pdf', ?, 'PENDING')`,
        [candidateId, storedFileName(candidate.resume.originalname), storageKey, userId, candidate.resume.size, sha256],
      )
      await attachCandidateSkills(connection, candidateId, candidate.skills)
      created.push({ candidateId, candidateCode, fullName: [candidate.firstName, candidate.lastName].filter(Boolean).join(' ') })
    }

    await connection.commit()
    return { candidates: created, createdCount: created.length }
  } catch (error) {
    await connection.rollback()
    await Promise.all(storedPaths.map((filePath) => removePrivateFile(filePath)))
    throw error
  } finally {
    connection.release()
  }
}
