import axios from 'axios'
import { http } from './http'

export type UserRequestType = 'GENERAL' | 'HEADCOUNT_INCREASE' | 'PORTAL_ISSUE' | 'OTHER'
export type UserRequestStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED'

export type UserRequest = {
  request_id: number
  requester_user_id: number | null
  requester_role: 'ADMIN' | 'CUSTOMER' | 'RECRUITER' | 'CANDIDATE'
  requester_name: string
  requester_email: string
  customer_id: number | null
  requirement_id: number | null
  request_type: UserRequestType
  subject: string
  description: string
  status: UserRequestStatus
  admin_response: string | null
  responded_at: string | null
  created_at: string
  updated_at: string
  company_name: string | null
  requirement_number: string | null
  job_title: string | null
  responded_by_name: string | null
}

export type UserRequestRequirement = {
  requirement_id: number
  requirement_number: string
  job_title: string
  company_name: string
}

export type UserRequestPage = {
  requests: UserRequest[]
  total: number
  limit: number
  offset: number
}

async function request<T>(operation: () => Promise<{ data: T }>, fallback: string) {
  try {
    return (await operation()).data
  } catch (error) {
    if (axios.isAxiosError<{ message?: string }>(error)) {
      throw new Error(error.response?.data?.message ?? fallback)
    }
    throw error
  }
}

export const userRequestsApi = {
  list(limit = 10, offset = 0) {
    return request(
      () => http.get<UserRequestPage>('/user-requests', { params: { limit, offset } }),
      'Unable to load user requests.',
    )
  },

  options() {
    return request(
      () => http.get<{ requirements: UserRequestRequirement[] }>('/user-requests/options'),
      'Unable to load request options.',
    )
  },

  create(values: {
    requestType: UserRequestType
    subject: string
    description: string
    requirementId: number | null
  }) {
    return request(
      () => http.post<{ requestId: number; message: string }>('/user-requests', values),
      'Unable to submit your request.',
    )
  },

  update(requestId: number, values: { status: UserRequestStatus; adminResponse: string }) {
    return request(
      () => http.patch<{ message: string; request: Pick<UserRequest, 'request_id' | 'status' | 'admin_response'> }>(
        `/user-requests/${requestId}`,
        values,
      ),
      'Unable to update the request.',
    )
  },
}
