import { useEffect, useState } from 'react'
import { ArrowLeft, BriefcaseBusiness, Users } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  fetchRecruiterRequirementDetails,
} from '../api/recruitment'
import type { RecruiterRequirement } from '../types/recruitment'
import { formatDate } from '../utils/dateTime'

function display(value: number | string | null | undefined, fallback = 'Not specified') {
  return value === null || value === undefined || value === '' ? fallback : value
}

export default function RecruiterRequirementDetailsPage() {
  const { requirementId: routeRequirementId } = useParams()
  const navigate = useNavigate()
  const [requirement, setRequirement] = useState<RecruiterRequirement | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const requirementId = Number(routeRequirementId)
    if (!Number.isSafeInteger(requirementId) || requirementId < 1) {
      setError('Invalid requirement ID.')
      setLoading(false)
      return () => { active = false }
    }

    fetchRecruiterRequirementDetails(requirementId)
      .then((result) => {
        if (active) setRequirement(result.requirement)
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load requirement details.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [routeRequirementId])

  return (
    <div className="space-y-6">
      <button
        type="button"
        className="btn btn-outline"
        onClick={() => navigate('/app/assigned-requirements')}
      >
        <ArrowLeft size={16} /> Back to assigned requirements
      </button>

      {error && <div className="form-error" role="alert">{error}</div>}
      {loading ? (
        <div className="panel database-message" role="status">Loading full requirement details…</div>
      ) : requirement ? (
        <>
          <header className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                  {requirement.requirement_code} · {requirement.status.replace(/_/g, ' ')}
                </p>
                <h1 className="mt-2 text-3xl font-bold text-slate-900">{requirement.job_title}</h1>
                <p className="mt-2 text-base text-slate-600">{requirement.company_name}</p>
                <p className="mt-1 text-sm text-slate-500">
                  Target profile: {requirement.job_profile_title || 'General'} · Assignment: {requirement.assignment_role}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary shrink-0"
                onClick={() => navigate(`/app/assigned-requirements?requirementId=${requirement.requirement_id}`)}
              >
                <BriefcaseBusiness size={16} /> Open recruitment workspace
              </button>
            </div>
          </header>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm" aria-labelledby="requirement-summary-title">
            <h2 id="requirement-summary-title" className="text-lg font-semibold text-slate-900">Requirement details</h2>
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Open positions</p>
                <p className="mt-1 font-medium text-slate-800">{requirement.open_positions}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Work location and mode</p>
                <p className="mt-1 font-medium text-slate-800">
                  {display(requirement.work_location)} · {requirement.work_mode}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Experience</p>
                <p className="mt-1 font-medium text-slate-800">
                  {display(requirement.experience_min_years, '0')}–{display(requirement.experience_max_years, 'Any')} years
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Employment schedule</p>
                <p className="mt-1 font-medium text-slate-800">
                  {requirement.employment_schedule.replace(/_/g, ' ')}
                  {requirement.hours_per_week ? ` · ${requirement.hours_per_week} hrs/week` : ''}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Salary range</p>
                <p className="mt-1 font-medium text-slate-800">
                  {display(requirement.salary_min)} – {display(requirement.salary_max)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Target join date</p>
                <p className="mt-1 font-medium text-slate-800">
                  {requirement.target_join_date ? formatDate(requirement.target_join_date) : 'Not specified'}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Submissions</p>
                <p className="mt-1 flex items-center gap-2 font-medium text-slate-800">
                  <Users size={15} /> {requirement.total_submissions}
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm" aria-labelledby="job-description-title">
            <h2 id="job-description-title" className="text-lg font-semibold text-slate-900">Full job description</h2>
            <div className="mt-4 whitespace-pre-wrap break-words text-sm leading-7 text-slate-700">
              {requirement.job_description?.trim() || 'No job description was provided.'}
            </div>
          </section>
        </>
      ) : null}
    </div>
  )
}
