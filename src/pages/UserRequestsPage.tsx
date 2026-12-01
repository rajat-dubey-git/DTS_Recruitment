import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ClipboardList, Send } from 'lucide-react'
import { userRequestsApi } from '../api/userRequests'
import type {
  UserRequest,
  UserRequestRequirement,
  UserRequestStatus,
  UserRequestType,
} from '../api/userRequests'
import PaginationControls from '../components/PaginationControls'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatDateTime } from '../utils/dateTime'

const pageSize = 10

const requestTypeLabels: Record<UserRequestType, string> = {
  GENERAL: 'General query',
  HEADCOUNT_INCREASE: 'Headcount increase',
  PORTAL_ISSUE: 'Portal issue',
  OTHER: 'Other',
}

const statusLabels: Record<UserRequestStatus, string> = {
  OPEN: 'Open',
  IN_PROGRESS: 'In progress',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
}

function requestError(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}

export default function UserRequestsPage() {
  const { user } = useAuth()
  const showToast = useToast()
  const isAdmin = user?.role === 'ADMIN'
  const isRecruiter = user?.role === 'RECRUITER'
  const [requests, setRequests] = useState<UserRequest[]>([])
  const [total, setTotal] = useState(0)
  const [offset, setOffset] = useState(0)
  const [reloadKey, setReloadKey] = useState(0)
  const [requirements, setRequirements] = useState<UserRequestRequirement[]>([])
  const [requestType, setRequestType] = useState<UserRequestType>('GENERAL')
  const [subject, setSubject] = useState('')
  const [description, setDescription] = useState('')
  const [requirementId, setRequirementId] = useState('')
  const [statusDrafts, setStatusDrafts] = useState<Record<number, UserRequestStatus>>({})
  const [responseDrafts, setResponseDrafts] = useState<Record<number, string>>({})
  const [loading, setLoading] = useState(true)
  const [optionsLoading, setOptionsLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [savingRequest, setSavingRequest] = useState<number | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (isAdmin) {
      setOptionsLoading(false)
      return
    }

    let active = true
    userRequestsApi.options()
      .then((result) => {
        if (active) setRequirements(result.requirements)
      })
      .catch((loadError: unknown) => {
        if (active) setError(requestError(loadError, 'Unable to load request options.'))
      })
      .finally(() => {
        if (active) setOptionsLoading(false)
      })
    return () => { active = false }
  }, [isAdmin])

  useEffect(() => {
    let active = true
    const loadRequests = async (showLoading: boolean) => {
      if (showLoading) setLoading(true)
      try {
        const result = await userRequestsApi.list(pageSize, offset)
        if (active) {
          setRequests(result.requests)
          setTotal(result.total)
        }
      } catch (loadError: unknown) {
        if (active) setError(requestError(loadError, 'Unable to load user requests.'))
      } finally {
        if (active && showLoading) setLoading(false)
      }
    }
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void loadRequests(false)
    }

    void loadRequests(true)
    const timer = window.setInterval(() => void loadRequests(false), 60000)
    window.addEventListener('focus', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [offset, reloadKey])

  async function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const result = await userRequestsApi.create({
        requestType,
        subject,
        description,
        requirementId: requirementId ? Number(requirementId) : null,
      })
      setSubject('')
      setDescription('')
      setRequirementId('')
      setRequestType('GENERAL')
      setOffset(0)
      setReloadKey((current) => current + 1)
      showToast(result.message)
    } catch (submitError: unknown) {
      setError(requestError(submitError, 'Unable to submit your request.'))
    } finally {
      setSubmitting(false)
    }
  }

  async function saveResponse(request: UserRequest) {
    setError('')
    setSavingRequest(request.request_id)
    try {
      const status = statusDrafts[request.request_id] ?? request.status
      const adminResponse = responseDrafts[request.request_id] ?? request.admin_response ?? ''
      const result = await userRequestsApi.update(request.request_id, { status, adminResponse })
      setStatusDrafts((current) => {
        const next = { ...current }
        delete next[request.request_id]
        return next
      })
      setResponseDrafts((current) => {
        const next = { ...current }
        delete next[request.request_id]
        return next
      })
      setReloadKey((current) => current + 1)
      showToast(result.message)
    } catch (saveError: unknown) {
      setError(requestError(saveError, 'Unable to update the request.'))
    } finally {
      setSavingRequest(null)
    }
  }

  const heading = isAdmin ? 'User Requests' : 'My Requests'
  const introduction = isAdmin
    ? 'Review requests from customers, recruiters, and candidates, then update their status and reply.'
    : isRecruiter
      ? 'Submit requests to the admin team and review queries from customers assigned to you.'
      : 'Send a query or issue to the admin team and follow its status and response.'

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Support and requests</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-800">{heading}</h1>
          <p className="mt-1 text-sm text-slate-500">{introduction}</p>
        </div>
        {isAdmin && (
          <Link className="btn btn-outline" to="/app/admin/requirement-intakes">
            Requirement intake submissions
          </Link>
        )}
      </div>

      {error && <div className="form-error" role="alert">{error}</div>}

      {!isAdmin && (
        <section className="panel space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">Submit a request</h2>
          <p className="mt-1 text-sm text-slate-500">
            For headcount requests, include the current and requested headcount in the details.
          </p>
        </div>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => void submitRequest(event)}>
          <label className="form-field">
            <span>Request type</span>
            <select
              value={requestType}
              onChange={(event) => setRequestType(event.target.value as UserRequestType)}
              required
            >
              {Object.entries(requestTypeLabels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          {requirements.length > 0 && (
            <label className="form-field">
              <span>Related requirement <span className="font-normal text-slate-400">(optional)</span></span>
              <select
                value={requirementId}
                onChange={(event) => setRequirementId(event.target.value)}
                disabled={optionsLoading}
              >
                <option value="">Not linked to a requirement</option>
                {requirements.map((requirement) => (
                  <option key={requirement.requirement_id} value={requirement.requirement_id}>
                    {requirement.requirement_number} · {requirement.job_title} · {requirement.company_name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="form-field md:col-span-2">
            <span>Subject</span>
            <input
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              maxLength={180}
              placeholder="Briefly describe your query"
              required
            />
          </label>
          <label className="form-field md:col-span-2">
            <span>Details</span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={10000}
              rows={4}
              placeholder="Explain what you need or what issue you are experiencing."
              required
            />
          </label>
          <div className="md:col-span-2">
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <Send size={15} /> {submitting ? 'Submitting…' : 'Submit request'}
            </button>
          </div>
        </form>
        </section>
      )}

      <section className="panel space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-800">Request activity</h2>
            <p className="mt-1 text-sm text-slate-500">{total} {total === 1 ? 'request' : 'requests'}</p>
          </div>
        </div>

        {loading ? (
          <div className="database-message" role="status">Loading requests…</div>
        ) : requests.length === 0 ? (
          <div className="database-message">
            <ClipboardList className="mx-auto mb-2 text-slate-400" size={24} />
            No requests to display yet.
          </div>
        ) : (
          <div className="space-y-3">
            {requests.map((request) => {
              const isOwnRequest = request.requester_user_id === user?.userId
              return (
                <article key={request.request_id} className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-slate-800">{request.subject}</h3>
                        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
                          {requestTypeLabels[request.request_type]}
                        </span>
                        {!isAdmin && isRecruiter && !isOwnRequest && (
                          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
                            Customer query
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {isOwnRequest ? 'Submitted by you' : `${request.requester_name} · ${request.requester_role.toLowerCase()}`}
                        {' · '}{formatDateTime(request.created_at)}
                      </p>
                      {(request.company_name || request.requirement_number) && (
                        <p className="mt-1 text-xs text-slate-500">
                          {[request.company_name, request.requirement_number, request.job_title].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                    <span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${
                      request.status === 'RESOLVED' || request.status === 'CLOSED'
                        ? 'bg-emerald-50 text-emerald-700'
                        : request.status === 'IN_PROGRESS'
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-slate-100 text-slate-700'
                    }`}>
                      {statusLabels[request.status]}
                    </span>
                  </div>

                  <p className="mt-4 whitespace-pre-wrap break-words text-sm text-slate-700">{request.description}</p>

                  {isAdmin ? (
                    <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 md:grid-cols-[12rem_minmax(0,1fr)_auto] md:items-end">
                      <label className="form-field">
                        <span>Status</span>
                        <select
                          value={statusDrafts[request.request_id] ?? request.status}
                          onChange={(event) => setStatusDrafts((current) => ({
                            ...current,
                            [request.request_id]: event.target.value as UserRequestStatus,
                          }))}
                        >
                          {Object.entries(statusLabels).map(([value, label]) => (
                            <option key={value} value={value}>{label}</option>
                          ))}
                        </select>
                      </label>
                      <label className="form-field">
                        <span>Reply to requester</span>
                        <textarea
                          rows={2}
                          maxLength={10000}
                          value={responseDrafts[request.request_id] ?? request.admin_response ?? ''}
                          onChange={(event) => setResponseDrafts((current) => ({
                            ...current,
                            [request.request_id]: event.target.value,
                          }))}
                          placeholder="Write an update or response"
                        />
                      </label>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={savingRequest !== null}
                        onClick={() => void saveResponse(request)}
                      >
                        {savingRequest === request.request_id ? 'Saving…' : 'Save update'}
                      </button>
                    </div>
                  ) : request.admin_response ? (
                    <div className="mt-4 rounded-lg bg-blue-50 p-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-blue-800">Admin response</p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-blue-950">{request.admin_response}</p>
                      {request.responded_at && (
                        <p className="mt-1 text-xs text-blue-700">
                          {request.responded_by_name ? `${request.responded_by_name} · ` : ''}
                          {formatDateTime(request.responded_at)}
                        </p>
                      )}
                    </div>
                  ) : isOwnRequest ? (
                    <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">Awaiting an admin response.</p>
                  ) : null}
                </article>
              )
            })}
            <PaginationControls
              page={Math.floor(offset / pageSize) + 1}
              pageCount={Math.max(1, Math.ceil(total / pageSize))}
              total={total}
              onPageChange={(page) => setOffset((page - 1) * pageSize)}
            />
          </div>
        )}
      </section>
    </div>
  )
}
