import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { workspaceApi } from '../../api/workspace'
import type {
  AdminModule,
  CreatableModule,
  InvitationResult,
  ReferenceCodeEntity,
  WorkspaceRecord,
} from '../../api/workspace'

type Props = {
  module: CreatableModule
  onClose: () => void
  onSaved: () => void
}

type Option = { value: string; label: string }
type CustomerContactType = 'HIRING' | 'BILLING' | 'SIGNATORY' | 'TECHNICAL' | 'OTHER'

type Field = {
  name: string
  label: string
  type?: 'text' | 'number' | 'date' | 'email' | 'tel' | 'textarea' | 'select' | 'checkbox'
  required?: boolean
  maxLength?: number
  pattern?: string
  min?: number
  max?: number
  step?: number
  defaultValue?: string
  options?: Option[]
  multiple?: boolean
  section?: string
}

type CustomerContactDetails = {
  fullName: string
  email: string
  mobile: string
  designation: string
  contactType: CustomerContactType
}

type CreatedCustomer = {
  id: number
  contact: CustomerContactDetails
  invitation: InvitationResult | null
}

const referenceCodeFields: Partial<Record<CreatableModule, string>> = {
  customers: 'customerCode',
  'service-types': 'serviceCode',
  'job-profiles': 'profileCode',
  agreements: 'agreementNumber',
  'service-orders': 'orderNumber',
}

const referenceCodeEntities: Partial<Record<CreatableModule, ReferenceCodeEntity>> = {
  customers: 'customers',
  'service-types': 'service-types',
  'job-profiles': 'job-profiles',
  agreements: 'agreements',
  'service-orders': 'service-orders',
}

const moduleLabels: Record<CreatableModule, string> = {
  customers: 'Customer',
  skills: 'Skill',
  'service-types': 'Service type',
  'job-profiles': 'Job profile',
  agreements: 'Agreement',
  'rate-cards': 'Rate card',
  'service-orders': 'Service order',
}

const staticOptions: Record<string, Option[]> = {
  customerStatus: [
    { value: 'PROSPECT', label: 'Prospect' },
    { value: 'ACTIVE', label: 'Active' },
    { value: 'INACTIVE', label: 'Inactive' },
  ],
  profileStatus: [
    { value: 'DRAFT', label: 'Draft' },
    { value: 'ACTIVE', label: 'Active' },
    { value: 'ARCHIVED', label: 'Archived' },
  ],
  agreementStatus: [
    { value: 'DRAFT', label: 'Draft' },
    { value: 'PENDING_SIGNATURE', label: 'Pending signature' },
    { value: 'ACTIVE', label: 'Active' },
    { value: 'EXPIRED', label: 'Expired' },
    { value: 'TERMINATED', label: 'Terminated' },
  ],
  feeType: [
    { value: 'PERCENTAGE', label: 'Percentage' },
    { value: 'FIXED_AMOUNT', label: 'Fixed amount' },
    { value: 'SALARY_MONTHS', label: 'Salary months' },
  ],
  feeBasis: [
    { value: 'MONTHLY_SALARY', label: 'Monthly salary' },
    { value: 'ANNUAL_CTC', label: 'Annual CTC' },
    { value: 'HOURLY', label: 'Hourly' },
    { value: 'PER_PLACEMENT', label: 'Per placement' },
  ],
  billingFrequency: [
    { value: 'ONE_TIME', label: 'One time' },
    { value: 'MONTHLY', label: 'Monthly' },
    { value: 'QUARTERLY', label: 'Quarterly' },
  ],
  serviceOrderStatus: [
    { value: 'DRAFT', label: 'Draft' },
    { value: 'PENDING_APPROVAL', label: 'Pending approval' },
  ],
}

function relatedOptions(rows: WorkspaceRecord[], idKey: string, label: (row: WorkspaceRecord) => string): Option[] {
  return rows.map((row) => ({ value: String(row[idKey]), label: label(row) }))
}

function getFields(module: CreatableModule, options: Record<string, Option[]>): Field[] {
  switch (module) {
    case 'customers':
      return [
        { name: 'customerCode', label: 'Customer code', required: true, maxLength: 30, section: 'Customer details' },
        { name: 'companyName', label: 'Company name', required: true, maxLength: 200, section: 'Customer details' },
        { name: 'industry', label: 'Industry', maxLength: 100, section: 'Customer details' },
        { name: 'gstin', label: 'GSTIN', maxLength: 15, section: 'Customer details' },
        { name: 'pan', label: 'PAN', maxLength: 10, section: 'Customer details' },
        { name: 'paymentTermsDays', label: 'Payment terms (days)', type: 'number', min: 0, max: 365, step: 1, defaultValue: '30', section: 'Customer details' },
        { name: 'status', label: 'Status', type: 'select', required: true, defaultValue: 'PROSPECT', options: staticOptions.customerStatus, section: 'Customer details' },
        { name: 'contactFullName', label: 'Contact name', required: true, maxLength: 100, section: 'Primary contact' },
        { name: 'contactEmail', label: 'Contact email', type: 'email', required: true, maxLength: 150, section: 'Primary contact' },
        { name: 'contactMobile', label: 'Contact phone', type: 'tel', maxLength: 16, pattern: '\\+?[0-9]{7,15}', section: 'Primary contact' },
        { name: 'contactDesignation', label: 'Designation', maxLength: 100, section: 'Primary contact' },
        {
          name: 'contactType',
          label: 'Contact type',
          type: 'select',
          required: true,
          defaultValue: 'HIRING',
          options: [
            { value: 'HIRING', label: 'Hiring' },
            { value: 'BILLING', label: 'Billing' },
            { value: 'SIGNATORY', label: 'Signatory' },
            { value: 'TECHNICAL', label: 'Technical' },
            { value: 'OTHER', label: 'Other' },
          ],
          section: 'Primary contact',
        },
        {
          name: 'addressType',
          label: 'Address type',
          type: 'select',
          required: true,
          defaultValue: 'REGISTERED',
          options: [
            { value: 'REGISTERED', label: 'Registered' },
            { value: 'BILLING', label: 'Billing' },
            { value: 'SITE', label: 'Site' },
            { value: 'OTHER', label: 'Other' },
          ],
          section: 'Address',
        },
        { name: 'addressLine', label: 'Address line', required: true, maxLength: 255, section: 'Address' },
        { name: 'city', label: 'City', required: true, maxLength: 100, section: 'Address' },
        { name: 'state', label: 'State', maxLength: 100, section: 'Address' },
        { name: 'postalCode', label: 'Postal code', maxLength: 10, section: 'Address' },
      ]
    case 'skills':
      return [
        { name: 'skillName', label: 'Skill name', required: true, maxLength: 100 },
        { name: 'skillCategory', label: 'Category', maxLength: 60 },
      ]
    case 'service-types':
      return [
        { name: 'serviceCode', label: 'Service code', required: true, maxLength: 30 },
        { name: 'serviceName', label: 'Service name', required: true, maxLength: 100 },
        {
          name: 'employmentModel',
          label: 'Employment model',
          type: 'select',
          required: true,
          options: [
            { value: 'DTS_PAYROLL', label: 'DTS payroll' },
            { value: 'CUSTOMER_PAYROLL', label: 'Customer payroll' },
          ],
        },
      ]
    case 'job-profiles':
      return [
        { name: 'profileCode', label: 'Profile code', required: true, maxLength: 30 },
        { name: 'profileName', label: 'Profile name', required: true, maxLength: 150 },
        { name: 'category', label: 'Category', maxLength: 100 },
        { name: 'purpose', label: 'Purpose', type: 'textarea', required: true, maxLength: 60000 },
        { name: 'keyResponsibilities', label: 'Key responsibilities', type: 'textarea', required: true, maxLength: 60000 },
        { name: 'qualifications', label: 'Qualifications', type: 'textarea', maxLength: 60000 },
        { name: 'reportingTo', label: 'Reporting to', maxLength: 150 },
        { name: 'experienceMin', label: 'Minimum experience (years)', type: 'number', min: 0, max: 999.9, step: 0.1 },
        { name: 'experienceMax', label: 'Maximum experience (years)', type: 'number', min: 0, max: 999.9, step: 0.1 },
        { name: 'skillIds', label: 'Associated skills', type: 'select', multiple: true, options: options.skills },
        { name: 'status', label: 'Status', type: 'select', required: true, defaultValue: 'DRAFT', options: staticOptions.profileStatus },
      ]
    case 'agreements':
      return [
        { name: 'agreementNumber', label: 'Agreement number', required: true, maxLength: 50 },
        { name: 'customerId', label: 'Customer', type: 'select', required: true, options: options.customers },
        { name: 'title', label: 'Title', required: true, maxLength: 200 },
        { name: 'status', label: 'Status', type: 'select', required: true, defaultValue: 'DRAFT', options: staticOptions.agreementStatus },
        { name: 'effectiveDate', label: 'Effective date', type: 'date' },
        { name: 'expiryDate', label: 'Expiry date', type: 'date' },
        { name: 'signedDate', label: 'Signed date', type: 'date' },
        { name: 'autoRenew', label: 'Auto-renew', type: 'checkbox' },
      ]
    case 'rate-cards':
      return [
        { name: 'agreementId', label: 'Agreement', type: 'select', required: true, options: options.agreements },
        { name: 'serviceTypeId', label: 'Service type', type: 'select', required: true, options: options.serviceTypes },
        { name: 'jobProfileId', label: 'Job profile', type: 'select', required: true, options: options.jobProfiles },
        { name: 'feeType', label: 'Fee type', type: 'select', required: true, options: staticOptions.feeType },
        { name: 'feeBasis', label: 'Fee basis', type: 'select', required: true, options: staticOptions.feeBasis },
        { name: 'feeValue', label: 'Fee value', type: 'number', required: true, min: 0, step: 0.01 },
        { name: 'billingFrequency', label: 'Billing frequency', type: 'select', required: true, options: staticOptions.billingFrequency },
        { name: 'replacementDays', label: 'Replacement period (days)', type: 'number', min: 0, max: 65535, step: 1 },
        { name: 'effectiveFrom', label: 'Effective from', type: 'date', required: true },
        { name: 'effectiveTo', label: 'Effective to', type: 'date' },
      ]
    case 'service-orders':
      return [
        { name: 'orderNumber', label: 'Order number', required: true, maxLength: 50 },
        { name: 'agreementId', label: 'Agreement', type: 'select', required: true, options: options.agreements },
        { name: 'serviceTypeId', label: 'Service type', type: 'select', required: true, options: options.serviceTypes },
        { name: 'customerReference', label: 'Customer reference', maxLength: 100 },
        { name: 'title', label: 'Title', required: true, maxLength: 200 },
        { name: 'scopeDescription', label: 'Scope description', type: 'textarea', maxLength: 60000 },
        { name: 'startDate', label: 'Start date', type: 'date' },
        { name: 'endDate', label: 'End date', type: 'date' },
        { name: 'status', label: 'Status', type: 'select', required: true, defaultValue: 'DRAFT', options: staticOptions.serviceOrderStatus },
      ]
  }
}

export default function WorkspaceCreateDialog({ module, onClose, onSaved }: Props) {
  const [options, setOptions] = useState<Record<string, Option[]>>({})
  const [loadingOptions, setLoadingOptions] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [createdCustomer, setCreatedCustomer] = useState<CreatedCustomer | null>(null)
  const [codeSuggestion, setCodeSuggestion] = useState('')
  const [codeLoading, setCodeLoading] = useState(false)
  const [codeSuggestionError, setCodeSuggestionError] = useState('')

  useEffect(() => {
    let active = true
    const requests: Array<[string, AdminModule]> = []
    if (module === 'job-profiles') requests.push(['skills', 'skills'])
    if (module === 'agreements') requests.push(['customers', 'customers'])
    if (module === 'rate-cards') requests.push(
      ['agreements', 'agreements'],
      ['serviceTypes', 'service-types'],
      ['jobProfiles', 'job-profiles'],
    )
    if (module === 'service-orders') requests.push(
      ['agreements', 'agreements'],
      ['serviceTypes', 'service-types'],
    )

    setLoadingOptions(requests.length > 0)
    Promise.all(requests.map(async ([key, listModule]) => {
      const page = await workspaceApi.list(listModule, { limit: 100, offset: 0, search: '' })
      const idKeys: Partial<Record<AdminModule, string>> = {
        skills: 'skill_id',
        customers: 'customer_id',
        agreements: 'agreement_id',
        'service-types': 'service_type_id',
        'job-profiles': 'job_profile_id',
      }
      const idKey = idKeys[listModule]
      if (!idKey) throw new Error(`No ID field is configured for ${listModule}.`)
      const values = relatedOptions(page.rows, idKey, (row) => {
        if (listModule === 'customers') return `${row.customer_code} — ${row.company_name}`
        if (listModule === 'agreements') return `${row.agreement_number} — ${row.company_name}`
        if (listModule === 'service-types') return `${row.service_code} — ${row.service_name}`
        if (listModule === 'job-profiles') return `${row.profile_code} — ${row.profile_name}`
        return String(row.skill_name)
      })
      return [key, values] as const
    }))
      .then((entries) => {
        if (active) setOptions(Object.fromEntries(entries))
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load form options.')
      })
      .finally(() => {
        if (active) setLoadingOptions(false)
      })
    return () => { active = false }
  }, [module])

  useEffect(() => {
    let active = true
    const entity = referenceCodeEntities[module]
    const field = referenceCodeFields[module]
    setCodeSuggestion('')
    setCodeSuggestionError('')

    if (!entity || !field) {
      setCodeLoading(false)
      return
    }

    setCodeLoading(true)
    workspaceApi.nextReferenceCode(entity)
      .then(({ code }) => {
        if (active) setCodeSuggestion(code)
      })
      .catch((codeError: unknown) => {
        if (active) {
          setCodeSuggestionError(
            codeError instanceof Error ? codeError.message : 'Unable to generate a reference code.',
          )
        }
      })
      .finally(() => {
        if (active) setCodeLoading(false)
      })

    return () => { active = false }
  }, [module])

  const fields = getFields(module, options)
  const fieldGroups = fields.reduce<Array<{ title?: string; fields: Field[] }>>((groups, field) => {
    const currentGroup = groups[groups.length - 1]
    if (currentGroup && currentGroup.title === field.section) {
      currentGroup.fields.push(field)
    } else {
      groups.push({ title: field.section, fields: [field] })
    }
    return groups
  }, [])

  const sendCustomerInvitation = async (customer: CreatedCustomer) => {
    setBusy(true)
    setError('')
    try {
      const invitation = await workspaceApi.inviteUser({
        fullName: customer.contact.fullName,
        email: customer.contact.email,
        mobile: customer.contact.mobile,
        role: 'CUSTOMER',
        customerId: customer.id,
        designation: customer.contact.designation,
        contactType: customer.contact.contactType,
        isPrimary: true,
      })
      setCreatedCustomer({ ...customer, invitation })
    } catch (inviteError) {
      setError(
        `Customer and address were saved, but the contact invitation failed: ${
          inviteError instanceof Error ? inviteError.message : 'Unable to create the account invitation.'
        }`,
      )
    } finally {
      setBusy(false)
    }
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    const formData = new FormData(event.currentTarget)
    const values: Record<string, unknown> = {}
    for (const field of fields) {
      if (field.type === 'checkbox') {
        values[field.name] = formData.get(field.name) === 'on'
      } else if (field.multiple) {
        values[field.name] = formData.getAll(field.name)
      } else {
        values[field.name] = String(formData.get(field.name) ?? '')
      }
    }

    try {
      const selectedContactType = (['HIRING', 'BILLING', 'SIGNATORY', 'TECHNICAL', 'OTHER'] as const)
        .find((type) => type === values.contactType)
      if (module === 'customers' && !selectedContactType) {
        throw new Error('Select a valid customer contact type.')
      }

      const created = await workspaceApi.createRecord(module, values)
      if (module === 'customers') {
        const customerId = Number(created.customerId)
        const contact: CustomerContactDetails = {
          fullName: String(values.contactFullName ?? ''),
          email: String(values.contactEmail ?? ''),
          mobile: String(values.contactMobile ?? ''),
          designation: String(values.contactDesignation ?? ''),
          contactType: selectedContactType ?? 'HIRING',
        }
        const hasValidId = Number.isSafeInteger(customerId) && customerId > 0
        const customer: CreatedCustomer = {
          id: hasValidId ? customerId : 0,
          contact,
          invitation: null,
        }
        setCreatedCustomer(customer)
        if (!hasValidId) {
          setError('Customer and address were saved, but the customer ID was not returned. Contact support before retrying.')
          return
        }
        await sendCustomerInvitation(customer)
      } else {
        onSaved()
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to create this record.')
    } finally {
      setBusy(false)
    }
  }

  const closeDialog = () => {
    if (createdCustomer) onSaved()
    else onClose()
  }

  return (
    <div className="customer-modal-overlay">
      <div className="customer-modal" role="dialog" aria-modal="true" aria-labelledby="create-record-title">
        <div className="customer-modal-heading">
          <div>
            <h2 id="create-record-title">{createdCustomer ? 'Customer created' : `Create ${moduleLabels[module]}`}</h2>
            <p>{createdCustomer ? 'Customer details and address are saved.' : 'Save a validated record to the recruitment database.'}</p>
          </div>
          <button type="button" className="customer-modal-close" onClick={closeDialog} aria-label="Close">×</button>
        </div>
        {createdCustomer ? (
          <>
            {createdCustomer.invitation ? (
              <div className="database-read-only" role="status">
                {createdCustomer.invitation.invitationUrl ? (
                  <>
                    <p>Share this invitation link with {createdCustomer.contact.email}:</p>
                    <a href={createdCustomer.invitation.invitationUrl}>{createdCustomer.invitation.invitationUrl}</a>
                  </>
                ) : (
                  <p>A customer portal invitation was sent to {createdCustomer.contact.email}.</p>
                )}
              </div>
            ) : (
              <>
                {busy && !error && <p className="database-read-only">Sending the primary contact invitation…</p>}
                {error && <div className="customer-form-error" role="alert">{error}</div>}
                <div className="customer-modal-actions">
                  <button type="button" className="btn btn-outline" onClick={() => void sendCustomerInvitation(createdCustomer)} disabled={busy || createdCustomer.id < 1}>
                    {busy ? 'Sending…' : 'Retry invitation'}
                  </button>
                  <button type="button" className="btn btn-primary" onClick={onSaved} disabled={busy}>Finish</button>
                </div>
              </>
            )}
            {createdCustomer.invitation && (
              <div className="customer-modal-actions">
                <button type="button" className="btn btn-primary" onClick={onSaved}>Finish</button>
              </div>
            )}
          </>
        ) : (
          <>
            {loadingOptions && <p className="database-read-only">Loading related records…</p>}
            <form onSubmit={(event) => void submit(event)}>
              {fieldGroups.map((group) => (
                <div key={group.title ?? group.fields[0].name}>
                  {group.title && <h3 style={{ fontSize: '12px', margin: '15px 0 10px' }}>{group.title}</h3>}
                  {group.fields.map((field) => {
                    const isReferenceCode = referenceCodeFields[module] === field.name
                    return (
                      <label key={field.name} className={field.type === 'checkbox' ? 'database-checkbox-field' : undefined}>
                        {field.type === 'checkbox' ? (
                          <>
                            <input type="checkbox" name={field.name} />
                            {field.label}
                          </>
                        ) : (
                          <>
                            {field.label}{field.required ? ' *' : ''}
                            {field.type === 'textarea' ? (
                              <textarea name={field.name} required={field.required} maxLength={field.maxLength} rows={4} />
                            ) : field.type === 'select' ? (
                              <select
                                name={field.name}
                                required={field.required}
                                multiple={field.multiple}
                                defaultValue={field.multiple ? [] : field.defaultValue ?? ''}
                                size={field.multiple ? 4 : undefined}
                              >
                                {!field.multiple && <option value="">Select…</option>}
                                {(field.options ?? []).map((option) => (
                                  <option key={option.value} value={option.value}>{option.label}</option>
                                ))}
                              </select>
                            ) : (
                              <input
                                name={field.name}
                                type={field.type ?? 'text'}
                                value={isReferenceCode ? codeSuggestion : undefined}
                                onChange={isReferenceCode ? (event) => setCodeSuggestion(event.target.value) : undefined}
                                required={field.required}
                                disabled={isReferenceCode && codeLoading}
                                maxLength={field.maxLength}
                                pattern={field.pattern}
                                min={field.min}
                                max={field.max}
                                step={field.step}
                                defaultValue={field.defaultValue}
                              />
                            )}
                            {isReferenceCode && codeSuggestionError && (
                              <small role="alert">
                                {codeSuggestionError} Enter a code manually.
                              </small>
                            )}
                            {field.multiple && <small>Hold Ctrl (Windows) or Command (Mac) to select multiple skills.</small>}
                          </>
                        )}
                      </label>
                    )
                  })}
                </div>
              ))}
              {error && <div className="customer-form-error" role="alert">{error}</div>}
              <div className="customer-modal-actions">
                <button type="button" className="btn btn-outline" onClick={closeDialog}>Cancel</button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busy || codeLoading || loadingOptions || fields.some((field) => field.type === 'select' && field.required && !(field.options?.length))}
                >
                  {busy ? 'Saving…' : `Create ${moduleLabels[module]}`}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  )
}
