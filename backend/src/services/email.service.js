import nodemailer from 'nodemailer'
import { formatDateTime, parseDatabaseDateTime } from '../date-time.js'

function mailConfig() {
  const host = process.env.SMTP_HOST?.trim()
  const port = Number(process.env.SMTP_PORT)
  const from = process.env.MAIL_FROM?.trim()
  const user = process.env.SMTP_USER?.trim()
  const password = process.env.SMTP_PASSWORD

  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !from) {
    return null
  }
  if ((user && !password) || (!user && password)) {
    throw Object.assign(new Error('SMTP_USER and SMTP_PASSWORD must both be configured.'), { statusCode: 500 })
  }

  return {
    host,
    port,
    from,
    secure: process.env.SMTP_SECURE === 'true',
    ...(user ? { auth: { user, pass: password } } : {}),
  }
}

export function isEmailConfigured() {
  return Boolean(mailConfig())
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character])
}

export async function sendEmail({ to, subject, text, html, from, replyTo }) {
  const config = mailConfig()
  if (!config) {
    throw Object.assign(new Error('Email delivery is not configured. Set SMTP_HOST, SMTP_PORT and MAIL_FROM.'), { statusCode: 503 })
  }

  try {
    const transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      ...(config.auth ? { auth: config.auth } : {}),
    })
    await transporter.sendMail({
      from: from ?? config.from,
      replyTo,
      to,
      subject,
      text,
      html,
    })
  } catch (error) {
    console.error('Email delivery failed:', error?.code ?? error?.name ?? 'unknown error')
    throw Object.assign(new Error('Email delivery failed. Check the SMTP configuration and try again.'), {
      statusCode: 502,
      code: typeof error?.code === 'string' ? error.code : 'EMAIL_DELIVERY_FAILED',
    })
  }
}

export async function sendCandidateLifecycleEmail({
  to,
  candidateName,
  recruiterName,
  recruiterEmail,
  subject,
  message,
}) {
  if (!to) return { sent: false, warning: 'Candidate email was not sent because no candidate email is recorded.' }
  if (!recruiterEmail || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(recruiterEmail)) {
    return { sent: false, warning: 'Candidate email was not sent because the assigned recruiter has no valid sender address.' }
  }

  try {
    await sendEmail({
      to,
      from: { name: `${recruiterName || 'DTS Recruiter'} | DTS Recruitment`, address: recruiterEmail },
      replyTo: recruiterEmail,
      subject,
      text: `Hello ${candidateName || 'Candidate'},\n\n${message}\n\nRecruiter: ${recruiterName || 'DTS Recruitment'}\nEmail: ${recruiterEmail}`,
    })
    return { sent: true }
  } catch (error) {
    console.error('Candidate workflow email delivery failed:', error?.code ?? error?.name ?? 'unknown error')
    return {
      sent: false,
      warning: `The update was saved, but the candidate email could not be delivered. ${error.message}`,
    }
  }
}

function getFrontendLoginUrl() {
  const frontendUrl = new URL(process.env.FRONTEND_URL || 'http://localhost:5173')
  if (!['http:', 'https:'].includes(frontendUrl.protocol)) {
    throw Object.assign(new Error('FRONTEND_URL must use HTTP or HTTPS.'), { statusCode: 500 })
  }
  if (process.env.NODE_ENV === 'production' && frontendUrl.protocol !== 'https:') {
    throw Object.assign(new Error('FRONTEND_URL must use HTTPS in production.'), { statusCode: 500 })
  }
  return new URL('/login', frontendUrl).toString()
}

export async function sendCandidateAccountCredentialsEmail({
  to,
  candidateName,
  loginEmail,
  initialPassword,
}) {
  const loginUrl = getFrontendLoginUrl()
  const safeName = escapeHtml(candidateName)
  const safeEmail = escapeHtml(loginEmail)
  const safePassword = escapeHtml(initialPassword)
  const safeUrl = escapeHtml(loginUrl)
  await sendEmail({
    to,
    subject: 'Your DTS candidate account',
    text: `Hello ${candidateName},\n\nYour application has been selected. Sign in with:\nEmail: ${loginEmail}\nInitial password: ${initialPassword}\nLogin: ${loginUrl}\n\nYou must create a new password the first time you sign in.`,
    html: `<p>Hello ${safeName},</p><p>Your application has been selected. Sign in using:</p><p>Email: <strong>${safeEmail}</strong><br>Initial password: <strong>${safePassword}</strong></p><p><a href="${safeUrl}">Sign in to DTS Recruitment</a></p><p>You must create a new password the first time you sign in.</p>`,
  })
}

export async function sendApplicationDocumentRequestEmail({
  to,
  candidateName,
  jobTitle,
  requirementNumber,
  documentNames,
  notes,
  deadline,
  hasCandidateAccount,
}) {
  const loginUrl = getFrontendLoginUrl()
  const safeName = escapeHtml(candidateName)
  const safeJobTitle = escapeHtml(jobTitle)
  const safeRequirementNumber = escapeHtml(requirementNumber)
  const safeDocuments = documentNames.map(escapeHtml).join(', ')
  const safeNotes = notes ? escapeHtml(notes) : ''
  const safeDeadline = deadline ? escapeHtml(deadline) : ''
  const safeUrl = escapeHtml(loginUrl)
  const accessMessage = hasCandidateAccount
    ? 'Please sign in and upload the following documents:'
    : 'Your request is ready. Sign in and upload the following documents after your DTS candidate account is activated:'
  await sendEmail({
    to,
    subject: `Documents requested for ${jobTitle}`,
    text: `Hello ${candidateName},\n\nYou have been shortlisted for ${jobTitle} (${requirementNumber}). ${accessMessage}\n${documentNames.join(', ')}.${notes ? `\nNotes: ${notes}` : ''}${deadline ? `\nDeadline: ${deadline}` : ''}\nLogin: ${loginUrl}`,
    html: `<p>Hello ${safeName},</p><p>You have been shortlisted for <strong>${safeJobTitle}</strong> (${safeRequirementNumber}). ${escapeHtml(accessMessage)}</p><p>${safeDocuments}</p>${safeNotes ? `<p>Notes: ${safeNotes}</p>` : ''}${safeDeadline ? `<p>Deadline: ${safeDeadline}</p>` : ''}<p><a href="${safeUrl}">Sign in to upload documents</a></p>`,
  })
}

export async function sendRecruiterDocumentUpdateEmail({
  to,
  recruiterName,
  candidateName,
  jobTitle,
  applicationId,
  applicationNumber,
  message,
}) {
  const safeName = escapeHtml(recruiterName || 'Recruiter')
  const safeCandidate = escapeHtml(candidateName)
  const safeJobTitle = escapeHtml(jobTitle)
  const safeApplication = escapeHtml(applicationNumber)
  const safeMessage = escapeHtml(message)
  const applicationUrl = new URL('/app/recruiter/applications', getFrontendLoginUrl())
  applicationUrl.searchParams.set('documentsFor', String(applicationId))
  const applicationUrlString = applicationUrl.toString()
  const safeUrl = escapeHtml(applicationUrlString)
  await sendEmail({
    to,
    subject: `Candidate documents updated: ${applicationNumber}`,
    text: `Hello ${recruiterName || 'Recruiter'},\n\n${candidateName} ${message} for ${jobTitle} (${applicationNumber}).\nReview: ${applicationUrlString}`,
    html: `<p>Hello ${safeName},</p><p>${safeCandidate} ${safeMessage} for ${safeJobTitle} (${safeApplication}).</p><p><a href="${safeUrl}">Review candidate documents</a></p>`,
  })
}

export async function sendCustomerDocumentShareEmail({
  to,
  candidateName,
  jobTitle,
  documentNames,
}) {
  const customerUrl = new URL('/app/customer/document-shares', getFrontendLoginUrl()).toString()
  const safeCandidate = escapeHtml(candidateName)
  const safeJobTitle = escapeHtml(jobTitle)
  const safeDocuments = documentNames.map(escapeHtml).join(', ')
  const safeUrl = escapeHtml(customerUrl)
  await sendEmail({
    to,
    subject: `Candidate documents shared: ${jobTitle}`,
    text: `${candidateName}'s documents (${documentNames.join(', ')}) have been shared for ${jobTitle}. Sign in to the customer portal to view them: ${customerUrl}`,
    html: `<p>${safeCandidate}'s documents have been shared for <strong>${safeJobTitle}</strong>:</p><p>${safeDocuments}</p><p><a href="${safeUrl}">Sign in to view the shared documents</a></p>`,
  })
}

export async function sendInvitationEmail({ to, fullName, invitationUrl, expiresAt }) {
  const safeName = escapeHtml(fullName)
  const safeUrl = escapeHtml(invitationUrl)
  const expiry = formatDateTime(parseDatabaseDateTime(expiresAt))
  await sendEmail({
    to,
    subject: 'Set up your DTS Recruitment account',
    text: `Hello ${fullName},\n\nSet your password using this one-time link:\n${invitationUrl}\n\nThe link expires at ${expiry}. If you did not expect this invitation, you can ignore this email.`,
    html: `<p>Hello ${safeName},</p><p>Set your password using this one-time link:</p><p><a href="${safeUrl}">Set up your account</a></p><p>This link expires at ${escapeHtml(expiry)}. If you did not expect this invitation, you can ignore this email.</p>`,
  })
}

export async function sendRequirementIntakeEmail({ to, companyName, intakeUrl, expiresAt }) {
  const safeCompany = escapeHtml(companyName)
  const safeUrl = escapeHtml(intakeUrl)
  const expiry = formatDateTime(parseDatabaseDateTime(expiresAt))
  await sendEmail({
    to,
    subject: 'Hiring requirement form',
    text: `Please submit your hiring requirement for ${companyName} using this secure link:\n${intakeUrl}\n\nThe link expires at ${expiry}.`,
    html: `<p>Please submit your hiring requirement for ${safeCompany} using this secure link:</p><p><a href="${safeUrl}">Open requirement form</a></p><p>The link expires at ${escapeHtml(expiry)}.</p>`,
  })
}
