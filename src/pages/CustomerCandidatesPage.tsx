import React, { useEffect, useState } from 'react'
import {
  Users,
  CheckCircle2,
  XCircle,
  PauseCircle,
  Clock,
  Eye,
  Building,
  RefreshCw,
} from 'lucide-react'
import { CustomerSharedCandidate } from '../types/recruitment'
import { fetchCustomerSharedCandidates, submitCandidateDecision } from '../api/recruitment'
import { DocumentPreviewModal } from '../components/DocumentPreviewModal'
import PaginationControls, { useListPagination } from '../components/PaginationControls'
import { useToast } from '../context/ToastContext'

type CustomerDecision = 'SCREENING_PASSED' | 'SCREENING_REJECTED' | 'SHORTLIST' | 'REJECT' | 'HOLD'

function decisionActionLabel(action: CustomerDecision) {
  const labels: Record<CustomerDecision, string> = {
    SCREENING_PASSED: 'Pass screening',
    SCREENING_REJECTED: 'Reject at screening',
    SHORTLIST: 'Shortlist after interview',
    REJECT: 'Reject after interview',
    HOLD: 'Hold at screening',
  }
  return labels[action]
}

function candidateStageStatus(candidate: CustomerSharedCandidate) {
  if (candidate.customer_decision === 'SCREENING_REJECTED') return 'Rejected at screening'
  if (candidate.customer_decision === 'SHORTLIST') return 'Shortlisted after interview'
  if (candidate.customer_decision === 'REJECT') return 'Rejected after interview'
  if (candidate.application_status === 'APPLIED' && candidate.customer_decision === 'HOLD') return 'On hold at screening'
  if (candidate.application_status === 'APPLIED') return 'Awaiting your screening decision'
  if (candidate.application_status === 'SCREENING') return 'Screening passed · Awaiting recruiter interview'
  if (candidate.application_status === 'INTERVIEW') {
    if (candidate.latest_interview_status === 'COMPLETED') return 'Interview completed · Feedback needed'
    if (candidate.latest_interview_status === 'SCHEDULED') return 'Interview scheduled'
    if (candidate.latest_interview_status) return `Interview ${candidate.latest_interview_status.replace(/_/g, ' ').toLowerCase()} · Awaiting recruiter follow-up`
    return 'Interview stage'
  }
  if (candidate.application_status === 'SHORTLISTED') return 'Shortlisted after interview'
  if (candidate.application_status === 'REJECTED') return 'Rejected'
  if (candidate.application_status === 'SELECTED') return 'Selected'
  if (candidate.application_status === 'WITHDRAWN') return 'Withdrawn'
  return candidate.application_status.replace(/_/g, ' ')
}

export default function CustomerCandidatesPage() {
  const [candidates, setCandidates] = useState<CustomerSharedCandidate[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const showToast = useToast()

  // Decision Modal State
  const [decisionModal, setDecisionModal] = useState<{
    shareId: number
    candidateName: string
    action: CustomerDecision
  } | null>(null)
  const [decisionNotes, setDecisionNotes] = useState('')

  // Preview Modal
  const [previewShareId, setPreviewShareId] = useState<number | null>(null)
  const [previewCandidateName, setPreviewCandidateName] = useState('')
  const [previewExpiresAt, setPreviewExpiresAt] = useState<string | null>(null)
  const candidatePage = useListPagination(candidates)

  useEffect(() => {
    loadSharedCandidates()
  }, [])

  async function loadSharedCandidates() {
    try {
      setLoading(true)
      setError('')
      const data = await fetchCustomerSharedCandidates()
      setCandidates(data.candidates)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load candidates'
      setError(msg)
      showToast(msg, 'error')
    } finally {
      setLoading(false)
    }
  }

  async function handleConfirmDecision() {
    if (!decisionModal) return
    try {
      setLoading(true)
      const res = await submitCandidateDecision(
        decisionModal.shareId,
        decisionModal.action,
        decisionNotes || undefined
      )
      showToast(
        res.emailWarning ? `${res.message} ${res.emailWarning}` : res.message,
        res.emailWarning ? 'error' : 'success',
      )
      setDecisionModal(null)
      setDecisionNotes('')
      await loadSharedCandidates()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Decision recording failed'
      showToast(msg, 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Candidate Profiles</h1>
          <p className="text-sm text-slate-500 mt-1">
            Review candidate submissions shared by DTS Consulting, preview resumes, and record decisions.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void loadSharedCandidates()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 text-xs font-semibold rounded-lg border border-blue-200">
            <Users className="w-4 h-4" />
            {candidates.length} Profiles Presented
          </span>
        </div>
      </div>

      {/* Candidate Cards Grid */}
      {error ? (
        <div className="form-error" role="alert">{error}</div>
      ) : candidates.length === 0 && !loading ? (
        <div className="text-center py-20 bg-white rounded-xl border border-slate-200 shadow-sm">
          <Users className="w-12 h-12 mx-auto text-slate-300 mb-2" />
          <h3 className="text-slate-700 font-semibold">No candidates under review</h3>
          <p className="text-xs text-slate-400 mt-1">
            Your DTS recruitment team will present candidate profiles here as they are screened.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {candidatePage.items.map((cand) => {
            const isExpired = !cand.is_accessible
            const decisionIsFinal = ['SHORTLIST', 'REJECT', 'SCREENING_REJECTED'].includes(cand.customer_decision ?? '')
              || ['SHORTLISTED', 'REJECTED', 'SELECTED', 'WITHDRAWN'].includes(cand.application_status)
            const canDecideScreening = cand.application_status === 'APPLIED' && !decisionIsFinal
            const canDecideAfterInterview = cand.application_status === 'INTERVIEW'
              && cand.latest_interview_status === 'COMPLETED'
              && !decisionIsFinal

            return (
              <div
                key={cand.share_id}
                className="bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition flex flex-col justify-between overflow-hidden"
              >
                {/* Header */}
                <div className="p-5 border-b border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600 flex items-center gap-1">
                      <Building className="w-3 h-3" />
                      {cand.requirement_code}
                    </span>

                    {/* Expiration Badge */}
                    {isExpired ? (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-rose-100 text-rose-700 flex items-center gap-1">
                        <Clock className="w-3 h-3" /> Expired (24h)
                      </span>
                    ) : (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {Math.floor(cand.minutes_remaining / 60)}h {cand.minutes_remaining % 60}m left
                      </span>
                    )}
                  </div>

                  <h3 className="font-bold text-slate-900 text-base mt-2">{cand.candidate_name}</h3>
                  <p className="text-xs text-slate-500 font-medium">{cand.job_title}</p>
                </div>

                {/* Details */}
                <div className="p-5 space-y-3 flex-1 text-xs text-slate-600">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-slate-400 block text-[11px]">Experience</span>
                      <strong className="text-slate-800">{cand.total_experience_years} Years</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Location</span>
                      <strong className="text-slate-800">{cand.current_location}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Notice Period</span>
                      <strong className="text-slate-800">{cand.notice_period_days} Days</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Expected CTC</span>
                      <strong className="text-slate-800">₹{cand.expected_ctc ?? 'N/A'} LPA</strong>
                    </div>
                  </div>

                  <div>
                    <span className="text-slate-400 block text-[11px]">Core Skills</span>
                    <p className="font-medium text-slate-700 truncate">{cand.primary_skills}</p>
                  </div>
                  {(cand.resume_verification_status !== 'VERIFIED'
                    || cand.resume_malware_scan_status !== 'CLEAN') && (
                      <p className="rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
                        This resume has not completed verification and security scanning. It is shared with candidate consent; review it cautiously.
                      </p>
                    )}

                  <div className={`rounded-lg border p-3 ${
                    decisionIsFinal
                      ? cand.application_status === 'REJECTED' ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : canDecideAfterInterview ? 'border-blue-200 bg-blue-50 text-blue-800' : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}>
                    <strong>Status: {candidateStageStatus(cand)}</strong>
                    {cand.decision_notes && (
                      <p className="mt-1 text-[11px] italic">Feedback: {cand.decision_notes}</p>
                    )}
                    {decisionIsFinal && <p className="mt-1 text-[11px] font-medium">This decision is final.</p>}
                  </div>
                </div>

                {/* Card Actions */}
                <div className="p-4 bg-slate-50 border-t border-slate-100 space-y-2">
                  <button
                    onClick={() => {
                      setPreviewShareId(cand.share_id)
                      setPreviewCandidateName(cand.candidate_name)
                      setPreviewExpiresAt(cand.access_expires_at)
                    }}
                    disabled={isExpired}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-blue-700 bg-white border border-blue-200 rounded-lg hover:bg-blue-50 transition disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview Resume & Profile
                  </button>

                  {canDecideScreening && (
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        disabled={isExpired || loading}
                        onClick={() => setDecisionModal({
                          shareId: cand.share_id,
                          candidateName: cand.candidate_name,
                          action: 'SCREENING_PASSED',
                        })}
                        className="py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition inline-flex items-center justify-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Pass screening
                      </button>
                      <button
                        type="button"
                        disabled={isExpired || loading}
                        onClick={() => setDecisionModal({
                          shareId: cand.share_id,
                          candidateName: cand.candidate_name,
                          action: 'HOLD',
                        })}
                        className="py-1.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition inline-flex items-center justify-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <PauseCircle className="w-3 h-3" /> Hold
                      </button>
                      <button
                        type="button"
                        disabled={isExpired || loading}
                        onClick={() => setDecisionModal({
                          shareId: cand.share_id,
                          candidateName: cand.candidate_name,
                          action: 'SCREENING_REJECTED',
                        })}
                        className="py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition inline-flex items-center justify-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <XCircle className="w-3 h-3" /> Reject
                      </button>
                    </div>
                  )}
                  {canDecideAfterInterview && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={loading || cand.share_status === 'REVOKED'}
                        onClick={() => setDecisionModal({
                          shareId: cand.share_id,
                          candidateName: cand.candidate_name,
                          action: 'SHORTLIST',
                        })}
                        className="py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition inline-flex items-center justify-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Shortlist after interview
                      </button>
                      <button
                        type="button"
                        disabled={loading || cand.share_status === 'REVOKED'}
                        onClick={() => setDecisionModal({
                          shareId: cand.share_id,
                          candidateName: cand.candidate_name,
                          action: 'REJECT',
                        })}
                        className="py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition inline-flex items-center justify-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <XCircle className="w-3 h-3" /> Reject after interview
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
          <div className="col-span-full">
            <PaginationControls
              page={candidatePage.page}
              pageCount={candidatePage.pageCount}
              total={candidatePage.total}
              onPageChange={candidatePage.setPage}
            />
          </div>
        </div>
      )}

      {/* Decision Dialog */}
      {decisionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-800">
              Confirm {decisionActionLabel(decisionModal.action)}?
            </h3>
            <p className="text-sm text-slate-600">
              Candidate: <strong>{decisionModal.candidateName}</strong>
            </p>
            <p className="text-sm text-slate-600">
              {['SCREENING_PASSED', 'SCREENING_REJECTED', 'HOLD'].includes(decisionModal.action)
                ? 'This is a screening-stage decision. Passing allows the recruiter to schedule an interview.'
                : 'This is a final decision after the interview.'}
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {['SHORTLIST', 'REJECT'].includes(decisionModal.action) ? 'Interview feedback for recruiter' : 'Screening feedback for recruiter'}
              </label>
              <textarea
                rows={3}
                value={decisionNotes}
                onChange={(e) => setDecisionNotes(e.target.value)}
                placeholder="Optional feedback or notes..."
                className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setDecisionModal(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDecision}
                disabled={loading}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
              >
                Confirm Decision
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Document In-Browser Preview Modal */}
      <DocumentPreviewModal
        shareId={previewShareId}
        candidateName={previewCandidateName}
        isOpen={Boolean(previewShareId)}
        onClose={() => setPreviewShareId(null)}
        expiresAt={previewExpiresAt}
      />
    </div>
  )
}
