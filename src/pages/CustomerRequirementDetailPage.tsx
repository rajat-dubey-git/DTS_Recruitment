import { useEffect, useState } from 'react'
import { ArrowLeft, BriefcaseBusiness, CheckCircle2, Eye, PauseCircle, RefreshCw, Users, XCircle } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { fetchCustomerSharedCandidates, submitCandidateDecision } from '../api/recruitment'
import { workspaceApi } from '../api/workspace'
import type { CustomerRequirement, CustomerRequirementRequest } from '../api/workspace'
import type { CustomerSharedCandidate } from '../types/recruitment'
import CustomerSharedCandidateDetailsModal from '../components/CustomerSharedCandidateDetailsModal'
import { useToast } from '../context/ToastContext'
import { formatDate, formatDateTime } from '../utils/dateTime'

type CustomerDecision = 'SCREENING_PASSED' | 'SCREENING_REJECTED' | 'SHORTLIST' | 'REJECT' | 'HOLD'

function label(value: string | null | undefined) {
  return value ? value.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (letter) => letter.toUpperCase()) : '—'
}

function display(value: number | string | null) {
  return value === null || value === '' ? 'Not specified' : String(value)
}

function candidateStageStatus(candidate: CustomerSharedCandidate) {
  if (candidate.customer_decision === 'SCREENING_REJECTED') return 'Rejected at screening'
  if (candidate.customer_decision === 'SHORTLIST') return 'Shortlisted after interview'
  if (candidate.customer_decision === 'REJECT') return 'Rejected after interview'
  if (candidate.application_status === 'APPLIED' && candidate.customer_decision === 'HOLD') return 'On hold at screening'
  if (candidate.application_status === 'APPLIED') return 'Awaiting screening decision'
  if (candidate.application_status === 'SCREENING') return 'Screening passed · Awaiting interview'
  if (candidate.application_status === 'INTERVIEW' && candidate.latest_interview_status === 'COMPLETED') return 'Interview completed · Feedback needed'
  if (candidate.application_status === 'INTERVIEW') return 'Interview in progress'
  return label(candidate.application_status)
}

export default function CustomerRequirementDetailPage() {
  const { requirementId: rawRequirementId, intakeId: rawIntakeId } = useParams()
  const isRequestRoute = rawIntakeId !== undefined
  const detailId = Number(rawIntakeId ?? rawRequirementId)
  const validDetailId = Number.isSafeInteger(detailId) && detailId > 0
  const [requirement, setRequirement] = useState<CustomerRequirement | null>(null)
  const [requirementRequest, setRequirementRequest] = useState<CustomerRequirementRequest | null>(null)
  const [candidates, setCandidates] = useState<CustomerSharedCandidate[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshingCandidates, setRefreshingCandidates] = useState(false)
  const [error, setError] = useState('')
  const [savingDecision, setSavingDecision] = useState(false)
  const [decisionModal, setDecisionModal] = useState<{
    candidate: CustomerSharedCandidate
    action: CustomerDecision
  } | null>(null)
  const [decisionNotes, setDecisionNotes] = useState('')
  const [previewCandidate, setPreviewCandidate] = useState<CustomerSharedCandidate | null>(null)
  const showToast = useToast()
  const requirementId = requirement?.requirement_id

  useEffect(() => {
    let active = true
    setRequirement(null)
    setRequirementRequest(null)
    setCandidates([])
    if (!validDetailId) {
      setError('This requirement could not be found.')
      setLoading(false)
      return () => { active = false }
    }

    setLoading(true)
    setError('')
    void (async () => {
      try {
        const result = await workspaceApi.listCustomerRequirements()
        if (!active) return

        let selectedRequirement: CustomerRequirement | undefined
        if (isRequestRoute) {
          const selectedRequest = result.requests.find((item) => item.intake_id === detailId)
          if (!selectedRequest) {
            setError('This requirement request could not be found in your customer account.')
            return
          }
          setRequirementRequest(selectedRequest)
          if (selectedRequest.requirement_id !== null) {
            selectedRequirement = result.requirements.find(
              (item) => item.requirement_id === selectedRequest.requirement_id,
            )
          }
        } else {
          selectedRequirement = result.requirements.find((item) => item.requirement_id === detailId)
          if (!selectedRequirement) {
            setError('This requirement could not be found in your customer account.')
            return
          }
        }

        if (selectedRequirement) {
          setRequirement(selectedRequirement)
          setRequirementRequest(null)
          const candidateResult = await fetchCustomerSharedCandidates()
          if (!active) return
          setCandidates(candidateResult.candidates.filter(
            (candidate) => candidate.requirement_id === selectedRequirement?.requirement_id,
          ))
        }
      } catch (loadError: unknown) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load requirement details.')
      } finally {
        if (active) setLoading(false)
      }
    })()

    return () => { active = false }
  }, [detailId, isRequestRoute, validDetailId])

  async function handleConfirmDecision() {
    if (!decisionModal) return
    setSavingDecision(true)
    let decisionRecorded = false
    try {
      const result = await submitCandidateDecision(
        decisionModal.candidate.share_id,
        decisionModal.action,
        decisionNotes || undefined,
      )
      if (result.requirementFilled) {
        setRequirement((current) => current ? { ...current, status: 'FILLED' } : current)
      }
      showToast(
        result.emailWarning ? `${result.message} ${result.emailWarning}` : result.message,
        result.emailWarning ? 'error' : 'success',
      )
      setDecisionModal(null)
      setDecisionNotes('')
      decisionRecorded = true
    } catch (decisionError: unknown) {
      showToast(decisionError instanceof Error ? decisionError.message : 'Unable to record this decision.', 'error')
    }

    if (decisionRecorded) {
      try {
        const refreshed = await fetchCustomerSharedCandidates()
        setCandidates(refreshed.candidates.filter((candidate) => candidate.requirement_id === requirementId))
      } catch {
        showToast('The decision was recorded, but candidate statuses could not be refreshed.', 'error')
      }
    }
    setSavingDecision(false)
  }

  async function refreshSharedCandidates() {
    if (!requirementId) return
    setRefreshingCandidates(true)
    try {
      const result = await fetchCustomerSharedCandidates()
      setCandidates(result.candidates.filter((candidate) => candidate.requirement_id === requirementId))
    } catch (refreshError: unknown) {
      setError(refreshError instanceof Error ? refreshError.message : 'Unable to refresh shared candidates.')
    } finally {
      setRefreshingCandidates(false)
    }
  }

  return (
    <div className="dashboard">
      <Link to="/app/my-requirements" className="btn btn-outline customer-back-link">
        <ArrowLeft size={15} /> Back to My Requirements
      </Link>

      {loading ? (
        <section className="panel customer-empty" role="status">Loading requirement details…</section>
      ) : error ? (
        <div className="form-error" role="alert">{error}</div>
      ) : requirement ? (
        <>
          <div className="page-heading">
            <div>
              <div className="eyebrow">REQUIREMENT {requirement.requirement_number}</div>
              <h1>{requirement.job_title}</h1>
              <p>Service order {requirement.order_number} · Created {formatDateTime(requirement.created_at)}</p>
            </div>
            <span className="agreement-status">{label(requirement.status)}</span>
          </div>

          <section className="panel customer-requirement-detail">
            <details className="customer-requirement-summary">
              <summary>
                Requirement information
                <span>{requirement.headcount} positions · {label(requirement.work_mode)} · {label(requirement.employment_schedule)}</span>
              </summary>
              <dl className="customer-requirement-facts">
                <div><dt>Status</dt><dd>{label(requirement.status)}</dd></div>
                <div><dt>Headcount</dt><dd>{requirement.headcount} position(s)</dd></div>
                <div><dt>Work mode</dt><dd>{label(requirement.work_mode)}</dd></div>
                <div><dt>Work location</dt><dd>{requirement.work_location || 'Not specified'}</dd></div>
                <div><dt>Schedule</dt><dd>{label(requirement.employment_schedule)}</dd></div>
                <div><dt>Hours per week</dt><dd>{display(requirement.hours_per_week)}</dd></div>
                <div><dt>Experience</dt><dd>{requirement.experience_min_years ?? 0} – {requirement.experience_max_years ?? 'Any'} years</dd></div>
                <div><dt>Salary range</dt><dd>{requirement.salary_min === null && requirement.salary_max === null
                  ? 'Not specified'
                  : `${requirement.salary_min ?? 'Not specified'} – ${requirement.salary_max ?? 'Not specified'}`}</dd></div>
                <div><dt>Target join date</dt><dd>{requirement.target_join_date ? formatDate(requirement.target_join_date) : 'Not set'}</dd></div>
                <div><dt>Required skills</dt><dd>{requirement.required_skills || 'Not specified'}</dd></div>
              </dl>
              <div className="customer-requirement-description">
                <h3>Job description</h3>
                <p>{requirement.job_description || 'No job description provided.'}</p>
              </div>
            </details>
          </section>

          <section className="panel">
            <div className="customer-toolbar">
              <div>
                <h2><Users size={17} /> Candidates shared with you</h2>
                <p>Only profiles shared for {requirement.requirement_number} are shown here.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="agreement-status">{candidates.length} candidate{candidates.length === 1 ? '' : 's'}</span>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => void refreshSharedCandidates()}
                  disabled={refreshingCandidates}
                >
                  <RefreshCw size={14} /> {refreshingCandidates ? 'Refreshing…' : 'Refresh'}
                </button>
              </div>
            </div>
            <p className="customer-candidate-action-hint">
              Review profiles and choose an action for the candidate’s current stage. Shortlisting is available after an interview is completed.
            </p>
            {candidates.length === 0 ? (
              <div className="customer-empty">
                <BriefcaseBusiness size={18} />
                No candidates have been shared for this requirement yet.
              </div>
            ) : (
              <div className="customer-shared-candidate-list">
                {candidates.map((candidate) => {
                  const isExpired = !candidate.is_accessible
                  const isFinal = ['SHORTLIST', 'REJECT', 'SCREENING_REJECTED'].includes(candidate.customer_decision ?? '')
                    || ['SHORTLISTED', 'REJECTED', 'SELECTED', 'WITHDRAWN'].includes(candidate.application_status)
                  const canDecideScreening = candidate.application_status === 'APPLIED'
                    && candidate.customer_decision !== 'SCREENING_PASSED'
                    && !isFinal
                  const canDecideAfterInterview = candidate.application_status === 'INTERVIEW'
                    && candidate.latest_interview_status === 'COMPLETED'
                    && !isFinal

                  return (
                    <article className="customer-shared-candidate-row" key={candidate.share_id}>
                      <div className="customer-shared-candidate-summary">
                        <div className="customer-shared-candidate-heading">
                          <strong>{candidate.candidate_name}</strong>
                          <span className="agreement-status">{candidateStageStatus(candidate)}</span>
                        </div>
                        <p>
                          {candidate.total_experience_years ?? 'Experience not listed'} years ·{' '}
                          {candidate.current_location || 'Location not listed'} ·{' '}
                          {candidate.primary_skills || 'Skills not listed'}
                        </p>
                        {(candidate.resume_verification_status !== 'VERIFIED'
                          || candidate.resume_malware_scan_status !== 'CLEAN') && (
                            <small className="customer-candidate-resume-warning">
                              Resume verification or security scanning is pending; review the resume cautiously.
                            </small>
                          )}
                        {candidate.decision_notes && <small>Feedback: {candidate.decision_notes}</small>}
                        {isExpired && <small className="customer-share-expired">Shared profile access has expired.</small>}
                      </div>
                      <div className="customer-shared-candidate-actions">
                        <button
                          type="button"
                          className="btn btn-outline"
                          disabled={isExpired}
                          onClick={() => setPreviewCandidate(candidate)}
                        >
                          <Eye size={14} /> View profile
                        </button>
                        {canDecideScreening && (
                          <>
                            <button
                              type="button"
                              className="btn btn-primary"
                              disabled={isExpired || savingDecision}
                              onClick={() => setDecisionModal({ candidate, action: 'SCREENING_PASSED' })}
                            >
                              <CheckCircle2 size={14} /> Pass
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline customer-hold-button"
                              disabled={isExpired || savingDecision}
                              onClick={() => setDecisionModal({ candidate, action: 'HOLD' })}
                            >
                              <PauseCircle size={14} /> Hold
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline customer-reject-button"
                              disabled={isExpired || savingDecision}
                              onClick={() => setDecisionModal({ candidate, action: 'SCREENING_REJECTED' })}
                            >
                              <XCircle size={14} /> Reject
                            </button>
                          </>
                        )}
                        {canDecideAfterInterview && (
                          <>
                            <button
                              type="button"
                              className="btn btn-primary"
                              disabled={savingDecision || candidate.share_status === 'REVOKED'}
                              onClick={() => setDecisionModal({ candidate, action: 'SHORTLIST' })}
                            >
                              <CheckCircle2 size={14} /> Shortlist
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline customer-reject-button"
                              disabled={savingDecision || candidate.share_status === 'REVOKED'}
                              onClick={() => setDecisionModal({ candidate, action: 'REJECT' })}
                            >
                              <XCircle size={14} /> Reject
                            </button>
                          </>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>
        </>
      ) : requirementRequest ? (
        <>
          <div className="page-heading">
            <div>
              <div className="eyebrow">REQUEST #{requirementRequest.intake_id}</div>
              <h1>{requirementRequest.job_title || 'Requirement request'}</h1>
              <p>
                {requirementRequest.submitted_at ? 'Submitted' : 'Created'}{' '}
                {formatDateTime(requirementRequest.submitted_at ?? requirementRequest.created_at)}
              </p>
            </div>
            <span className="agreement-status">{label(requirementRequest.status)}</span>
          </div>

          <section className="panel customer-requirement-detail">
            <details className="customer-requirement-summary">
              <summary>
                Requirement information
                <span>
                  {requirementRequest.headcount ?? '—'} positions · {label(requirementRequest.work_mode)} ·{' '}
                  {label(requirementRequest.employment_schedule)}
                </span>
              </summary>
              <dl className="customer-requirement-facts">
                <div><dt>Status</dt><dd>{label(requirementRequest.status)}</dd></div>
                <div><dt>Headcount</dt><dd>{display(requirementRequest.headcount)}</dd></div>
                <div><dt>Work mode</dt><dd>{label(requirementRequest.work_mode)}</dd></div>
                <div><dt>Work location</dt><dd>{requirementRequest.work_location || 'Not specified'}</dd></div>
                <div><dt>Schedule</dt><dd>{label(requirementRequest.employment_schedule)}</dd></div>
                <div><dt>Hours per week</dt><dd>{display(requirementRequest.hours_per_week)}</dd></div>
                <div><dt>Experience</dt><dd>
                  {requirementRequest.experience_min_years ?? 0} – {requirementRequest.experience_max_years ?? 'Any'} years
                </dd></div>
                <div><dt>Salary range</dt><dd>
                  {requirementRequest.salary_min === null && requirementRequest.salary_max === null
                    ? 'Not specified'
                    : `${requirementRequest.salary_min ?? 'Not specified'} – ${requirementRequest.salary_max ?? 'Not specified'}`}
                </dd></div>
                <div><dt>Target join date</dt><dd>{requirementRequest.target_join_date ? formatDate(requirementRequest.target_join_date) : 'Not set'}</dd></div>
                <div><dt>Required skills</dt><dd>
                  {requirementRequest.skills_requested.length > 0
                    ? requirementRequest.skills_requested.join(', ')
                    : 'Not specified'}
                </dd></div>
              </dl>
              <div className="customer-requirement-description">
                <h3>Job description</h3>
                <p>{requirementRequest.job_description || 'No job description provided.'}</p>
              </div>
            </details>
          </section>

          <section className="panel">
            <div className="customer-toolbar">
              <div>
                <h2><Users size={17} /> Candidates shared with you</h2>
                <p>Candidate profiles will appear here after this request is approved and recruitment begins.</p>
              </div>
              <span className="agreement-status">0 candidates</span>
            </div>
            <div className="customer-empty">
              <BriefcaseBusiness size={18} />
              There are no candidates to review for this request yet.
            </div>
          </section>
        </>
      ) : null}
      {decisionModal && (
        <div className="customer-candidate-modal-overlay" role="presentation">
          <section className="customer-decision-modal" role="dialog" aria-modal="true" aria-labelledby="customer-decision-title">
            <h2 id="customer-decision-title">Confirm {label(decisionModal.action)}?</h2>
            <p>Candidate: <strong>{decisionModal.candidate.candidate_name}</strong></p>
            <p>
              {['SCREENING_PASSED', 'SCREENING_REJECTED', 'HOLD'].includes(decisionModal.action)
                ? 'This screening decision will be shared with the recruiter.'
                : 'This interview decision will be shared with the recruiter.'}
            </p>
            <label>
              Feedback for recruiter (optional)
              <textarea
                rows={3}
                maxLength={1000}
                value={decisionNotes}
                onChange={(event) => setDecisionNotes(event.target.value)}
                placeholder="Add feedback or notes..."
              />
            </label>
            <div className="customer-decision-modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setDecisionModal(null)} disabled={savingDecision}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={() => void handleConfirmDecision()} disabled={savingDecision}>
                {savingDecision ? 'Saving…' : 'Confirm decision'}
              </button>
            </div>
          </section>
        </div>
      )}
      <CustomerSharedCandidateDetailsModal
        shareId={previewCandidate?.share_id ?? null}
        candidateName={previewCandidate?.candidate_name ?? ''}
        expiresAt={previewCandidate?.access_expires_at ?? null}
        showUnscannedWarning={Boolean(previewCandidate && (
          previewCandidate.resume_verification_status !== 'VERIFIED'
          || previewCandidate.resume_malware_scan_status !== 'CLEAN'
        ))}
        onClose={() => setPreviewCandidate(null)}
      />
    </div>
  )
}
