import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Activity, FileText, Search } from 'lucide-react'
import {
  fetchRecruiterApplicationDetails,
  fetchRecruiterApplications,
  updateRecruiterApplicationStatus,
} from '../api/recruitment'
import { offerApi } from '../api/offers'
import OfferUploadForm from '../components/OfferUploadForm'
import RecruiterCandidateDetailsModal from '../components/RecruiterCandidateDetailsModal'
import RecruiterApplicationDocumentsDialog from '../components/RecruiterApplicationDocumentsDialog'
import PaginationControls, { useListPagination } from '../components/PaginationControls'
import { useToast } from '../context/ToastContext'
import type { RecruiterApplication } from '../types/recruitment'
import { formatDateTime } from '../utils/dateTime'

const statuses = ['APPLIED', 'SCREENING', 'SHORTLISTED', 'INTERVIEW', 'SELECTED', 'REJECTED', 'WITHDRAWN']
const nextStatuses: Record<string, string[]> = {
  SHORTLISTED: ['SELECTED'],
}

function label(value: string) {
  return value.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (letter) => letter.toUpperCase())
}

function customerDecisionLabel(value: NonNullable<RecruiterApplication['customer_decision']>) {
  const labels = {
    SCREENING_PASSED: 'Passed screening',
    SCREENING_REJECTED: 'Rejected at screening',
    SHORTLIST: 'Shortlisted after interview',
    REJECT: 'Rejected after interview',
    HOLD: 'On hold',
  }
  return labels[value]
}

function dateLabel(value: string) {
  return formatDateTime(value)
}

export default function RecruiterApplicationsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [applications, setApplications] = useState<RecruiterApplication[]>([])
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [customerFilter, setCustomerFilter] = useState('')
  const [loading, setLoading] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [nextStatus, setNextStatus] = useState<Record<number, string>>({})
  const [savingApplicationId, setSavingApplicationId] = useState<number | null>(null)
  const [expandedApplicationId, setExpandedApplicationId] = useState<number | null>(null)
  const [applicationHistory, setApplicationHistory] = useState<Record<number, Awaited<ReturnType<typeof fetchRecruiterApplicationDetails>>>>({})
  const [historyLoadingId, setHistoryLoadingId] = useState<number | null>(null)
  const [historyErrors, setHistoryErrors] = useState<Record<number, string>>({})
  const [detailCandidate, setDetailCandidate] = useState<{ candidateId: number; requirementId: number } | null>(null)
  const [documentsApplication, setDocumentsApplication] = useState<{ applicationId: number; applicationNumber: string } | null>(null)
  const showToast = useToast()

  const loadApplications = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault()
    setLoading(true)
    setError('')
    try {
      const result = await fetchRecruiterApplications(query)
      setApplications(result.applications)
      setLoaded(true)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load applications.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadApplications()
  }, [])

  useEffect(() => {
    const applicationIdValue = searchParams.get('documentsFor')
    if (!applicationIdValue) return

    const applicationId = Number(applicationIdValue)
    const nextParams = new URLSearchParams(searchParams)
    nextParams.delete('documentsFor')
    let active = true
    if (!Number.isSafeInteger(applicationId) || applicationId < 1) {
      setError('The application document request link is invalid.')
      setSearchParams(nextParams, { replace: true })
      return () => { active = false }
    }

    fetchRecruiterApplicationDetails(applicationId)
      .then(({ application }) => {
        if (!active) return
        if (!['SHORTLISTED', 'SELECTED'].includes(application.status)) {
          setError('This application is no longer eligible for document review.')
          return
        }
        setDocumentsApplication({
          applicationId,
          applicationNumber: application.application_number,
        })
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to open the document request.')
      })
      .finally(() => {
        if (active) setSearchParams(nextParams, { replace: true })
      })

    return () => { active = false }
  }, [searchParams, setSearchParams])

  const customerOptions = [...new Set(applications.map((application) => application.company_name))].sort((a, b) => a.localeCompare(b))
  const visibleApplications = applications.filter((application) => (
    (!statusFilter || application.status === statusFilter)
    && (!customerFilter || application.company_name === customerFilter)
  ))
  const applicationPage = useListPagination(visibleApplications, `${query}:${statusFilter}:${customerFilter}`)

  const toggleApplicationDetails = async (applicationId: number) => {
    if (expandedApplicationId === applicationId) {
      setExpandedApplicationId(null)
      return
    }
    setExpandedApplicationId(applicationId)
    setHistoryErrors((current) => ({ ...current, [applicationId]: '' }))
    if (applicationHistory[applicationId]) return

    setHistoryLoadingId(applicationId)
    try {
      const details = await fetchRecruiterApplicationDetails(applicationId)
      setApplicationHistory((current) => ({ ...current, [applicationId]: details }))
    } catch (loadError) {
      setHistoryErrors((current) => ({
        ...current,
        [applicationId]: loadError instanceof Error ? loadError.message : 'Unable to load application updates.',
      }))
    } finally {
      setHistoryLoadingId((current) => current === applicationId ? null : current)
    }
  }

  const updateStatus = async (applicationId: number) => {
    const status = nextStatus[applicationId]
    if (!status) return
    setSavingApplicationId(applicationId)
    setError('')
    try {
      const result = await updateRecruiterApplicationStatus(applicationId, status, 'Updated from the recruiter applications workspace.')
      showToast(result.emailWarning ? `${result.message} ${result.emailWarning}` : result.message, result.emailWarning ? 'error' : 'success')
      setNextStatus((current) => {
        const next = { ...current }
        delete next[applicationId]
        return next
      })
      setApplicationHistory((current) => {
        const next = { ...current }
        delete next[applicationId]
        return next
      })
      setExpandedApplicationId((current) => current === applicationId ? null : current)
      await loadApplications()
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Unable to update application status.')
    } finally {
      setSavingApplicationId(null)
    }
  }

  return (
    <div className="dashboard">
      <div className="page-heading">
        <div>
          <div className="eyebrow">RECRUITER WORKSPACE</div>
          <h1>Applications</h1>
          <p>Review candidate submissions across your assigned requirements.</p>
        </div>
        <span className="agreement-status">{visibleApplications.length} applications</span>
      </div>

      {error && <div className="form-error" role="alert">{error}</div>}
      <section className="panel">
        <form className="customer-toolbar" onSubmit={(event) => void loadApplications(event)}>
          <div className="customer-search">
            <Search size={16} />
            <input
              aria-label="Search applications"
              placeholder="Search candidates, requirements, customers..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <select
            aria-label="Filter by customer"
            value={customerFilter}
            onChange={(event) => setCustomerFilter(event.target.value)}
          >
            <option value="">All customers</option>
            {customerOptions.map((customer) => <option key={customer} value={customer}>{customer}</option>)}
          </select>
          <select
            aria-label="Filter by application status"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="">All statuses</option>
            {statuses.map((status) => <option key={status} value={status}>{label(status)}</option>)}
          </select>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Loading…' : 'Search'}
          </button>
        </form>

        {loading ? (
          <div className="customer-empty">Loading applications…</div>
        ) : !loaded ? (
          <div className="customer-empty">Search to load your applications.</div>
        ) : visibleApplications.length === 0 ? (
          <div className="customer-empty">No applications match these filters.</div>
        ) : (
          <div className="agreement-line-list">
            {applicationPage.items.map((application) => (
              <article className="agreement-line-card" key={application.application_id}>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="font-semibold text-blue-700 hover:underline"
                      onClick={() => setDetailCandidate({ candidateId: application.candidate_id, requirementId: application.requirement_id })}
                    >
                      {application.candidate_name}
                    </button>
                    <span className="agreement-status">{label(application.status)}</span>
                  </div>
                  <p>{application.candidate_email} · {application.candidate_mobile || 'No phone listed'}</p>
                  <p><strong>{application.job_title}</strong> · {application.company_name}</p>
                  <small>{application.application_number} · {application.requirement_number} · Submitted {dateLabel(application.applied_at)}</small>
                  {application.recruiter_name && <small> · Recruiter: {application.recruiter_name}</small>}
                  {application.customer_decision && (
                    <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50 p-3 text-sm text-blue-900">
                      <strong>Customer feedback: {customerDecisionLabel(application.customer_decision)}</strong>
                      {application.customer_decision_notes && <p className="mt-1">{application.customer_decision_notes}</p>}
                    </div>
                  )}
                  {application.latest_interview_status && (
                    <small className="mt-2 block">Latest interview: {label(application.latest_interview_status)}</small>
                  )}
                  {['SHORTLISTED', 'SELECTED'].includes(application.status) && (
                    <button
                      type="button"
                      className="btn btn-outline mt-3"
                      onClick={() => setDocumentsApplication({
                        applicationId: application.application_id,
                        applicationNumber: application.application_number,
                      })}
                    >
                      <FileText size={15} /> Document requests and review
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-outline mt-3"
                    aria-label={`${expandedApplicationId === application.application_id ? 'Hide' : 'View'} updates for ${application.application_number}`}
                    aria-expanded={expandedApplicationId === application.application_id}
                    onClick={() => void toggleApplicationDetails(application.application_id)}
                  >
                    <Activity size={15} />
                    {expandedApplicationId === application.application_id ? 'Hide updates' : 'View updates'}
                  </button>
                  {expandedApplicationId === application.application_id && (
                    <section className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3" aria-label="Application updates">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <strong>Application activity</strong>
                          <p className="mt-1 text-sm text-slate-600">
                            {application.application_number} · {application.requirement_number} · {application.company_name}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="btn btn-outline"
                          onClick={() => setDetailCandidate({ candidateId: application.candidate_id, requirementId: application.requirement_id })}
                        >
                          View candidate profile
                        </button>
                      </div>
                      {historyLoadingId === application.application_id ? (
                        <p className="mt-3 text-sm text-slate-500" role="status">Loading application updates…</p>
                      ) : historyErrors[application.application_id] ? (
                        <p className="form-error mt-3" role="alert">{historyErrors[application.application_id]}</p>
                      ) : (
                        <ol className="mt-3 space-y-3">
                          {(applicationHistory[application.application_id]?.history ?? []).map((event) => (
                            <li
                              className="border-l-2 border-blue-300 pl-3"
                              key={event.history_id ?? `${event.new_status}-${event.changed_at}`}
                            >
                              <strong className="text-sm text-slate-800">
                                {event.old_status ? `${label(event.old_status)} → ` : ''}{label(event.new_status)}
                              </strong>
                              <p className="text-xs text-slate-500">{dateLabel(event.changed_at)} · {event.changed_by_name}</p>
                              {event.change_reason && <p className="mt-1 text-sm text-slate-700">{event.change_reason}</p>}
                            </li>
                          ))}
                        </ol>
                      )}
                    </section>
                  )}
                  {application.status === 'SELECTED' && application.selection_id !== null && (
                    <details className="recruiter-offer-details">
                      <summary>Upload offer letter</summary>
                      <OfferUploadForm
                        onSubmit={(form) => offerApi.sendRecruiter(application.selection_id!, form)}
                        onSuccess={(successMessage) => {
                          showToast(successMessage)
                          void loadApplications()
                        }}
                      />
                    </details>
                  )}
                  {(nextStatuses[application.status] ?? []).length > 0 && (
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginTop: '0.75rem', flexWrap: 'wrap' }}>
                      <select
                        aria-label={`Next status for ${application.application_number}`}
                        value={nextStatus[application.application_id] ?? ''}
                        onChange={(event) => setNextStatus((current) => ({
                          ...current,
                          [application.application_id]: event.target.value,
                        }))}
                      >
                        <option value="">Move to…</option>
                        {nextStatuses[application.status].map((status) => (
                          <option key={status} value={status}>{label(status)}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn btn-outline"
                        disabled={!nextStatus[application.application_id] || savingApplicationId === application.application_id}
                        onClick={() => void updateStatus(application.application_id)}
                      >
                        {savingApplicationId === application.application_id ? 'Saving…' : 'Update status'}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))}
            <PaginationControls
              page={applicationPage.page}
              pageCount={applicationPage.pageCount}
              total={applicationPage.total}
              onPageChange={applicationPage.setPage}
            />
          </div>
        )}
      </section>
      <RecruiterCandidateDetailsModal
        candidateId={detailCandidate?.candidateId ?? null}
        requirementId={detailCandidate?.requirementId ?? null}
        onClose={() => setDetailCandidate(null)}
      />
      {documentsApplication && (
        <RecruiterApplicationDocumentsDialog
          applicationId={documentsApplication.applicationId}
          applicationNumber={documentsApplication.applicationNumber}
          onClose={() => setDocumentsApplication(null)}
        />
      )}
    </div>
  )
}
