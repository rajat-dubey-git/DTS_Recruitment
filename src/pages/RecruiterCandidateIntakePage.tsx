import { useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import {
  CheckCircle2,
  FileText,
  Plus,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react'
import { workspaceApi } from '../api/workspace'
import { useToast } from '../context/ToastContext'
import { useNavigate } from 'react-router-dom'

type CandidateDraft = {
  draftId: number
  firstName: string
  lastName: string
  email: string
  mobile: string
  currentCity: string
  currentState: string
  totalExperienceYears: string
  currentCtc: string
  expectedCtc: string
  noticePeriodDays: string
  profileSummary: string
  skills: string
  resume: File | null
}

const UPLOAD_BATCH_SIZE = 10
const MAX_RESUME_BYTES = 10 * 1024 * 1024
let draftIdSequence = 0

function blankCandidate(): CandidateDraft {
  return {
    draftId: draftIdSequence++,
    firstName: '',
    lastName: '',
    email: '',
    mobile: '',
    currentCity: '',
    currentState: '',
    totalExperienceYears: '',
    currentCtc: '',
    expectedCtc: '',
    noticePeriodDays: '',
    profileSummary: '',
    skills: '',
    resume: null,
  }
}

function formatFileSize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function isCandidateReady(candidate: CandidateDraft) {
  return Boolean(candidate.firstName.trim()
    && candidate.email.trim()
    && candidate.mobile.trim()
    && candidate.resume)
}

function makeBatchFormData(candidates: CandidateDraft[]) {
  const formData = new FormData()
  formData.append('candidates', JSON.stringify(candidates.map(({ draftId, resume, skills, ...candidate }) => ({
    ...candidate,
    skills: skills.split(/[,\n]/).map((skill) => skill.trim()).filter(Boolean),
  }))))
  candidates.forEach((candidate) => {
    if (candidate.resume) formData.append('resumes', candidate.resume)
  })
  return formData
}

export default function RecruiterCandidateIntakePage() {
  const [candidates, setCandidates] = useState<CandidateDraft[]>([blankCandidate()])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const showToast = useToast()
  const readyCount = candidates.filter(isCandidateReady).length
  const navigate = useNavigate()

  const updateCandidate = (index: number, patch: Partial<CandidateDraft>) => {
    setCandidates((current) => current.map((candidate, candidateIndex) => (
      candidateIndex === index ? { ...candidate, ...patch } : candidate
    )))
  }

  const selectResume = (index: number, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    if (file && (!/\.pdf$/i.test(file.name)
      || file.type !== 'application/pdf'
      || file.size < 5
      || file.size > MAX_RESUME_BYTES)) {
      setError('Choose a PDF resume that is no larger than 10 MB.')
      event.target.value = ''
      return
    }
    setError('')
    updateCandidate(index, { resume: file })
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formElement = event.currentTarget
    const incompleteIndex = candidates.findIndex((candidate) => !isCandidateReady(candidate))
    if (incompleteIndex !== -1) {
      setError(`Complete the required details and add a PDF resume for candidate ${incompleteIndex + 1}.`)
      return
    }

    setBusy(true)
    setError('')
    setMessage('')
    let createdCount = 0
    try {
      for (let offset = 0; offset < candidates.length; offset += UPLOAD_BATCH_SIZE) {
        const batch = candidates.slice(offset, offset + UPLOAD_BATCH_SIZE)
        const result = await workspaceApi.createRecruiterCandidateBatch(makeBatchFormData(batch))
        createdCount += result.createdCount
        const completedIds = new Set(batch.map((candidate) => candidate.draftId))
        setCandidates((current) => current.filter((candidate) => !completedIds.has(candidate.draftId)))
        setMessage(`Created ${createdCount} of ${candidates.length} candidate profiles…`)
      }
      setCandidates([blankCandidate()])
      setMessage('')
      showToast(`${createdCount} candidate profile${createdCount === 1 ? '' : 's'} created successfully.`)
      formElement.reset()
    } catch (saveError) {
      const detail = saveError instanceof Error ? saveError.message : 'Unable to create candidate profiles.'
      setError(createdCount > 0
        ? `${createdCount} profile${createdCount === 1 ? '' : 's'} created. The remaining candidates are still in the form. ${detail}`
        : detail)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="dashboard recruiter-intake-page">
      <header className="recruiter-intake-hero">
        <div className="recruiter-intake-hero-copy">
          <div className="recruiter-intake-eyebrow"><UserPlus size={14} /> RECRUITER WORKSPACE</div>
          <h1>Add candidate profiles</h1>
          <p>Build your candidate pool in one go. Add candidate details and attach one resume to each profile.</p>
        </div>
        <div className="recruiter-intake-progress">
          <div className="recruiter-intake-progress-label">
            <span>Batch readiness</span>
            <strong>{readyCount}<small> / {candidates.length}</small></strong>
          </div>
          <div
            className="recruiter-intake-progress-track"
            role="progressbar"
            aria-label="Candidate batch readiness"
            aria-valuemin={0}
            aria-valuemax={candidates.length}
            aria-valuenow={readyCount}
          >
            <span style={{ width: `${(readyCount / candidates.length) * 100}%` }} />
          </div>
          <small>Unlimited profiles · uploaded in groups of {UPLOAD_BATCH_SIZE}</small>
        </div>
      </header>

      {error && <div className="form-error" role="alert">{error}</div>}
      {message && <div className="database-read-only" role="status">{message}</div>}

      <div className="recruiter-intake-notice" role="note">
        <FileText size={17} />
        <p>
          Resumes stay private until you submit a candidate with explicit consent. Recruiter-uploaded resumes are not
          malware-scanned by this platform; customers will see that disclosure.
        </p>
      </div>

      <form className="recruiter-intake-form" onSubmit={(event) => void submit(event)}>
        <div className="recruiter-intake-candidates">
          {candidates.map((candidate, index) => {
            const ready = isCandidateReady(candidate)
            return (
              <section className="recruiter-intake-card" key={candidate.draftId} aria-labelledby={`candidate-heading-${index}`}>
                <header className="recruiter-intake-card-header">
                  <div className="recruiter-intake-card-number">{String(index + 1).padStart(2, '0')}</div>
                  <div className="recruiter-intake-card-title">
                    <h2 id={`candidate-heading-${index}`}>Candidate {index + 1}</h2>
                    <p>{ready ? 'Required details and resume added' : 'Add required contact details and resume'}</p>
                  </div>
                  <span className={`recruiter-intake-ready ${ready ? 'is-ready' : ''}`}>
                    {ready ? <CheckCircle2 size={14} /> : <span className="recruiter-intake-dot" />}
                    {ready ? 'Ready' : 'In progress'}
                  </span>
                  {candidates.length > 1 && (
                    <button
                      type="button"
                      className="recruiter-intake-remove"
                      onClick={() => setCandidates((current) => current.filter((_, candidateIndex) => candidateIndex !== index))}
                      disabled={busy}
                      aria-label={`Remove candidate ${index + 1}`}
                    >
                      <Trash2 size={15} />
                      <span>Remove</span>
                    </button>
                  )}
                </header>

                <div className="recruiter-intake-card-body">
                  <div className="recruiter-intake-section-title">
                    <span><UserPlus size={15} /></span>
                    <div><h3>Contact details</h3><p>How the candidate can be reached</p></div>
                  </div>
                  <div className="recruiter-intake-grid">
                    <label className="form-field">
                      <span>First name <b>*</b></span>
                      <input required maxLength={60} autoComplete="given-name" placeholder="e.g. Aanya" value={candidate.firstName} onChange={(event) => updateCandidate(index, { firstName: event.target.value })} />
                    </label>
                    <label className="form-field">
                      <span>Last name</span>
                      <input maxLength={60} autoComplete="family-name" placeholder="e.g. Mehta" value={candidate.lastName} onChange={(event) => updateCandidate(index, { lastName: event.target.value })} />
                    </label>
                    <label className="form-field">
                      <span>Email <b>*</b></span>
                      <input required type="email" maxLength={150} autoComplete="email" placeholder="candidate@example.com" value={candidate.email} onChange={(event) => updateCandidate(index, { email: event.target.value })} />
                    </label>
                    <label className="form-field">
                      <span>Mobile <b>*</b></span>
                      <input required type="tel" maxLength={15} autoComplete="tel" placeholder="+919876543210" value={candidate.mobile} onChange={(event) => updateCandidate(index, { mobile: event.target.value })} />
                    </label>
                    <label className="form-field">
                      <span>Current city</span>
                      <input maxLength={100} autoComplete="address-level2" placeholder="e.g. Bengaluru" value={candidate.currentCity} onChange={(event) => updateCandidate(index, { currentCity: event.target.value })} />
                    </label>
                    <label className="form-field">
                      <span>Current state</span>
                      <input maxLength={100} autoComplete="address-level1" placeholder="e.g. Karnataka" value={candidate.currentState} onChange={(event) => updateCandidate(index, { currentState: event.target.value })} />
                    </label>
                  </div>

                  <div className="recruiter-intake-section-title recruiter-intake-section-spaced">
                    <span><FileText size={15} /></span>
                    <div><h3>Professional snapshot</h3><p>Optional information to help with recruiter screening</p></div>
                  </div>
                  <div className="recruiter-intake-grid">
                    <label className="form-field">
                      <span>Experience (years)</span>
                      <input type="number" min={0} max={999.9} step={0.1} placeholder="e.g. 5.5" value={candidate.totalExperienceYears} onChange={(event) => updateCandidate(index, { totalExperienceYears: event.target.value })} />
                    </label>
                    <label className="form-field">
                      <span>Notice period (days)</span>
                      <input type="number" min={0} max={65535} step={1} placeholder="e.g. 30" value={candidate.noticePeriodDays} onChange={(event) => updateCandidate(index, { noticePeriodDays: event.target.value })} />
                    </label>
                    <label className="form-field">
                      <span>Current CTC (₹ LPA)</span>
                      <input type="number" min={0} step={0.01} placeholder="Optional" value={candidate.currentCtc} onChange={(event) => updateCandidate(index, { currentCtc: event.target.value })} />
                    </label>
                    <label className="form-field">
                      <span>Expected CTC (₹ LPA)</span>
                      <input type="number" min={0} step={0.01} placeholder="Optional" value={candidate.expectedCtc} onChange={(event) => updateCandidate(index, { expectedCtc: event.target.value })} />
                    </label>
                    <label className="form-field recruiter-intake-wide">
                      <span>Skills <small>Separate with commas</small></span>
                      <input maxLength={12000} placeholder="e.g. React, TypeScript, Node.js" value={candidate.skills} onChange={(event) => updateCandidate(index, { skills: event.target.value })} />
                    </label>
                    <label className="form-field recruiter-intake-wide">
                      <span>Profile summary</span>
                      <textarea rows={3} maxLength={5000} placeholder="Briefly highlight experience, strengths or preferences…" value={candidate.profileSummary} onChange={(event) => updateCandidate(index, { profileSummary: event.target.value })} />
                    </label>
                  </div>

                  <div className="recruiter-intake-section-title recruiter-intake-section-spaced">
                    <span><Upload size={15} /></span>
                    <div><h3>Resume</h3><p>PDF only · Up to 10 MB · Required</p></div>
                  </div>
                  <label className={`recruiter-intake-upload ${candidate.resume ? 'has-file' : ''}`}>
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      required
                      aria-label={`Resume PDF for candidate ${index + 1}`}
                      onChange={(event) => selectResume(index, event)}
                    />
                    {candidate.resume ? (
                      <span className="recruiter-intake-file-detail">
                        <span className="recruiter-intake-file-icon"><FileText size={19} /></span>
                        <span className="recruiter-intake-file-copy">
                          <strong>{candidate.resume.name}</strong>
                          <small>PDF document · {formatFileSize(candidate.resume.size)}</small>
                        </span>
                        <span className="recruiter-intake-change-file">Choose another</span>
                      </span>
                    ) : (
                      <span className="recruiter-intake-upload-empty">
                        <span className="recruiter-intake-upload-icon"><Upload size={18} /></span>
                        <strong>Choose a resume PDF</strong>
                        <small>Click to browse your files · Maximum 10 MB</small>
                      </span>
                    )}
                  </label>
                  {candidate.resume && (
                    <button
                      type="button"
                      className="recruiter-intake-clear-file"
                      onClick={(event) => {
                        const fileInput = event.currentTarget.closest('.recruiter-intake-card')?.querySelector<HTMLInputElement>('input[type="file"]')
                        if (fileInput) fileInput.value = ''
                        updateCandidate(index, { resume: null })
                      }}
                    >
                      <Trash2 size={13} /> Remove resume
                    </button>
                  )}
                </div>
              </section>
            )
          })}
        </div>

        <footer className="recruiter-intake-footer">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setCandidates((current) => [...current, blankCandidate()])}
            disabled={busy}
          >
            <Plus size={16} /> Add another candidate
            <span className="recruiter-intake-footer-count">{candidates.length}</span>
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <Upload size={16} /> {busy ? 'Creating profiles…' : `Create ${candidates.length} profile${candidates.length === 1 ? '' : 's'}`}
          </button>
        </footer>
      </form>
    </div>
  )
}
