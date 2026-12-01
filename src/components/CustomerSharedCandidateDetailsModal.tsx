import { useEffect, useState } from 'react'
import { Download, FileText, X } from 'lucide-react'
import { fetchCustomerSharedCandidateDetails } from '../api/recruitment'
import type { CustomerSharedCandidateDetails } from '../types/recruitment'
import { formatDateTime } from '../utils/dateTime'

type Props = {
  shareId: number | null
  candidateName: string
  expiresAt: string | null
  showUnscannedWarning: boolean
  onClose: () => void
}

function valueOrLabel(value: number | string | null | undefined) {
  return value === null || value === undefined || value === '' ? 'Not listed' : String(value)
}

export default function CustomerSharedCandidateDetailsModal({
  shareId,
  candidateName,
  expiresAt,
  showUnscannedWarning,
  onClose,
}: Props) {
  const [details, setDetails] = useState<CustomerSharedCandidateDetails | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (shareId === null) return
    let active = true
    setDetails(null)
    setError('')
    setLoading(true)
    fetchCustomerSharedCandidateDetails(shareId)
      .then((result) => {
        if (active) setDetails(result)
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load candidate details.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [shareId])

  if (shareId === null) return null
  const candidate = details?.candidate
  const resumeUrl = `/api/documents/resumes/${shareId}`

  return (
    <div
      className="customer-candidate-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-candidate-details-title"
    >
      <section className="customer-candidate-modal">
        <header className="customer-candidate-modal-header">
          <div>
            <div className="eyebrow">SHARED CANDIDATE PROFILE</div>
            <h2 id="customer-candidate-details-title">{candidateName}</h2>
            {expiresAt && <p>Profile access expires {formatDateTime(expiresAt)}</p>}
          </div>
          <button type="button" className="agreement-icon-button" onClick={onClose} aria-label="Close candidate details">
            <X size={18} />
          </button>
        </header>

        <div className="customer-candidate-modal-content">
          {loading && <div className="customer-empty" role="status">Loading candidate profile…</div>}
          {error && <div className="form-error" role="alert">{error}</div>}
          {candidate && details && (
            <div className="customer-candidate-profile-grid">
              <div className="customer-candidate-profile-sections">
                <section>
                  <h3>Contact and career summary</h3>
                  <dl className="customer-candidate-profile-facts">
                    <div><dt>Email</dt><dd>{candidate.email || 'Not listed'}</dd></div>
                    <div><dt>Mobile</dt><dd>{candidate.mobile || 'Not listed'}</dd></div>
                    <div><dt>Location</dt><dd>{[candidate.current_city, candidate.current_state].filter(Boolean).join(', ') || 'Not listed'}</dd></div>
                    <div><dt>Experience</dt><dd>{valueOrLabel(candidate.total_experience_years)} years</dd></div>
                    <div><dt>Current CTC</dt><dd>{valueOrLabel(candidate.current_ctc)}</dd></div>
                    <div><dt>Expected CTC</dt><dd>{valueOrLabel(candidate.expected_ctc)}</dd></div>
                    <div><dt>Notice period</dt><dd>{valueOrLabel(candidate.notice_period_days)} days</dd></div>
                  </dl>
                  {candidate.profile_summary && <p className="customer-candidate-profile-summary">{candidate.profile_summary}</p>}
                </section>

                <section>
                  <h3>Skills</h3>
                  {details.skills.length ? (
                    <div className="customer-candidate-skill-list">
                      {details.skills.map((skill) => (
                        <span key={skill.skill_id}>
                          {skill.skill_name}
                          {skill.experience_years !== null ? ` · ${skill.experience_years}y` : ''}
                          {skill.proficiency ? ` · ${skill.proficiency.toLowerCase()}` : ''}
                        </span>
                      ))}
                    </div>
                  ) : <p className="customer-candidate-empty-detail">No skills listed.</p>}
                </section>

                <section>
                  <h3>Education</h3>
                  {details.education.length ? (
                    <ul className="customer-candidate-history">
                      {details.education.map((education) => (
                        <li key={education.education_id}>
                          <strong>{education.qualification}{education.specialization ? ` · ${education.specialization}` : ''}</strong>
                          <span>{education.institution || 'Institution not listed'} · {education.passing_year || 'Year not listed'}{education.grade_or_percentage ? ` · ${education.grade_or_percentage}` : ''}</span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="customer-candidate-empty-detail">No education records.</p>}
                </section>

                <section>
                  <h3>Work experience</h3>
                  {details.experience.length ? (
                    <ul className="customer-candidate-history">
                      {details.experience.map((experience) => (
                        <li key={experience.experience_id}>
                          <strong>{experience.designation}</strong>
                          <span>{experience.employer_name} · {experience.start_date?.slice(0, 10) || 'Start not listed'} – {experience.is_current ? 'Present' : experience.end_date?.slice(0, 10) || 'End not listed'}</span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="customer-candidate-empty-detail">No work experience records.</p>}
                </section>
              </div>

              <section className="customer-candidate-resume">
                <div className="customer-candidate-resume-heading">
                  <h3><FileText size={16} /> Resume</h3>
                  <a href={resumeUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline">
                    <Download size={14} /> Open
                  </a>
                </div>
                {showUnscannedWarning && (
                  <p className="customer-candidate-resume-warning">
                    This resume has not completed verification and security scanning. It is shared with candidate consent; review it cautiously.
                  </p>
                )}
                <iframe title={`${candidateName} resume`} src={resumeUrl} />
              </section>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
