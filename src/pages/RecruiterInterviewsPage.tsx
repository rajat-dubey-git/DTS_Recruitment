import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { CalendarDays, CalendarPlus, ChevronDown, Clock, RefreshCw } from 'lucide-react'
import {
  fetchRecruiterApplications,
  fetchRecruiterInterviews,
  scheduleRecruiterInterview,
  updateRecruiterInterviewStatus,
} from '../api/recruitment'
import type { RecruiterApplication, RecruiterInterview } from '../types/recruitment'
import PaginationControls, { useListPagination } from '../components/PaginationControls'
import { useToast } from '../context/ToastContext'
import { dateTimeInputValue, dateTimeTimestamp, formatDateTime } from '../utils/dateTime'

function dateLabel(value: string) {
  return formatDateTime(value)
}

export default function RecruiterInterviewsPage() {
  const [interviews, setInterviews] = useState<RecruiterInterview[]>([])
  const [applications, setApplications] = useState<RecruiterApplication[]>([])
  const [applicationId, setApplicationId] = useState('')
  const [interviewType, setInterviewType] = useState<'PHONE' | 'VIDEO' | 'IN_PERSON'>('VIDEO')
  const [scheduledStart, setScheduledStart] = useState(() => dateTimeInputValue(1))
  const [scheduledEnd, setScheduledEnd] = useState(() => dateTimeInputValue(2))
  const [locationOrLink, setLocationOrLink] = useState('')
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [customerFilter, setCustomerFilter] = useState('')
  const [view, setView] = useState<'upcoming' | 'history'>('upcoming')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const showToast = useToast()
  const [nextStatus, setNextStatus] = useState<Record<number, 'COMPLETED' | 'CANCELLED' | 'NO_SHOW' | ''>>({})
  const [savingInterviewId, setSavingInterviewId] = useState<number | null>(null)
  const customerOptions = [...new Set(interviews.map((interview) => interview.company_name))].sort((a, b) => a.localeCompare(b))
  const now = Date.now()
  const isUpcoming = (interview: RecruiterInterview) => {
    const endTime = dateTimeTimestamp(interview.scheduled_end)
    return ['SCHEDULED', 'RESCHEDULED'].includes(interview.status)
      && Number.isFinite(endTime)
      && endTime >= now
  }
  const upcomingInterviews = interviews
    .filter(isUpcoming)
    .sort((first, second) => dateTimeTimestamp(first.scheduled_start) - dateTimeTimestamp(second.scheduled_start))
  const historicalInterviews = interviews
    .filter((interview) => !isUpcoming(interview))
    .sort((first, second) => dateTimeTimestamp(second.scheduled_start) - dateTimeTimestamp(first.scheduled_start))
  const viewInterviews = view === 'upcoming' ? upcomingInterviews : historicalInterviews
  const visibleInterviews = viewInterviews.filter((interview) => !customerFilter || interview.company_name === customerFilter)
  const interviewPage = useListPagination(visibleInterviews, `${customerFilter}:${view}`)

  const loadData = async () => {
    setLoading(true)
    setError('')
    try {
      const [interviewResult, applicationResult] = await Promise.all([
        fetchRecruiterInterviews(),
        fetchRecruiterApplications(),
      ])
      setInterviews(interviewResult.interviews)
      const eligibleApplications = applicationResult.applications.filter(
        (application) => ['SCREENING', 'INTERVIEW'].includes(application.status)
          && application.customer_decision === 'SCREENING_PASSED'
          && application.latest_interview_status !== 'SCHEDULED',
      )
      setApplications(eligibleApplications)
      setApplicationId((current) => (
        eligibleApplications.some((application) => String(application.application_id) === current)
          ? current
          : String(eligibleApplications[0]?.application_id ?? '')
      ))
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load interview information.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [])

  const schedule = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!applicationId) {
      setError('Select an application before scheduling an interview.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const result = await scheduleRecruiterInterview({
        applicationId: Number(applicationId),
        interviewType,
        scheduledStart,
        scheduledEnd,
        locationOrLink,
      })
      showToast(result.emailWarning ? `${result.message} ${result.emailWarning}` : `${result.message} Candidate emailed.`,
        result.emailWarning ? 'error' : 'success')
      setScheduledStart(dateTimeInputValue(1))
      setScheduledEnd(dateTimeInputValue(2))
      setLocationOrLink('')
      setScheduleOpen(false)
      await loadData()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to schedule the interview.')
    } finally {
      setSaving(false)
    }
  }

  const updateInterview = async (interviewId: number) => {
    const status = nextStatus[interviewId]
    if (!status) return
    setSavingInterviewId(interviewId)
    setError('')
    try {
      const result = await updateRecruiterInterviewStatus(interviewId, status)
      showToast(result.emailWarning ? `${result.message} ${result.emailWarning}` : `${result.message} Candidate emailed.`,
        result.emailWarning ? 'error' : 'success')
      setNextStatus((current) => {
        const next = { ...current }
        delete next[interviewId]
        return next
      })
      await loadData()
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Unable to update the interview.')
    } finally {
      setSavingInterviewId(null)
    }
  }

  return (
    <div className="dashboard">
      <div className="page-heading">
        <div>
          <div className="eyebrow">RECRUITER WORKSPACE</div>
          <h1>Interviews</h1>
          <p>Upcoming interviews first, with completed rounds kept in history.</p>
        </div>
        <div className="recruiter-interview-heading-actions">
          <span className="agreement-status"><CalendarDays size={14} /> {interviews.length} interviews</span>
          <button
            type="button"
            className="btn btn-primary"
            aria-expanded={scheduleOpen}
            aria-controls="recruiter-schedule-form"
            onClick={() => setScheduleOpen((open) => !open)}
          >
            <CalendarPlus size={15} /> {scheduleOpen ? 'Close form' : 'Schedule interview'}
          </button>
        </div>
      </div>

      {error && <div className="form-error" role="alert">{error}</div>}

      {scheduleOpen && (
      <section className="panel recruiter-schedule-panel" id="recruiter-schedule-form">
        <div className="recruiter-panel-heading">
          <div>
            <h2>Schedule an interview</h2>
            <p>Choose an eligible candidate and add the interview details.</p>
          </div>
          <button
            type="button"
            className="recruiter-collapse-button"
            aria-label="Close schedule form"
            onClick={() => setScheduleOpen(false)}
          >
            <ChevronDown size={18} />
          </button>
        </div>
        <form onSubmit={(event) => void schedule(event)}>
          <label className="form-field">
            <span>Candidate who passed screening</span>
            <select value={applicationId} onChange={(event) => setApplicationId(event.target.value)} required>
              <option value="">Select an application</option>
              {applications.map((application) => (
                <option key={application.application_id} value={application.application_id}>
                  {application.application_number} — {application.candidate_name} · {application.job_title}
                </option>
              ))}
            </select>
          </label>
          {!loading && applications.length === 0 && (
            <p className="text-sm text-slate-500">
              Candidates appear here after the customer passes them through screening and no interview is currently scheduled.
            </p>
          )}
          <div className="recruiter-schedule-fields">
            <label className="form-field">
              <span>Interview type</span>
              <select value={interviewType} onChange={(event) => setInterviewType(event.target.value as typeof interviewType)}>
                <option value="VIDEO">Video</option>
                <option value="PHONE">Phone</option>
                <option value="IN_PERSON">In person</option>
              </select>
            </label>
            <label className="form-field">
              <span>Start</span>
              <input type="datetime-local" value={scheduledStart} onChange={(event) => setScheduledStart(event.target.value)} required />
              <small>Times are in Asia/Kolkata.</small>
            </label>
            <label className="form-field">
              <span>End</span>
              <input type="datetime-local" value={scheduledEnd} onChange={(event) => setScheduledEnd(event.target.value)} required />
              <small>Times are in Asia/Kolkata.</small>
            </label>
            <label className="form-field">
              <span>Location or meeting link</span>
              <input maxLength={500} value={locationOrLink} onChange={(event) => setLocationOrLink(event.target.value)} />
            </label>
          </div>
          <button type="submit" className="btn btn-primary" disabled={saving || loading || applications.length === 0}>
            <CalendarDays size={15} /> {saving ? 'Scheduling…' : 'Schedule interview'}
          </button>
        </form>
      </section>
      )}

      <section className="panel">
        <div className="customer-toolbar">
          <div>
            <h3>{view === 'upcoming' ? 'Upcoming interviews' : 'Interview history'}</h3>
            <p>{visibleInterviews.length} interviews · {view === 'upcoming' ? 'Nearest dates appear first.' : 'Most recent rounds appear first.'}</p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="form-field">
              <span>Customer</span>
              <select aria-label="Filter interviews by customer" value={customerFilter} onChange={(event) => setCustomerFilter(event.target.value)}>
                <option value="">All customers</option>
                {customerOptions.map((customer) => <option key={customer} value={customer}>{customer}</option>)}
              </select>
            </label>
            <button type="button" className="btn btn-outline" onClick={() => void loadData()} disabled={loading}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </div>
        <div className="recruiter-interview-tabs" role="group" aria-label="Interview date range">
          <button
            type="button"
            aria-pressed={view === 'upcoming'}
            className={view === 'upcoming' ? 'active' : ''}
            onClick={() => setView('upcoming')}
          >
            Upcoming <span>{upcomingInterviews.length}</span>
          </button>
          <button
            type="button"
            aria-pressed={view === 'history'}
            className={view === 'history' ? 'active' : ''}
            onClick={() => setView('history')}
          >
            History <span>{historicalInterviews.length}</span>
          </button>
        </div>
        {loading ? (
          <div className="customer-empty">Loading interviews…</div>
        ) : visibleInterviews.length === 0 ? (
          <div className="customer-empty">
            {customerFilter
              ? 'No interviews in this view match the selected customer.'
              : view === 'upcoming' ? 'No upcoming interviews are scheduled.' : 'No past interview rounds yet.'}
          </div>
        ) : (
          <div className="recruiter-interview-list">
            {interviewPage.items.map((interview) => (
              <article className="recruiter-interview-card" key={interview.interview_id}>
                <div className="recruiter-interview-main">
                  <div className="recruiter-interview-card-heading">
                    <div>
                      <strong>{interview.candidate_name}</strong>
                      <span>Round {interview.round_number} · {interview.application_number}</span>
                    </div>
                    <span className={`recruiter-interview-status ${isUpcoming(interview) ? 'upcoming' : 'history'}`}>
                      {interview.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="recruiter-interview-context">{interview.job_title} <span>·</span> {interview.company_name}</p>
                  <div className="recruiter-interview-meta">
                    <span><Clock size={13} /> {dateLabel(interview.scheduled_start)} – {dateLabel(interview.scheduled_end)}</span>
                    <span>{interview.interview_type.replace(/_/g, ' ')}</span>
                    <span>Interviewer: {interview.interviewer_name || 'Not assigned'}</span>
                  </div>
                  {interview.location_or_link && <p className="recruiter-interview-location">{interview.location_or_link}</p>}
                  {interview.status === 'SCHEDULED' && (
                    <details className="recruiter-outcome">
                      <summary>Record outcome <ChevronDown size={14} /></summary>
                      <div className="recruiter-outcome-fields">
                        <label className="form-field">
                          <span>Interview result</span>
                          <select
                            value={nextStatus[interview.interview_id] ?? ''}
                            onChange={(event) => setNextStatus((current) => ({
                              ...current,
                              [interview.interview_id]: event.target.value as 'COMPLETED' | 'CANCELLED' | 'NO_SHOW' | '',
                            }))}
                          >
                            <option value="">Select outcome</option>
                            <option value="COMPLETED">Completed</option>
                            <option value="NO_SHOW">No show</option>
                            <option value="CANCELLED">Cancelled</option>
                          </select>
                        </label>
                        <button
                          type="button"
                          className="btn btn-outline"
                          disabled={!nextStatus[interview.interview_id] || savingInterviewId === interview.interview_id}
                          onClick={() => void updateInterview(interview.interview_id)}
                        >
                          {savingInterviewId === interview.interview_id ? 'Saving…' : 'Save outcome'}
                        </button>
                      </div>
                    </details>
                  )}
                </div>
              </article>
            ))}
            <PaginationControls
              page={interviewPage.page}
              pageCount={interviewPage.pageCount}
              total={interviewPage.total}
              onPageChange={interviewPage.setPage}
            />
          </div>
        )}
      </section>
    </div>
  )
}
