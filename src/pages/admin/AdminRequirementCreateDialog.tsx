import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { workspaceApi } from '../../api/workspace'
import type { RequirementCreationOptions } from '../../api/workspace'
import { useToast } from '../../context/ToastContext'

type Props = {
  onClose: () => void
  onSaved: () => void
}

export default function AdminRequirementCreateDialog({ onClose, onSaved }: Props) {
  const [options, setOptions] = useState<RequirementCreationOptions | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [selectedCustomerId, setSelectedCustomerId] = useState('')
  const showToast = useToast()

  useEffect(() => {
    let active = true
    workspaceApi.requirementCreationOptions()
      .then((result) => {
        if (active) setOptions(result)
      })
      .catch((loadError: unknown) => {
        if (active) {
          const message = loadError instanceof Error ? loadError.message : 'Unable to load requirement options.'
          setError(message)
          showToast(message, 'error')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [showToast])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const customer = options?.customers.find((item) => String(item.customer_id) === selectedCustomerId)
    if (!customer) {
      const message = 'Select a customer before adding the requirement.'
      setError(message)
      showToast(message, 'error')
      return
    }
    if (!customer.has_eligible_service_order) {
      const message = `${customer.company_name} has no eligible active service order. Create or activate an order before adding a requirement.`
      setError(message)
      showToast(message, 'error')
      return
    }
    if (!event.currentTarget.reportValidity()) return

    setBusy(true)
    setError('')
    const values = Object.fromEntries(new FormData(event.currentTarget).entries())

    try {
      await workspaceApi.createRequirement(values)
      showToast('Requirement created successfully.', 'success')
      onSaved()
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : 'Unable to create the requirement.'
      setError(message)
      showToast(message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="customer-modal-overlay">
      <div className="customer-modal" role="dialog" aria-modal="true" aria-labelledby="admin-requirement-title">
        <div className="customer-modal-heading">
          <div>
            <h2 id="admin-requirement-title">Add customer requirement</h2>
            <p>Create a customer-specific requirement with custom criteria. It opens immediately and can be assigned to a recruiter.</p>
          </div>
          <button type="button" className="customer-modal-close" onClick={onClose} aria-label="Close">×</button>
        </div>
        {loading && <p className="database-read-only">Loading customers…</p>}
        {!loading && options && (
          <form noValidate onSubmit={(event) => void submit(event)}>
            <label>
              Customer *
              <select
                name="customerId"
                value={selectedCustomerId}
                onChange={(event) => {
                  setSelectedCustomerId(event.target.value)
                  setError('')
                }}
              >
                <option value="">Select a customer…</option>
                {options.customers.map((customer) => (
                  <option
                    key={customer.customer_id}
                    value={customer.customer_id}
                  >
                    {customer.company_name}{customer.has_eligible_service_order ? '' : ' — no eligible active service order'}
                  </option>
                ))}
              </select>
            </label>
            <label>Custom job title *<input name="jobTitle" maxLength={150} required /></label>
            <label>
              Required skills (separate with commas or new lines)
              <textarea name="skills" rows={2} />
            </label>
            <label>Job description and responsibilities *<textarea name="jobDescription" maxLength={60000} rows={4} required /></label>
            <div className="public-intake-grid">
              <label>Headcount *<input name="headcount" type="number" min={1} max={65535} step={1} required /></label>
              <label>
                Work mode *
                <select name="workMode" required defaultValue="">
                  <option value="">Select…</option>
                  <option value="ONSITE">On-site</option>
                  <option value="REMOTE">Remote</option>
                  <option value="HYBRID">Hybrid</option>
                </select>
              </label>
            </div>
            <label>Work location<input name="workLocation" maxLength={150} /></label>
            <div className="public-intake-grid">
              <label>Minimum experience (years)<input name="experienceMinYears" type="number" min={0} max={999.9} step={0.1} /></label>
              <label>Maximum experience (years)<input name="experienceMaxYears" type="number" min={0} max={999.9} step={0.1} /></label>
            </div>
            <div className="public-intake-grid">
              <label>Minimum salary<input name="salaryMin" type="number" min={0} max={9999999999.99} step={0.01} /></label>
              <label>Maximum salary<input name="salaryMax" type="number" min={0} max={9999999999.99} step={0.01} /></label>
            </div>
            <div className="public-intake-grid">
              <label>
                Employment schedule *
                <select name="employmentSchedule" required defaultValue="">
                  <option value="">Select…</option>
                  <option value="FULL_TIME">Full-time</option>
                  <option value="PART_TIME">Part-time</option>
                </select>
              </label>
              <label>Hours per week<input name="hoursPerWeek" type="number" min={0.01} max={168} step={0.01} /></label>
            </div>
            <label>Target joining date<input name="targetJoinDate" type="date" /></label>
            {options.customers.length === 0 ? (
              <p className="customer-form-error">No active customers are available.</p>
            ) : (
              <p className="text-xs text-slate-500">If the selected customer has no eligible active service order, you will be notified before creation.</p>
            )}
            {error && <div className="customer-form-error" role="alert">{error}</div>}
            <div className="customer-modal-actions">
              <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={busy}
              >
                {busy ? 'Saving…' : 'Add requirement'}
              </button>
            </div>
          </form>
        )}
        {!loading && !options && (
          <>
            {error && <div className="customer-form-error" role="alert">{error}</div>}
            <div className="customer-modal-actions">
              <button type="button" className="btn btn-outline" onClick={onClose}>Close</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
