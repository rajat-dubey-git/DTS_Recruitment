import { Router } from 'express'
import { requireAuth } from '../auth/auth.middleware.js'
import {
  getRecruiterRequirements,
  createRecruiterCandidates,
  searchCandidates,
  getRecruiterCandidateDetails,
  streamRecruiterCandidateResume,
  submitCandidateForRequirement,
  createSecureResumeShare,
  getRequirementSubmissions,
  recordCandidateConsent,
  getRecruiterApplications,
  getRecruiterApplicationDetails,
  getRecruiterInterviews,
  scheduleRecruiterInterview,
  updateRecruiterInterviewStatus,
  updateRecruiterApplicationStatus,
} from './recruiter.controller.js'
import { createRecruiterOffer } from '../offers/offer.controller.js'
import { offerPdfUpload } from '../offers/offer.upload.js'
import { recruiterCandidateResumes } from './candidate-intake.upload.js'
import {
  createApplicationDocumentRequest,
  downloadRecruiterApplicationDocument,
  getRecruiterDocumentRequest,
  getRecruiterDocumentOptions,
  listRecruiterDocumentRequests,
  reviewApplicationDocument,
  shareApplicationDocumentsWithCustomer,
} from '../documents/application-document.controller.js'

const router = Router()

// All routes require authenticated user
router.use(requireAuth)

// Middleware to ensure recruiter or admin access
router.use((req, res, next) => {
  if (req.authUser.role !== 'RECRUITER' && req.authUser.role !== 'ADMIN') {
    return res.status(403).json({ message: 'Recruiter or Admin access required.' })
  }
  next()
})

router.get('/requirements', getRecruiterRequirements)
router.get('/requirements/:requirementId', getRecruiterRequirements)
router.get('/requirements/:requirementId/submissions', getRequirementSubmissions)
router.get('/applications', getRecruiterApplications)
router.get('/applications/:applicationId', getRecruiterApplicationDetails)
router.patch('/applications/:applicationId/status', updateRecruiterApplicationStatus)
router.get('/document-options', getRecruiterDocumentOptions)
router.get('/applications/:applicationId/document-requests', listRecruiterDocumentRequests)
router.post('/applications/:applicationId/document-requests', createApplicationDocumentRequest)
router.get('/applications/:applicationId/document-requests/:requestId', getRecruiterDocumentRequest)
router.get('/applications/:applicationId/documents/:fileId/download', downloadRecruiterApplicationDocument)
router.patch('/applications/:applicationId/documents/:fileId/review', reviewApplicationDocument)
router.post('/applications/:applicationId/document-requests/:requestId/share', shareApplicationDocumentsWithCustomer)
router.post('/selections/:selectionId/offers', offerPdfUpload, createRecruiterOffer)
router.get('/interviews', getRecruiterInterviews)
router.post('/interviews', scheduleRecruiterInterview)
router.patch('/interviews/:interviewId/status', updateRecruiterInterviewStatus)
router.post('/candidates/bulk', recruiterCandidateResumes, createRecruiterCandidates)
router.get('/candidates', searchCandidates)
router.get('/candidates/:candidateId', getRecruiterCandidateDetails)
router.get('/candidates/:candidateId/resume', streamRecruiterCandidateResume)
router.post('/consents', recordCandidateConsent)
router.post('/submissions', submitCandidateForRequirement)
router.post('/resume-shares', createSecureResumeShare)

export default router
