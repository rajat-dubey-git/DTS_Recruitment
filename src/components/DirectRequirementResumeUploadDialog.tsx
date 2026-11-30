import { useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Upload } from 'lucide-react'
import { submitCandidateToRequirement } from '../api/recruitment'
import { workspaceApi } from '../api/workspace'

type Props = {
  requirementId: number
  jobTitle: string
  onClose: () => void
  onSaved: (message: string) => void
}

type CandidateDetails = {
  firstName: string
  lastName: string
  email: string
  mobile: string
}

const MAX_RESUME_BYTES = 10 * 1024 * 1024

export default function DirectRequirementResumeUploadDialog({
  requirementId,
  jobTitle,
  onClose,
  onSaved,
}: Props) {
  const [candidate, setCandidate] = useState<CandidateDetails>({
    firstName: '',
    lastName: '',
    email: '',
    mobile: '',
  })
  const [resume, setResume] = useState<File | null>(null)
  const [consentConfirmed, setConsentConfirmed] = useState(false)
  const [createdCandidateId, setCreatedCandidateId] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const selectResume = (event: ChangeEvent<HTMLInputElement>) => {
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
    setResume(file)
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!resume && !createdCandidateId) {
      setError('Choose the candidate resume PDF.')
      return
    }
    if (!consentConfirmed) {
      setError('Confirm the candidate has explicitly consented to this submission and customer sharing.')
      return
    }

    setBusy(true)
    setError('')
    let candidateId = createdCandidateId
    try {
      if (!candidateId) {
        if (!resume) throw new Error('Choose the candidate resume PDF.')
        const formData = new FormData()
        formData.append('candidates', JSON.stringify([candidate]))
        formData.append('resumes', resume)
        const created = await workspaceApi.createRecruiterCandidateBatch(formData)
        candidateId = created.candidates[0]?.candidateId ?? null
        if (!candidateId) throw new Error('The candidate profile was created, but its ID was not returned.')
        setCreatedCandidateId(candidateId)
      }

      const submission = await submitCandidateToRequirement({
        candidateId,
        requirementId,
        consentConfirmed: true,
      })
      onSaved(submission.message)
    } catch (submitError) {
      const detail = submitError instanceof Error ? submitError.message : 'Unable to submit the resume.'
      setError(candidateId
        ? `The candidate profile is saved. The requirement submission did not finish; retry here or submit this profile from Find Candidates. ${detail}`
        : detail)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="customer-modal-overlay">
      <div className="customer-modal" role="dialog" aria-modal="true" aria-labelledby="direct-resume-title">
        <div className="customer-modal-heading">
          <div>
            <h2 id="direct-resume-title">Upload a resume for this requirement</h2>
            <p>{jobTitle} · the customer will receive a secure 24-hour review link.</p>
          </div>
          <button type="button" className="customer-modal-close" onClick={onClose} disabled={busy} aria-label="Close">×</button>
        </div>
        <form onSubmit={(event) => void submit(event)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              First name *
              <input
                autoComplete="given-name"
                required
                maxLength={60}
                disabled={Boolean(createdCandidateId) || busy}
                value={candidate.firstName}
                onChange={(event) => setCandidate({ ...candidate, firstName: event.target.value })}
              />
            </label>
            <label>
              Last name
              <input
                autoComplete="family-name"
                maxLength={60}
                disabled={Boolean(createdCandidateId) || busy}
                value={candidate.lastName}
                onChange={(event) => setCandidate({ ...candidate, lastName: event.target.value })}
              />
            </label>
            <label>
              Candidate email *
              <input
                type="email"
                autoComplete="email"
                required
                maxLength={150}
                disabled={Boolean(createdCandidateId) || busy}
                value={candidate.email}
                onChange={(event) => setCandidate({ ...candidate, email: event.target.value })}
              />
            </label>
            <label>
              Mobile *
              <input
                type="tel"
                autoComplete="tel"
                required
                maxLength={15}
                disabled={Boolean(createdCandidateId) || busy}
                value={candidate.mobile}
                onChange={(event) => setCandidate({ ...candidate, mobile: event.target.value })}
              />
            </label>
          </div>
          <label className="mt-4 block">
            Resume PDF *
            <input
              type="file"
              accept="application/pdf,.pdf"
              required={!createdCandidateId}
              disabled={Boolean(createdCandidateId) || busy}
              onChange={selectResume}
            />
          </label>
          {resume && <p className="mt-1 text-xs text-slate-500">{resume.name} · {(resume.size / (1024 * 1024)).toFixed(1)} MB</p>}
          <label className="mt-4 flex items-start gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              required
              checked={consentConfirmed}
              onChange={(event) => setConsentConfirmed(event.target.checked)}
            />
            <span>I confirm the candidate has explicitly consented to be represented for this requirement and to sharing the resume with this customer.</span>
          </label>
          <p className="mt-2 text-xs text-amber-700">Recruiter-uploaded resumes are not malware-scanned by the platform.</p>
          {error && <div className="customer-form-error mt-3" role="alert">{error}</div>}
          <div className="customer-modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <Upload size={15} /> {busy ? 'Uploading…' : createdCandidateId ? 'Retry submission' : 'Upload and share'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
