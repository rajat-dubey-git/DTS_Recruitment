import bcrypt from 'bcryptjs'
import { randomBytes } from 'node:crypto'

function accountError(statusCode, message) {
  return Object.assign(new Error(message), { statusCode })
}

function emailNamePart(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

export function candidateLoginEmail(firstName, lastName, candidateId, suffix = 0) {
  const nameParts = `${firstName || ''} ${lastName || ''}`.trim().split(/\s+/).filter(Boolean)
  const first = emailNamePart(nameParts[0])
  const last = nameParts.length > 1 ? emailNamePart(nameParts.at(-1)) : ''
  const base = first && last
    ? `${first}.${last}`
    : first || last || `candidate.${candidateId}`
  const suffixText = suffix > 0 ? `.${suffix}` : ''
  const localPart = `${base.slice(0, Math.max(1, 64 - suffixText.length))}${suffixText}`
  return `${localPart}@dtsshore.com`
}

export function generateCandidateTemporaryPassword() {
  return randomBytes(32).toString('base64url')
}

export async function ensureCandidateLoginAccount(connection, candidate) {
  if (candidate.user_id) {
    if (candidate.user_role && candidate.user_role !== 'CANDIDATE') {
      throw accountError(409, 'The candidate profile is linked to a non-candidate account.')
    }
    return {
      userId: Number(candidate.user_id),
      email: candidate.user_email,
      userStatus: candidate.user_status,
      created: false,
    }
  }

  const personalEmail = String(candidate.email || '').trim().toLowerCase()
  if (!personalEmail || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(personalEmail)) {
    throw accountError(409, 'A valid candidate personal email is required before selection.')
  }

  if (!/^[+]?[0-9]{7,15}$/.test(String(candidate.mobile || '').trim())) {
    throw accountError(409, 'A valid candidate mobile number is required before selection.')
  }

  const [existingUsers] = await connection.execute(
    `SELECT user_id, role, email, status
     FROM users
     WHERE LOWER(email) = ?
     LIMIT 1
     FOR UPDATE`,
    [personalEmail],
  )
  const existingCandidateUser = existingUsers.find((user) => user.role === 'CANDIDATE')
  if (existingCandidateUser) {
    await connection.execute(
      'UPDATE candidates SET user_id = ?, updated_at = CURRENT_TIMESTAMP WHERE candidate_id = ? AND user_id IS NULL',
      [existingCandidateUser.user_id, candidate.candidate_id],
    )
    return {
      userId: Number(existingCandidateUser.user_id),
      email: existingCandidateUser.email,
      userStatus: existingCandidateUser.status,
      created: false,
    }
  }

  const mobile = String(candidate.mobile).trim()
  const initialPassword = generateCandidateTemporaryPassword()
  const passwordHash = await bcrypt.hash(initialPassword, 12)
  const fullName = [candidate.first_name, candidate.last_name]
    .filter(Boolean)
    .join(' ')
    .trim()
    .slice(0, 100)

  for (let suffix = 0; Number.isSafeInteger(suffix); suffix += 1) {
    const email = candidateLoginEmail(
      candidate.first_name,
      candidate.last_name,
      candidate.candidate_id,
      suffix,
    )
    const [existingEmails] = await connection.execute(
      'SELECT user_id FROM users WHERE email = ? LIMIT 1 FOR UPDATE',
      [email],
    )
    if (existingEmails[0]) continue

    try {
      const [result] = await connection.execute(
        `INSERT INTO users
          (full_name, email, mobile, password_hash, must_change_password, role, status)
         VALUES (?, ?, ?, ?, 1, 'CANDIDATE', 'ACTIVE')`,
        [
          fullName,
          email,
          mobile,
          passwordHash,
        ],
      )
      const userId = Number(result.insertId)
      await connection.execute(
        'UPDATE candidates SET user_id = ?, updated_at = CURRENT_TIMESTAMP WHERE candidate_id = ? AND user_id IS NULL',
        [userId, candidate.candidate_id],
      )
      return { userId, email, userStatus: 'ACTIVE', created: true, initialPassword }
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') continue
      throw error
    }
  }

  throw accountError(409, 'Unable to allocate a unique candidate login email.')
}
