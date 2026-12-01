import { pool } from '../config/db.js'

const requestTypes = new Set(['GENERAL', 'HEADCOUNT_INCREASE', 'PORTAL_ISSUE', 'OTHER'])
const requestStatuses = new Set(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'])

function httpError(statusCode, message) {
  return Object.assign(new Error(message), { statusCode })
}

function positiveId(value, label) {
  const id = Number(value)
  if (!Number.isSafeInteger(id) || id < 1) {
    throw httpError(400, `${label} must be a positive integer.`)
  }
  return id
}

function pageNumber(value, fallback, maximum = Number.MAX_SAFE_INTEGER) {
  const number = Number(value)
  if (!Number.isSafeInteger(number) || number < 0) return fallback
  return Math.min(number, maximum)
}

async function getVisibleRequirements(user) {
  if (user.role === 'ADMIN') {
    return []
  }

  if (user.role === 'CUSTOMER') {
    const [contacts] = await pool.execute(
      `SELECT customer_id FROM customer_contacts
       WHERE user_id = ? AND status = 'ACTIVE'
       ORDER BY is_primary DESC LIMIT 1`,
      [user.user_id],
    )
    if (!contacts[0]) throw httpError(403, 'No active customer account is linked to this user.')

    const [requirements] = await pool.execute(
      `SELECT r.requirement_id, r.requirement_number, r.job_title, c.company_name
       FROM job_requirements r
       INNER JOIN service_orders so ON so.service_order_id = r.service_order_id
       INNER JOIN agreements a ON a.agreement_id = so.agreement_id
       INNER JOIN customers c ON c.customer_id = a.customer_id
       WHERE a.customer_id = ?
       ORDER BY r.created_at DESC, r.requirement_id DESC`,
      [contacts[0].customer_id],
    )
    return requirements
  }

  if (user.role === 'RECRUITER') {
    const [requirements] = await pool.execute(
      `SELECT r.requirement_id, r.requirement_number, r.job_title, c.company_name
       FROM requirement_assignments ra
       INNER JOIN job_requirements r ON r.requirement_id = ra.requirement_id
       INNER JOIN service_orders so ON so.service_order_id = r.service_order_id
       INNER JOIN agreements a ON a.agreement_id = so.agreement_id
       INNER JOIN customers c ON c.customer_id = a.customer_id
       WHERE ra.recruiter_id = ? AND ra.unassigned_at IS NULL
       ORDER BY r.created_at DESC, r.requirement_id DESC`,
      [user.user_id],
    )
    return requirements
  }

  return []
}

export async function getUserRequestOptions(req, res, next) {
  try {
    return res.json({ requirements: await getVisibleRequirements(req.authUser) })
  } catch (error) {
    return next(error)
  }
}

export async function listUserRequests(req, res, next) {
  try {
    const user = req.authUser
    const limit = pageNumber(req.query.limit, 10, 50) || 10
    const offset = pageNumber(req.query.offset, 0)
    let visibility = ''
    let parameters = []

    if (user.role === 'RECRUITER') {
      visibility = `WHERE ur.requester_user_id = ?
        OR (
          ur.requester_role = 'CUSTOMER'
          AND ur.customer_id IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM requirement_assignments assigned
            INNER JOIN job_requirements assigned_requirement
              ON assigned_requirement.requirement_id = assigned.requirement_id
            INNER JOIN service_orders assigned_order
              ON assigned_order.service_order_id = assigned_requirement.service_order_id
            INNER JOIN agreements assigned_agreement
              ON assigned_agreement.agreement_id = assigned_order.agreement_id
            WHERE assigned.recruiter_id = ?
              AND assigned.unassigned_at IS NULL
              AND assigned_agreement.customer_id = ur.customer_id
          )
        )`
      parameters = [user.user_id, user.user_id]
    } else if (user.role !== 'ADMIN') {
      visibility = 'WHERE ur.requester_user_id = ?'
      parameters = [user.user_id]
    }

    const requesterEmailExpression = user.role === 'ADMIN' ? 'ur.requester_email' : 'NULL'
    const [countRows] = await pool.execute(
      `SELECT COUNT(*) AS total FROM user_requests ur ${visibility}`,
      parameters,
    )
    const [requests] = await pool.execute(
      `SELECT ur.request_id, ur.requester_user_id, ur.requester_role,
              ur.requester_name, ${requesterEmailExpression} AS requester_email, ur.customer_id,
              ur.requirement_id, ur.request_type, ur.subject, ur.description,
              ur.status, ur.admin_response, ur.responded_at,
              ur.created_at, ur.updated_at,
              c.company_name,
              r.requirement_number, r.job_title,
              response_user.full_name AS responded_by_name
       FROM user_requests ur
       LEFT JOIN customers c ON c.customer_id = ur.customer_id
       LEFT JOIN job_requirements r ON r.requirement_id = ur.requirement_id
       LEFT JOIN users response_user ON response_user.user_id = ur.responded_by
       ${visibility}
       ORDER BY ur.created_at DESC, ur.request_id DESC
       LIMIT ? OFFSET ?`,
      [...parameters, limit, offset],
    )

    return res.json({
      requests,
      total: Number(countRows[0]?.total ?? 0),
      limit,
      offset,
    })
  } catch (error) {
    return next(error)
  }
}

export async function createUserRequest(req, res, next) {
  try {
    const user = req.authUser
    if (!['CUSTOMER', 'RECRUITER', 'CANDIDATE'].includes(user.role)) {
      throw httpError(403, 'Only customers, recruiters, and candidates can submit requests.')
    }

    const requestType = String(req.body?.requestType ?? '')
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : ''
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : ''
    if (!requestTypes.has(requestType)) throw httpError(400, 'Choose a valid request type.')
    if (!subject || subject.length > 180) throw httpError(400, 'Subject is required and must be 180 characters or fewer.')
    if (!description || description.length > 10000) throw httpError(400, 'Details are required and must be 10,000 characters or fewer.')

    let customerId = null
    let requirementId = null
    const requestedRequirementId = req.body?.requirementId
    if (requestedRequirementId !== undefined && requestedRequirementId !== null && requestedRequirementId !== '') {
      requirementId = positiveId(requestedRequirementId, 'Requirement')
      let requirementQuery = `SELECT a.customer_id
        FROM job_requirements r
        INNER JOIN service_orders so ON so.service_order_id = r.service_order_id
        INNER JOIN agreements a ON a.agreement_id = so.agreement_id
        WHERE r.requirement_id = ?`
      const requirementParameters = [requirementId]

      if (user.role === 'CUSTOMER') {
        const [contacts] = await pool.execute(
          `SELECT customer_id FROM customer_contacts
           WHERE user_id = ? AND status = 'ACTIVE'
           ORDER BY is_primary DESC LIMIT 1`,
          [user.user_id],
        )
        if (!contacts[0]) throw httpError(403, 'No active customer account is linked to this user.')
        customerId = Number(contacts[0].customer_id)
        requirementQuery += ' AND a.customer_id = ?'
        requirementParameters.push(customerId)
      } else if (user.role === 'RECRUITER') {
        requirementQuery += ` AND EXISTS (
          SELECT 1 FROM requirement_assignments ra
          WHERE ra.requirement_id = r.requirement_id
            AND ra.recruiter_id = ? AND ra.unassigned_at IS NULL
        )`
        requirementParameters.push(user.user_id)
      } else {
        throw httpError(403, 'Candidates cannot link a request to a recruitment requirement.')
      }

      const [requirements] = await pool.execute(requirementQuery, requirementParameters)
      if (!requirements[0]) throw httpError(403, 'You do not have access to that requirement.')
      customerId = Number(requirements[0].customer_id)
    } else if (user.role === 'CUSTOMER') {
      const [contacts] = await pool.execute(
        `SELECT customer_id FROM customer_contacts
         WHERE user_id = ? AND status = 'ACTIVE'
         ORDER BY is_primary DESC LIMIT 1`,
        [user.user_id],
      )
      if (!contacts[0]) throw httpError(403, 'No active customer account is linked to this user.')
      customerId = Number(contacts[0].customer_id)
    }

    const [result] = await pool.execute(
      `INSERT INTO user_requests
        (requester_user_id, requester_role, requester_name, requester_email,
         customer_id, requirement_id, request_type, subject, description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        user.user_id,
        user.role,
        user.full_name,
        user.email,
        customerId,
        requirementId,
        requestType,
        subject,
        description,
      ],
    )
    return res.status(201).json({
      requestId: result.insertId,
      message: 'Your request was submitted.',
    })
  } catch (error) {
    return next(error)
  }
}

export async function updateUserRequest(req, res, next) {
  try {
    const requestId = positiveId(req.params.requestId, 'Request')
    const [rows] = await pool.execute(
      `SELECT request_id, status, admin_response, responded_by
       FROM user_requests
       WHERE request_id = ?`,
      [requestId],
    )
    if (!rows[0]) throw httpError(404, 'User request not found.')

    const hasStatus = Object.prototype.hasOwnProperty.call(req.body ?? {}, 'status')
    const hasResponse = Object.prototype.hasOwnProperty.call(req.body ?? {}, 'adminResponse')
    const status = hasStatus ? req.body.status : rows[0].status
    if (!requestStatuses.has(status)) throw httpError(400, 'Choose a valid request status.')

    let adminResponse = rows[0].admin_response
    if (hasResponse) {
      if (req.body.adminResponse !== null && typeof req.body.adminResponse !== 'string') {
        throw httpError(400, 'Admin response must be text.')
      }
      adminResponse = req.body.adminResponse?.trim() || null
      if (adminResponse && adminResponse.length > 10000) {
        throw httpError(400, 'Admin response must be 10,000 characters or fewer.')
      }
    }

    const responseChanged = hasResponse && adminResponse !== rows[0].admin_response
    await pool.execute(
      `UPDATE user_requests
       SET status = ?,
           admin_response = ?,
           responded_by = CASE WHEN ? = 1 THEN ? ELSE responded_by END,
           responded_at = CASE WHEN ? = 1 THEN CURRENT_TIMESTAMP ELSE responded_at END
       WHERE request_id = ?`,
      [
        status,
        adminResponse,
        responseChanged ? 1 : 0,
        req.authUser.user_id,
        responseChanged ? 1 : 0,
        requestId,
      ],
    )

    return res.json({
      message: 'User request updated.',
      request: {
        request_id: requestId,
        status,
        admin_response: adminResponse,
      },
    })
  } catch (error) {
    return next(error)
  }
}
