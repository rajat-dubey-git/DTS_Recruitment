import {
  Candidate,
  CustomerSharedCandidate,
  CustomerSharedCandidateDetails,
  RecruiterApplication,
  RecruiterApplicationDetails,
  RecruiterCandidateDetails,
  RecruiterInterview,
  RecruiterRequirement,
  RequirementSubmission,
} from '../types/recruitment'

const API_BASE = '/api'

async function handleResponse<T>(res: Response): Promise<T> {
  const data = await res.json()
  if (!res.ok) {
    throw new Error(data.message || 'Request failed')
  }
  return data
}

export async function fetchRecruiterRequirements(): Promise<{ requirements: RecruiterRequirement[] }> {
  const res = await fetch(`${API_BASE}/recruiter/requirements`, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  })
  return handleResponse(res)
}

export async function fetchRecruiterRequirementDetails(requirementId: number): Promise<{ requirement: RecruiterRequirement }> {
  const res = await fetch(`${API_BASE}/recruiter/requirements/${requirementId}`, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  })
  return handleResponse(res)
}

export async function fetchRequirementSubmissions(requirementId: number): Promise<{ submissions: RequirementSubmission[] }> {
  const res = await fetch(`${API_BASE}/recruiter/requirements/${requirementId}/submissions`, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  })
  return handleResponse(res)
}

export async function searchCandidates(params: {
  requirementId?: number
  query?: string
  skill?: string
  location?: string
  experienceMin?: number
  experienceMax?: number
}): Promise<{ candidates: Candidate[] }> {
  const searchParams = new URLSearchParams()
  if (params.requirementId !== undefined) searchParams.set('requirementId', String(params.requirementId))
  if (params.query) searchParams.set('query', params.query)
  if (params.skill) searchParams.set('skill', params.skill)
  if (params.location) searchParams.set('location', params.location)
  if (params.experienceMin !== undefined) searchParams.set('experienceMin', String(params.experienceMin))
  if (params.experienceMax !== undefined) searchParams.set('experienceMax', String(params.experienceMax))

  const res = await fetch(`${API_BASE}/recruiter/candidates?${searchParams.toString()}`, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  })
  return handleResponse(res)
}

export async function fetchRecruiterCandidateDetails(
  candidateId: number,
  requirementId?: number,
): Promise<RecruiterCandidateDetails> {
  const searchParams = new URLSearchParams()
  if (requirementId !== undefined) searchParams.set('requirementId', String(requirementId))
  const suffix = searchParams.size ? `?${searchParams.toString()}` : ''
  const res = await fetch(`${API_BASE}/recruiter/candidates/${candidateId}${suffix}`, {
    credentials: 'include',
  })
  return handleResponse(res)
}

export async function submitCandidateToRequirement(payload: {
  candidateId: number
  requirementId: number
  consentConfirmed: boolean
}): Promise<{ applicationId: number; sharedWithCustomer: boolean; message: string; emailSent?: boolean; emailWarning?: string }> {
  const res = await fetch(`${API_BASE}/recruiter/submissions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  })
  return handleResponse(res)
}

export async function fetchRecruiterApplications(search?: string): Promise<{ applications: RecruiterApplication[] }> {
  const searchParams = new URLSearchParams()
  if (search?.trim()) searchParams.set('search', search.trim())
  const res = await fetch(`${API_BASE}/recruiter/applications?${searchParams.toString()}`, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  })
  return handleResponse(res)
}

export async function fetchRecruiterApplicationDetails(applicationId: number): Promise<RecruiterApplicationDetails> {
  const res = await fetch(`${API_BASE}/recruiter/applications/${applicationId}`, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  })
  return handleResponse(res)
}

export async function updateRecruiterApplicationStatus(
  applicationId: number,
  status: string,
  reason?: string,
): Promise<{ message: string; status: string; emailSent?: boolean; emailWarning?: string }> {
  const res = await fetch(`${API_BASE}/recruiter/applications/${applicationId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ status, reason }),
  })
  return handleResponse(res)
}

export async function fetchRecruiterInterviews(): Promise<{ interviews: RecruiterInterview[] }> {
  const res = await fetch(`${API_BASE}/recruiter/interviews`, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  })
  return handleResponse(res)
}

export async function scheduleRecruiterInterview(payload: {
  applicationId: number
  interviewType: 'PHONE' | 'VIDEO' | 'IN_PERSON'
  scheduledStart: string
  scheduledEnd: string
  locationOrLink: string
}): Promise<{ interviewId: number; message: string; emailSent?: boolean; emailWarning?: string }> {
  const res = await fetch(`${API_BASE}/recruiter/interviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  })
  return handleResponse(res)
}

export async function updateRecruiterInterviewStatus(
  interviewId: number,
  status: 'COMPLETED' | 'CANCELLED' | 'NO_SHOW',
): Promise<{ message: string; status: string; emailSent?: boolean; emailWarning?: string }> {
  const res = await fetch(`${API_BASE}/recruiter/interviews/${interviewId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ status }),
  })
  return handleResponse(res)
}

export async function createResumeShare(applicationId: number): Promise<{ shareId: number; message: string }> {
  const res = await fetch(`${API_BASE}/recruiter/resume-shares`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ applicationId }),
  })
  return handleResponse(res)
}

export async function fetchCustomerSharedCandidates(): Promise<{ candidates: CustomerSharedCandidate[] }> {
  const res = await fetch(`${API_BASE}/customer/candidates`, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  })
  return handleResponse(res)
}

export async function fetchCustomerSharedCandidateDetails(
  shareId: number,
): Promise<CustomerSharedCandidateDetails> {
  const res = await fetch(`${API_BASE}/customer/candidates/${shareId}`, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  })
  return handleResponse(res)
}

export async function submitCandidateDecision(
  shareId: number,
  decision: 'SCREENING_PASSED' | 'SCREENING_REJECTED' | 'SHORTLIST' | 'REJECT' | 'HOLD',
  notes?: string
): Promise<{ message: string; decision: string; requirementFilled: boolean; emailSent?: boolean; emailWarning?: string }> {
  const res = await fetch(`${API_BASE}/customer/candidates/${shareId}/decision`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ decision, notes }),
  })
  return handleResponse(res)
}
