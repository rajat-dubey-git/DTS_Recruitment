export type ApplicationDocumentFile = {
  fileId: number
  fileName: string
  mimeType: string
  sizeBytes: number
  uploadedAt: string
}

export type ApplicationDocumentItem = {
  itemId: number
  name: string
  custom: boolean
  status: 'PENDING' | 'UPLOADED' | 'ACCEPTED' | 'REJECTED'
  reviewRemark: string | null
  reviewedAt: string | null
  file: ApplicationDocumentFile | null
}

export type CandidateDocumentRequest = {
  requestId: number
  applicationId: number
  applicationNumber: string
  applicationStatus: string
  requestStatus: 'OPEN' | 'SUBMITTED' | 'IN_REVIEW' | 'COMPLETED' | 'CANCELLED'
  requirementNumber: string
  jobTitle: string
  customerName?: string
  notes: string | null
  deadline: string | null
  requestedAt: string
  submittedAt: string | null
  items: ApplicationDocumentItem[]
}

export type CustomerDocumentShare = {
  shareId: number
  applicationId: number
  applicationNumber: string
  candidateName: string
  requirementNumber: string
  jobTitle: string
  customerName: string
  documentName: string
  fileName: string
  mimeType: string
  status: string
  sharedBy: string
  sharedAt: string
  expiresAt: string
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init?.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  })
  let result: { message?: string } & Record<string, unknown> = {}
  try {
    result = await response.json()
  } catch {
    if (!response.ok) throw new Error('The server returned an unexpected response.')
  }
  if (!response.ok) throw new Error(result.message || 'Document request failed.')
  return result as T
}

export const applicationDocumentsApi = {
  candidateRequests: () => request<{ requests: CandidateDocumentRequest[] }>('/api/candidate/document-requests'),

  candidateRequest: (requestId: number) => request<{ request: CandidateDocumentRequest }>(
    `/api/candidate/document-requests/${requestId}`,
  ),

  uploadCandidateFile: (requestId: number, itemId: number, file: File) => {
    const body = new FormData()
    body.append('file', file)
    return request<{ fileId: number; message: string; emailWarning?: string }>(
      `/api/candidate/document-requests/${requestId}/items/${itemId}/file`,
      { method: 'POST', body },
    )
  },

  submitCandidateRequest: (requestId: number) => request<{ message: string; emailWarning?: string }>(
    `/api/candidate/document-requests/${requestId}/submit`,
    { method: 'POST' },
  ),

  recruiterOptions: () => request<{ documents: string[] }>('/api/recruiter/document-options'),

  recruiterRequests: (applicationId: number) => request<{
    requests: CandidateDocumentRequest[]
    customerContacts: Array<{ contactId: number; name: string; email: string | null }>
  }>(`/api/recruiter/applications/${applicationId}/document-requests`),

  createRecruiterRequest: (
    applicationId: number,
    payload: { documents: Array<{ name: string; custom: boolean }>; notes: string; deadline: string },
  ) => request<{ requestId: number; message: string; emailSent: boolean; emailWarning?: string }>(
    `/api/recruiter/applications/${applicationId}/document-requests`,
    { method: 'POST', body: JSON.stringify(payload) },
  ),

  reviewFile: (
    applicationId: number,
    fileId: number,
    decision: 'ACCEPTED' | 'REJECTED',
    remark: string,
  ) => request<{ message: string; requestStatus: string; emailWarning?: string }>(
    `/api/recruiter/applications/${applicationId}/documents/${fileId}/review`,
    { method: 'PATCH', body: JSON.stringify({ decision, remark }) },
  ),

  shareFiles: (applicationId: number, requestId: number, contactId: number, fileIds: number[]) => request<{
    message: string
    emailSent: boolean
    emailWarning?: string
  }>(
    `/api/recruiter/applications/${applicationId}/document-requests/${requestId}/share`,
    { method: 'POST', body: JSON.stringify({ contactId, fileIds }) },
  ),

  customerShares: () => request<{ shares: CustomerDocumentShare[] }>('/api/customer/document-shares'),

  candidateFileUrl: (requestId: number, itemId: number) =>
    `/api/candidate/document-requests/${requestId}/items/${itemId}/file`,
}
