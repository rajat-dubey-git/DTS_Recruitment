import { pool } from '../config/db.js'
import { storeInvoiceDocument } from './invoice-document.js'
import {
  createNotification,
  notifyAssignedRecruiters,
} from '../notifications/notification.service.js'
import {
  listCustomerRequirements,
  submitCustomerRequirementRequest,
} from '../admin/requirement-intake.service.js'
import { assertCustomerCandidateDecisionAllowed } from './candidate-decisions.js'
import { shouldMarkRequirementFilled } from './requirement-capacity.js'
import { sendCandidateLifecycleEmail } from '../services/email.service.js'
import { parseDatabaseDateTime } from '../date-time.js'

export async function getCustomerRequirements(req, res, next) {
  try {
    return res.json(await listCustomerRequirements(req.authUser.user_id))
  } catch (error) {
    return next(error)
  }
}

export async function createCustomerRequirement(req, res, next) {
  try {
    return res.status(201).json(
      await submitCustomerRequirementRequest(req.authUser.user_id, req.body),
    )
  } catch (error) {
    return next(error)
  }
}

export async function getCustomerSharedCandidates(req, res, next) {
  try {
    const userId = req.authUser.user_id
    const isAdmin = req.authUser.role === 'ADMIN'

    let customerId = null
    if (!isAdmin) {
      const [contacts] = await pool.execute(
        `SELECT customer_id FROM customer_contacts
         WHERE user_id = ? AND status = 'ACTIVE'
         ORDER BY is_primary DESC LIMIT 1`,
        [userId],
      )
      if (contacts.length === 0) {
        return res.status(403).json({ message: 'No customer account linked to this user.' })
      }
      customerId = contacts[0].customer_id
    }

    let sql = `
      SELECT
        rs.share_id,
        rs.application_id,
        a.candidate_id,
        a.requirement_id,
        a.status AS application_status,
        rs.access_expires_at,
        CASE WHEN rs.access_expires_at > CURRENT_TIMESTAMP AND rs.status IN ('SHARED','VIEWED') THEN 1 ELSE 0 END AS is_accessible,
        TIMESTAMPDIFF(MINUTE, CURRENT_TIMESTAMP, rs.access_expires_at) AS minutes_remaining,
        rs.status AS share_status,
        (SELECT i.status
         FROM interviews i
         WHERE i.application_id = a.application_id
         ORDER BY i.round_number DESC
         LIMIT 1) AS latest_interview_status,
        r.requirement_number AS requirement_code,
        r.job_title,
        CONCAT_WS(' ', c.first_name, c.last_name) AS candidate_name,
        c.total_experience_years,
        CONCAT_WS(', ', c.current_city, c.current_state) AS current_location,
        c.expected_ctc,
        c.notice_period_days,
        cd.verification_status AS resume_verification_status,
        cd.malware_scan_status AS resume_malware_scan_status,
        (SELECT GROUP_CONCAT(s.skill_name ORDER BY s.skill_name SEPARATOR ', ')
         FROM candidate_skills cs
         JOIN skills s ON s.skill_id = cs.skill_id
         WHERE cs.candidate_id = c.candidate_id) AS primary_skills,
        latest_decision.decision AS customer_decision,
        latest_decision.notes AS decision_notes,
        CASE WHEN latest_decision.decision IN ('SHORTLIST', 'REJECT', 'SCREENING_REJECTED') THEN 1 ELSE 0 END AS decision_is_final,
        cust.company_name
      FROM resume_shares rs
      JOIN applications a ON a.application_id = rs.application_id
      JOIN candidates c ON c.candidate_id = a.candidate_id
      JOIN candidate_documents cd
        ON cd.document_id = rs.document_id AND cd.candidate_id = c.candidate_id
      JOIN job_requirements r ON r.requirement_id = a.requirement_id
      JOIN service_orders so ON so.service_order_id = r.service_order_id
      JOIN agreements agreement ON agreement.agreement_id = so.agreement_id
      JOIN customers cust ON cust.customer_id = agreement.customer_id
      LEFT JOIN customer_candidate_decisions latest_decision
        ON latest_decision.decision_id = (
          SELECT MAX(d.decision_id)
          FROM customer_candidate_decisions d
          INNER JOIN resume_shares decision_share ON decision_share.share_id = d.share_id
          WHERE decision_share.application_id = a.application_id
            AND d.customer_id = agreement.customer_id
        )
      WHERE 1=1
    `
    const params = []

    if (!isAdmin && customerId) {
      sql += ` AND agreement.customer_id = ?`
      params.push(customerId)
    }
    sql += ` AND rs.share_id = (
      SELECT MAX(latest_share.share_id)
      FROM resume_shares latest_share
      WHERE latest_share.application_id = rs.application_id
    )`

    sql += ` ORDER BY rs.shared_at DESC`

    const [shares] = await pool.execute(sql, params)
    res.set('Cache-Control', 'no-store')
    return res.json({ candidates: shares })
  } catch (error) {
    return next(error)
  }
}

export async function getCustomerSharedCandidateDetails(req, res, next) {
  try {
    const shareId = Number(req.params.shareId)
    if (!Number.isSafeInteger(shareId) || shareId < 1) {
      throw Object.assign(new Error('Invalid shared candidate ID.'), { statusCode: 400 })
    }

    const params = [shareId]
    let customerCondition = ''
    if (req.authUser.role !== 'ADMIN') {
      const customerId = await getCustomerIdForUser(req.authUser.user_id)
      if (!customerId) {
        return res.status(403).json({ message: 'No customer account is linked to this user.' })
      }
      customerCondition = ' AND agreement.customer_id = ?'
      params.push(customerId)
    }

    const [shares] = await pool.execute(
      `SELECT c.candidate_id, c.candidate_code, c.first_name, c.last_name, c.email, c.mobile,
              c.current_city, c.current_state, c.total_experience_years, c.current_ctc,
              c.expected_ctc, c.notice_period_days, c.profile_summary
       FROM resume_shares rs
       INNER JOIN applications a ON a.application_id = rs.application_id
       INNER JOIN candidates c ON c.candidate_id = a.candidate_id
       INNER JOIN job_requirements r ON r.requirement_id = a.requirement_id
       INNER JOIN service_orders so ON so.service_order_id = r.service_order_id
       INNER JOIN agreements agreement ON agreement.agreement_id = so.agreement_id
       WHERE rs.share_id = ?
         AND rs.status IN ('SHARED', 'VIEWED')
         AND rs.access_expires_at > CURRENT_TIMESTAMP
         AND rs.share_id = (
           SELECT MAX(latest_share.share_id)
           FROM resume_shares latest_share
           WHERE latest_share.application_id = rs.application_id
         )${customerCondition}
       LIMIT 1`,
      params,
    )
    const candidate = shares[0]
    if (!candidate) {
      return res.status(404).json({ message: 'Candidate details are no longer available for this share.' })
    }

    const [[education], [experience], [skills]] = await Promise.all([
      pool.execute(
        `SELECT education_id, qualification, specialization, institution,
                passing_year, grade_or_percentage
         FROM candidate_education
         WHERE candidate_id = ?
         ORDER BY passing_year DESC, education_id DESC`,
        [candidate.candidate_id],
      ),
      pool.execute(
        `SELECT experience_id, employer_name, designation, start_date, end_date, is_current
         FROM candidate_experience
         WHERE candidate_id = ?
         ORDER BY start_date DESC, experience_id DESC`,
        [candidate.candidate_id],
      ),
      pool.execute(
        `SELECT cs.skill_id, s.skill_name, s.skill_category,
                cs.experience_years, cs.proficiency
         FROM candidate_skills cs
         INNER JOIN skills s ON s.skill_id = cs.skill_id
         WHERE cs.candidate_id = ?
         ORDER BY s.skill_name`,
        [candidate.candidate_id],
      ),
    ])

    return res.json({ candidate, education, experience, skills })
  } catch (error) {
    return next(error)
  }
}

async function getCustomerIdForUser(userId) {
  const [rows] = await pool.execute(
    `SELECT customer_id
     FROM customer_contacts
     WHERE user_id = ? AND status = 'ACTIVE'
     ORDER BY is_primary DESC
     LIMIT 1`,
    [userId],
  )
  return rows[0]?.customer_id || null
}

export async function listCustomerJobProfiles(req, res, next) {
  try {
    const customerId = await getCustomerIdForUser(req.authUser.user_id)
    if (!customerId) return res.status(403).json({ message: 'No customer account is linked to this user.' })
    const [jobProfiles] = await pool.execute(
      `SELECT jp.job_profile_id, jp.profile_code, jp.profile_name, jp.category,
              jp.default_experience_min, jp.default_experience_max, jp.status,
              COALESCE((
                SELECT SUM(r.headcount)
                FROM job_requirements r
                INNER JOIN service_orders so ON so.service_order_id = r.service_order_id
                INNER JOIN agreements a ON a.agreement_id = so.agreement_id
                WHERE r.job_profile_id = jp.job_profile_id
                  AND a.customer_id = ?
                  AND r.status IN ('OPEN', 'ON_HOLD')
              ), 0) AS headcount
       FROM job_profiles jp
       WHERE jp.status = 'ACTIVE'
       ORDER BY jp.profile_name, jp.job_profile_id`,
      [customerId],
    )
    return res.json({ jobProfiles })
  } catch (error) {
    return next(error)
  }
}

export async function listCustomerRecruiters(req, res, next) {
  try {
    const customerId = await getCustomerIdForUser(req.authUser.user_id)
    if (!customerId) return res.status(403).json({ message: 'No customer account is linked to this user.' })
    const [recruiters] = await pool.execute(
      `SELECT ra.assignment_id, ra.assignment_role, ra.assigned_at,
              r.requirement_id, r.requirement_number, r.job_title,
              u.full_name, u.email
       FROM requirement_assignments ra
       INNER JOIN users u ON u.user_id = ra.recruiter_id AND u.role = 'RECRUITER'
       INNER JOIN job_requirements r ON r.requirement_id = ra.requirement_id
       INNER JOIN service_orders so ON so.service_order_id = r.service_order_id
       INNER JOIN agreements a ON a.agreement_id = so.agreement_id
       WHERE a.customer_id = ? AND ra.unassigned_at IS NULL AND u.status = 'ACTIVE'
       ORDER BY r.created_at DESC, ra.assignment_role, u.full_name`,
      [customerId],
    )
    return res.json({ recruiters })
  } catch (error) {
    return next(error)
  }
}

export async function listCustomerInterviews(req, res, next) {
  try {
    const customerId = await getCustomerIdForUser(req.authUser.user_id)
    if (!customerId) return res.status(403).json({ message: 'No customer account is linked to this user.' })
    const [interviews] = await pool.execute(
      `SELECT i.interview_id, i.round_number, i.interview_type,
              i.scheduled_start, i.scheduled_end, i.location_or_link, i.status,
              a.application_number, r.requirement_number, r.job_title,
              CONCAT_WS(' ', candidate.first_name, candidate.last_name) AS candidate_name,
              interviewer.full_name AS interviewer_name
       FROM interviews i
       INNER JOIN applications a ON a.application_id = i.application_id
       INNER JOIN candidates candidate ON candidate.candidate_id = a.candidate_id
       INNER JOIN job_requirements r ON r.requirement_id = a.requirement_id
       INNER JOIN service_orders so ON so.service_order_id = r.service_order_id
       INNER JOIN agreements agreement ON agreement.agreement_id = so.agreement_id
       LEFT JOIN users interviewer ON interviewer.user_id = i.interviewer_user_id
       WHERE agreement.customer_id = ?
         AND EXISTS (
           SELECT 1
           FROM resume_shares rs
           INNER JOIN customer_contacts cc ON cc.contact_id = rs.shared_with_contact_id
           WHERE rs.application_id = a.application_id
             AND cc.customer_id = agreement.customer_id
             AND cc.status = 'ACTIVE'
             AND rs.status IN ('SHARED', 'VIEWED')
         )
       ORDER BY i.scheduled_start DESC, i.interview_id DESC
       LIMIT 250`,
      [customerId],
    )
    return res.json({ interviews })
  } catch (error) {
    return next(error)
  }
}

export async function listCustomerInvoices(req, res, next) {
  try {
    let customerId = null
    if (req.authUser.role !== 'ADMIN') {
      customerId = await getCustomerIdForUser(req.authUser.user_id)
      if (!customerId) return res.status(403).json({ message: 'No customer account is linked to this user.' })
    }

    let sql = `
      SELECT i.invoice_id, i.invoice_number, i.invoice_type, i.invoice_date, i.due_date,
             i.service_period_start, i.service_period_end, i.subtotal, i.discount_amount,
             i.tax_total, i.total_amount, i.status,
             so.order_number, c.company_name
      FROM invoices i
      JOIN service_orders so ON so.service_order_id = i.service_order_id
      JOIN agreements a ON a.agreement_id = so.agreement_id
      JOIN customers c ON c.customer_id = a.customer_id
      WHERE 1=1
    `
    const params = []
    if (customerId) {
      sql += ' AND c.customer_id = ?'
      params.push(customerId)
      sql += " AND i.status = 'ISSUED'"
    }
    sql += ' ORDER BY i.invoice_date DESC, i.invoice_id DESC'
    const [invoices] = await pool.execute(sql, params)
    return res.json({ invoices })
  } catch (error) {
    return next(error)
  }
}

export async function downloadCustomerInvoice(req, res, next) {
  try {
    const invoiceId = Number(req.params.invoiceId)
    if (!Number.isSafeInteger(invoiceId) || invoiceId < 1) {
      return res.status(400).json({ message: 'Invalid invoice ID.' })
    }

    let customerId = null
    if (req.authUser.role !== 'ADMIN') {
      customerId = await getCustomerIdForUser(req.authUser.user_id)
      if (!customerId) return res.status(403).json({ message: 'No customer account is linked to this user.' })
    }

    let sql = `
      SELECT i.*, c.company_name, a.agreement_number, so.order_number
      FROM invoices i
      JOIN service_orders so ON so.service_order_id = i.service_order_id
      JOIN agreements a ON a.agreement_id = so.agreement_id
      JOIN customers c ON c.customer_id = a.customer_id
      WHERE i.invoice_id = ?
    `
    const params = [invoiceId]
    if (customerId) {
      sql += ' AND c.customer_id = ?'
      params.push(customerId)
      sql += " AND i.status = 'ISSUED'"
    }
    const [rows] = await pool.execute(sql, params)
    if (!rows[0]) return res.status(404).json({ message: 'Invoice not found.' })
    const invoice = rows[0]
    const [items] = await pool.execute(
      `SELECT description, quantity, unit_price, tax_rate, taxable_value, tax_amount, line_total
       FROM invoice_items
       WHERE invoice_id = ?
       ORDER BY item_id`,
      [invoiceId],
    )

    const archivedDocument = await storeInvoiceDocument(invoice, items)
    res.setHeader('Content-Type', 'application/pdf')
    return res.download(archivedDocument.absolutePath, archivedDocument.fileName, (error) => {
      if (error) next(error)
    })
  } catch (error) {
    return next(error)
  }
}

export async function submitCandidateDecision(req, res, next) {
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()

    const shareId = Number(req.params.shareId)
    const decision = req.body?.decision
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : ''
    if (!Number.isSafeInteger(shareId) || shareId < 1) throw Object.assign(new Error('Invalid share ID.'), { statusCode: 400 })
    if (!['SCREENING_PASSED', 'SCREENING_REJECTED', 'SHORTLIST', 'REJECT', 'HOLD'].includes(decision)) {
      throw Object.assign(new Error('Select a valid screening or interview decision.'), { statusCode: 400 })
    }
    if (notes.length > 1000) throw Object.assign(new Error('Notes must be 1,000 characters or fewer.'), { statusCode: 400 })

    const [shares] = await connection.execute(
      `SELECT rs.share_id, rs.status AS share_status, rs.access_expires_at,
              a.application_id, a.status AS application_status,
              (SELECT i.status
               FROM interviews i
               WHERE i.application_id = a.application_id
               ORDER BY i.round_number DESC
               LIMIT 1) AS latest_interview_status,
              c.email AS candidate_email, CONCAT_WS(' ', c.first_name, c.last_name) AS candidate_name,
              c.user_id AS candidate_user_id, candidate_user.status AS candidate_user_status,
              r.requirement_id, r.requirement_number, r.job_title,
              r.headcount AS requirement_headcount, r.status AS requirement_status,
              cc.customer_id,
              (SELECT d.decision
               FROM customer_candidate_decisions d
               INNER JOIN resume_shares decision_share ON decision_share.share_id = d.share_id
               WHERE decision_share.application_id = a.application_id
                 AND d.customer_id = cc.customer_id
               ORDER BY d.decision_id DESC
               LIMIT 1) AS previous_customer_decision,
              owner.full_name AS recruiter_name, owner.email AS recruiter_email
       FROM resume_shares rs
       JOIN applications a ON a.application_id = rs.application_id
       JOIN candidates c ON c.candidate_id = a.candidate_id
       LEFT JOIN users candidate_user ON candidate_user.user_id = c.user_id
       LEFT JOIN users owner ON owner.user_id = a.recruiter_id
       JOIN job_requirements r ON r.requirement_id = a.requirement_id
       JOIN customer_contacts cc ON cc.contact_id = rs.shared_with_contact_id
       WHERE rs.share_id = ?
       FOR UPDATE`,
      [shareId],
    )
    if (shares.length === 0) throw Object.assign(new Error('Shared candidate record not found.'), { statusCode: 404 })

    const share = shares[0]
    if (req.authUser.role !== 'ADMIN') {
      const [contacts] = await connection.execute(
        `SELECT customer_id FROM customer_contacts
         WHERE user_id = ? AND customer_id = ? AND status = 'ACTIVE'`,
        [req.authUser.user_id, share.customer_id],
      )
      if (contacts.length === 0) {
        throw Object.assign(new Error('You do not have permission to act on this share.'), { statusCode: 403 })
      }
    }
    assertCustomerCandidateDecisionAllowed({
      currentDecision: share.previous_customer_decision,
      applicationStatus: share.application_status,
      latestInterviewStatus: share.latest_interview_status,
      nextDecision: decision,
    })
    if (share.application_status === 'APPLIED') {
      const expiry = share.access_expires_at
        ? parseDatabaseDateTime(share.access_expires_at)?.getTime() ?? 0
        : 0
      if (!['SHARED', 'VIEWED'].includes(share.share_status)
        || !Number.isFinite(expiry) || expiry <= Date.now()) {
        throw Object.assign(new Error('This resume share has expired or is no longer active.'), { statusCode: 410 })
      }
    } else if (share.share_status === 'REVOKED') {
      throw Object.assign(new Error('This resume share was revoked and cannot receive a decision.'), { statusCode: 410 })
    }

    await connection.execute(
      `INSERT INTO customer_candidate_decisions
        (share_id, customer_id, decided_by, decision, notes)
       VALUES (?, ?, ?, ?, ?)`,
      [shareId, share.customer_id, req.authUser.user_id, decision, notes || null],
    )
    const nextStatus = {
      SCREENING_PASSED: 'SCREENING',
      SCREENING_REJECTED: 'REJECTED',
      SHORTLIST: 'SHORTLISTED',
      REJECT: 'REJECTED',
    }[decision] ?? null
    const decisionLabel = {
      SCREENING_PASSED: 'passed screening',
      SCREENING_REJECTED: 'rejected at screening',
      SHORTLIST: 'shortlisted after interview',
      REJECT: 'rejected after interview',
      HOLD: 'put on hold',
    }[decision]
    if (nextStatus && nextStatus !== share.application_status) {
      await connection.execute(
        'UPDATE applications SET status = ? WHERE application_id = ?',
        [nextStatus, share.application_id],
      )
      await connection.execute(
        `INSERT INTO application_status_history
         (application_id, old_status, new_status, changed_by, change_reason)
         VALUES (?, ?, ?, ?, ?)`,
        [
          share.application_id,
          share.application_status,
          nextStatus,
          req.authUser.user_id,
          (notes || `Customer ${decisionLabel}.`).slice(0, 500),
        ],
      )
    }
    let requirementFilled = false
    if (decision === 'SHORTLIST') {
      const [shortlistedApplications] = await connection.execute(
        `SELECT COUNT(*) AS shortlisted_count
         FROM applications
         WHERE requirement_id = ? AND status = 'SHORTLISTED'`,
        [share.requirement_id],
      )
      if (shouldMarkRequirementFilled(
        share.requirement_status,
        share.requirement_headcount,
        shortlistedApplications[0].shortlisted_count,
      )) {
        const [result] = await connection.execute(
          `UPDATE job_requirements
           SET status = 'FILLED'
           WHERE requirement_id = ? AND status = 'OPEN'`,
          [share.requirement_id],
        )
        requirementFilled = result.affectedRows > 0
      }
    }
    if (share.candidate_user_id && share.candidate_user_status === 'ACTIVE') {
      await createNotification(connection, {
        userId: share.candidate_user_id,
        type: 'CUSTOMER_CANDIDATE_DECISION',
        title: `Customer reviewed your application: ${share.requirement_number}`,
        message: `The customer ${decisionLabel} for ${share.job_title}.`,
        targetUrl: '/app/candidate/applications',
      })
    }
    await notifyAssignedRecruiters(connection, share.requirement_id, {
      type: 'CUSTOMER_CANDIDATE_DECISION',
      title: `Customer decision: ${share.requirement_number}`,
      message: `${share.candidate_name} was ${decisionLabel} for ${share.job_title}.`,
      targetUrl: '/app/recruiter/applications',
    })

    await connection.commit()
    const email = await sendCandidateLifecycleEmail({
      to: share.candidate_email,
      candidateName: share.candidate_name,
      recruiterName: share.recruiter_name,
      recruiterEmail: share.recruiter_email,
      subject: `Customer decision: ${share.job_title}`,
      message: `The customer reviewed your profile for ${share.job_title} (${share.requirement_number}) and ${decisionLabel}.${notes ? ` Customer note: ${notes}` : ''}`,
    })
    const responseMessage = requirementFilled
      ? 'Candidate shortlisted after interview. Requirement marked filled because shortlisted candidates reached the headcount.'
      : {
        SCREENING_PASSED: 'Candidate passed screening; the recruiter can now schedule an interview.',
        SCREENING_REJECTED: 'Candidate rejected at screening.',
        SHORTLIST: 'Candidate shortlisted after interview.',
        REJECT: 'Candidate rejected after interview.',
        HOLD: 'Candidate put on hold.',
      }[decision]
    return res.json({
      message: responseMessage,
      decision,
      requirementFilled,
      emailSent: email.sent,
      emailWarning: email.warning,
    })
  } catch (error) {
    await connection.rollback()
    return next(error)
  } finally {
    connection.release()
  }
}
