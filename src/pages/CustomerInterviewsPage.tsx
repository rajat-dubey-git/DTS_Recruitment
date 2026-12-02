import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, Clock3, ExternalLink, MapPin, RefreshCw, Video } from 'lucide-react'
import { workspaceApi } from '../api/workspace'
import type { CustomerInterview } from '../api/workspace'
import PaginationControls, { useListPagination } from '../components/PaginationControls'
import { dateTimeTimestamp, formatDateTime } from '../utils/dateTime'

function label(value: string) {
  return value.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (letter) => letter.toUpperCase())
}

function safeMeetingUrl(value: string) {
  const trimmedValue = value.trim()
  const hasProtocol = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmedValue)
  const urlValue = hasProtocol
    ? trimmedValue
    : `https://${trimmedValue}`
  try {
    const url = new URL(urlValue)
    const hasSafeHost = hasProtocol || url.hostname.includes('.')
    return hasSafeHost && (url.protocol === 'https:' || url.protocol === 'http:') ? url.href : null
  } catch {
    return null
  }
}

export default function CustomerInterviewsPage() {
  const [interviews, setInterviews] = useState<CustomerInterview[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [view, setView] = useState<'upcoming' | 'history'>('upcoming')
  const now = Date.now()
  const isUpcoming = (interview: CustomerInterview) => {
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
  const visibleInterviews = view === 'upcoming' ? upcomingInterviews : historicalInterviews
  const interviewPage = useListPagination(visibleInterviews, view)

  const loadInterviews = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setInterviews(await workspaceApi.listCustomerInterviews())
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load your interview schedule.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadInterviews()
  }, [loadInterviews])

  return (
    <div className="dashboard">
      <div className="page-heading">
        <div>
          <div className="eyebrow">CUSTOMER PORTAL</div>
          <h1>Interviews</h1>
          <p>Upcoming candidate interviews and meeting links for your organisation.</p>
        </div>
        <button type="button" className="btn btn-outline" onClick={() => void loadInterviews()} disabled={loading}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      {error && <div className="form-error" role="alert">{error}</div>}
      <section className="panel">
        {loading ? (
          <div className="customer-empty">Loading interviews…</div>
        ) : interviews.length === 0 ? (
          <div className="customer-empty"><CalendarDays size={18} /> No interviews are scheduled for candidates shared with your organisation.</div>
        ) : (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4">
                <p className="text-sm font-medium text-blue-800">Upcoming &amp; scheduled</p>
                <p className="mt-1 text-2xl font-bold text-blue-950">{upcomingInterviews.length}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm font-medium text-slate-600">Past interview rounds</p>
                <p className="mt-1 text-2xl font-bold text-slate-800">{historicalInterviews.length}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div className="inline-flex rounded-lg bg-slate-100 p-1" role="tablist" aria-label="Interview schedule">
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === 'upcoming'}
                  className={`rounded-md px-3 py-2 text-sm font-medium ${view === 'upcoming' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                  onClick={() => setView('upcoming')}
                >
                  Upcoming ({upcomingInterviews.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === 'history'}
                  className={`rounded-md px-3 py-2 text-sm font-medium ${view === 'history' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                  onClick={() => setView('history')}
                >
                  Past rounds ({historicalInterviews.length})
                </button>
              </div>
              <p className="text-xs text-slate-500">
                {view === 'upcoming'
                  ? 'Completed, cancelled, and missed rounds are kept under Past rounds.'
                  : 'Interview history is retained for reference.'}
              </p>
            </div>

            {visibleInterviews.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center">
                <CalendarDays size={24} className="mx-auto text-slate-400" />
                <h2 className="mt-3 font-semibold text-slate-800">
                  {view === 'upcoming' ? 'No upcoming interviews' : 'No past rounds'}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {view === 'upcoming'
                    ? 'New interview schedules will appear here when recruiters arrange them.'
                    : 'Completed and previous interview rounds will appear here.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {interviewPage.items.map((interview) => {
                  const meetingUrl = interview.location_or_link
                    ? safeMeetingUrl(interview.location_or_link)
                    : null
                  const canJoin = isUpcoming(interview) && meetingUrl !== null
                  return (
                    <article
                      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300 sm:p-5"
                      key={interview.interview_id}
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-base font-semibold text-slate-900">
                              {interview.candidate_name} <span className="font-normal text-slate-500">· Round {interview.round_number}</span>
                            </h2>
                            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                              isUpcoming(interview) ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-600'
                            }`}>
                              {label(interview.status)}
                            </span>
                          </div>
                          <p className="mt-1 text-sm text-slate-700">{interview.job_title}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            {interview.requirement_number} · Application {interview.application_number}
                          </p>

                          <div className="mt-4 grid gap-3 text-sm text-slate-600 sm:grid-cols-2">
                            <p className="flex items-start gap-2">
                              <Clock3 size={16} className="mt-0.5 shrink-0 text-slate-400" />
                              <span>{formatDateTime(interview.scheduled_start)} – {formatDateTime(interview.scheduled_end)}</span>
                            </p>
                            <p className="flex items-start gap-2">
                              {interview.interview_type === 'VIDEO' ? (
                                <Video size={16} className="mt-0.5 shrink-0 text-slate-400" />
                              ) : (
                                <MapPin size={16} className="mt-0.5 shrink-0 text-slate-400" />
                              )}
                              <span>{label(interview.interview_type)}</span>
                            </p>
                          </div>
                          {interview.interviewer_name && (
                            <p className="mt-3 text-xs text-slate-500">Interviewer: {interview.interviewer_name}</p>
                          )}
                          {interview.location_or_link && !meetingUrl && (
                            <p className="mt-2 break-words text-sm text-slate-600">{interview.location_or_link}</p>
                          )}
                        </div>
                        <div className="shrink-0">
                          {canJoin && (
                            <a
                              href={meetingUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="customer-meeting-link"
                            >
                              Join meeting <ExternalLink size={14} />
                            </a>
                          )}
                        </div>
                      </div>
                    </article>
                  )
                })}
                <PaginationControls
                  page={interviewPage.page}
                  pageCount={interviewPage.pageCount}
                  total={interviewPage.total}
                  onPageChange={interviewPage.setPage}
                />
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
