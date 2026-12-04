import bcrypt from 'bcryptjs'
import { pool } from '../config/db.js'
import { generateCandidateTemporaryPassword } from '../candidate/account-provisioning.js'
import { sendCandidateAccountCredentialsEmail } from '../services/email.service.js'

function httpError(statusCode, message) {
  return Object.assign(new Error(message), { statusCode })
}

export async function resendCandidateCredentials(candidateId, adminUserId, ipAddress) {
  const connection = await pool.getConnection()
  let transactionStarted = false
  try {
    await connection.beginTransaction()
    transactionStarted = true
    const [rows] = await connection.execute(
      `SELECT c.email AS personal_email,
              CONCAT_WS(' ', c.first_name, c.last_name) AS candidate_name,
              u.user_id, u.email AS login_email, u.must_change_password,
              u.role, u.status
       FROM candidates c
       INNER JOIN users u ON u.user_id = c.user_id
       WHERE c.candidate_id = ?
       LIMIT 1
       FOR UPDATE`,
      [candidateId],
    )
    const account = rows[0]
    if (!account || account.role !== 'CANDIDATE') {
      throw httpError(404, 'Candidate account not found.')
    }
    if (account.status !== 'ACTIVE' || !account.must_change_password) {
      throw httpError(409, 'Credentials can only be resent while first-login password change is still required.')
    }
    if (!account.personal_email) {
      throw httpError(409, 'The candidate has no personal email address recorded.')
    }

    const initialPassword = generateCandidateTemporaryPassword()
    const passwordHash = await bcrypt.hash(initialPassword, 12)
    let emailSent = false
    let emailWarning
    try {
      await sendCandidateAccountCredentialsEmail({
        to: account.personal_email,
        candidateName: account.candidate_name,
        loginEmail: account.login_email,
        initialPassword,
      })
      emailSent = true
    } catch (error) {
      console.error('Candidate credential resend failed:', error?.code ?? error?.name ?? 'unknown error')
      emailWarning = `Credentials could not be delivered. ${error.message}`
    }
    if (emailSent) {
      await connection.execute(
        'UPDATE users SET password_hash = ? WHERE user_id = ? AND must_change_password = 1',
        [passwordHash, account.user_id],
      )
    }

    await connection.execute(
      `INSERT INTO audit_logs
        (actor_user_id, action_code, entity_name, entity_id, new_values, ip_address)
       VALUES (?, 'CANDIDATE_CREDENTIALS_RESEND_ATTEMPTED', 'candidates', ?, ?, ?)`,
      [
        adminUserId,
        String(candidateId),
        JSON.stringify({ email_sent: emailSent }),
        ipAddress || null,
      ],
    )
    await connection.commit()
    transactionStarted = false
    return {
      emailSent,
      ...(emailWarning ? { emailWarning } : {}),
      message: emailSent ? 'Candidate credentials were resent.' : 'Credential resend was recorded but email delivery failed.',
    }
  } catch (error) {
    if (transactionStarted) await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}
