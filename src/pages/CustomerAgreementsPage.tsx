import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { CheckCircle, Download, Eye, FileCheck2, FileText, Info, Plus, Send, Trash2 } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { workspaceApi } from '../api/workspace'
import type {
  AgreementCatalog,
  AgreementDetail,
  AgreementListItem,
  AgreementServiceLineInput,
} from '../api/workspace'
import AgreementSampleTemplateModal from '../components/AgreementSampleTemplateModal'
import DocumentPreviewDialog from '../components/DocumentPreviewDialog'
import PaginationControls, { useListPagination } from '../components/PaginationControls'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatDate, formatDateTime } from '../utils/dateTime'
import { v4 as uuidv4 } from 'uuid'

type DraftLine = {
  serviceTypeId: string
  jobProfileId: string
  customJobProfile: string
  employmentSchedule: 'FULL_TIME' | 'PART_TIME'
  hoursPerWeek: string
  headcount: string
  scopeDescription: string
}

function blankLine(catalog: AgreementCatalog | null): DraftLine {
  return {
    serviceTypeId: catalog?.serviceTypes[0] ? String(catalog.serviceTypes[0].service_type_id) : '',
    jobProfileId: catalog?.jobProfiles[0] ? String(catalog.jobProfiles[0].job_profile_id) : 'CUSTOM',
    customJobProfile: '',
    employmentSchedule: 'FULL_TIME',
    hoursPerWeek: '',
    headcount: '1',
    scopeDescription: '',
  }
}

function statusLabel(status: string | null) {
  if (!status) return 'Legacy agreement'
  return status.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (letter) => letter.toUpperCase())
}

function feeDescription(model: 'DTS_PAYROLL' | 'CUSTOMER_PAYROLL', feeValue?: number) {
  return model === 'CUSTOMER_PAYROLL'
    ? `${feeValue ?? 1} month(s) of agreed monthly salary`
    : `${feeValue ?? 10}% of agreed annual CTC`
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function AgreementDetailPanel({
  agreementId,
}: {
  agreementId: number
}) {
  const [detail, setDetail] = useState<AgreementDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [changeRequest, setChangeRequest] = useState('')
  const { user } = useAuth()
  const [signatureName, setSignatureName] = useState(user?.fullName ?? '')
  const [signatureConsent, setSignatureConsent] = useState(false)
  const [previewKind, setPreviewKind] = useState<'draft' | 'signed' | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    workspaceApi.customerAgreement(agreementId).then((result) => {
      if (active) setDetail(result)
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load agreement details.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [agreementId])

  const download = async (kind: 'draft' | 'signed') => {
    if (!detail?.version) return
    setBusy(true)
    setError('')
    try {
      const blob = await workspaceApi.downloadAgreementDocument(
        'customer',
        agreementId,
        detail.version.agreementVersionId,
        kind,
      )
      downloadBlob(blob, `${detail.agreement.agreementNumber}-v${detail.version.versionNumber}-${kind}.pdf`)
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : 'Unable to download the document.')
    } finally {
      setBusy(false)
    }
  }

  const downloadReference = () => {
    if (!detail?.version) return
    const kind = detail.version.canDownloadSignedCopy
      ? 'signed'
      : detail.version.canDownloadDraft
        ? 'draft'
        : null
    if (!kind) {
      setError('No agreement PDF is available for download yet.')
      return
    }
    void download(kind)
  }

  const signAgreement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!detail?.version) return
    if (!signatureConsent) {
      setError('Confirm that you agree to sign this agreement electronically.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const result = await workspaceApi.signAgreement(
        agreementId,
        detail.version.agreementVersionId,
        {
          fullName: signatureName,
          acceptedElectronicSignature: signatureConsent,
        },
      )
      setDetail(result)
      setSignatureConsent(false)
    } catch (signError) {
      setError(signError instanceof Error ? signError.message : 'Unable to sign the agreement.')
    } finally {
      setBusy(false)
    }
  }

  const requestChanges = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!detail?.version) return
    setBusy(true)
    setError('')
    try {
      const result = await workspaceApi.requestAgreementChanges(
        agreementId,
        detail.version.agreementVersionId,
        changeRequest,
      )
      setDetail(result)
      setChangeRequest('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to request changes.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="agreement-detail panel">
      <div className="agreement-detail-heading">
        <div>
          <div className="eyebrow">AGREEMENT DETAILS</div>
          <h2>{loading ? 'Loading agreementâ€¦' : detail?.agreement.agreementNumber}</h2>
        </div>
        {detail?.version && <span className="agreement-status">{statusLabel(detail.version.status)}</span>}
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}
      {!loading && detail && (
        <>
          <dl className="customer-requirement-facts">
            <div><dt>Agreement number</dt><dd>{detail.agreement.agreementNumber}</dd></div>
            <div><dt>Customer</dt><dd>{detail.agreement.companyName}</dd></div>
            <div><dt>Title</dt><dd>{detail.agreement.title || 'Not set'}</dd></div>
            <div><dt>Status</dt><dd>{statusLabel(detail.version?.status ?? detail.agreement.status)}</dd></div>
            <div><dt>Effective date</dt><dd>{detail.agreement.effectiveDate ? formatDate(detail.agreement.effectiveDate) : 'Not set'}</dd></div>
            <div><dt>Expiry date</dt><dd>{detail.agreement.expiryDate ?? 'Not set'}</dd></div>
            <div><dt>Signed date</dt><dd>{detail.agreement.signedDate ?? 'Not set'}</dd></div>
            <div><dt>Version</dt><dd>{detail.version?.versionNumber ?? 'Legacy'}</dd></div>
          </dl>
          {detail.version?.changeReason && (
            <div className="agreement-note">
              <strong>Changes requested</strong>
              <p>{detail.version.changeReason}</p>
            </div>
          )}
          <div className="agreement-line-list">
            {detail.serviceLines.map((line) => (
              <article className="agreement-line-card" key={line.agreement_service_line_id}>
                <div>
                  <strong>{line.service_name} Â· {line.profile_name}</strong>
                  <p>{line.employment_schedule.replace(/_/g, ' ')} Â· {line.headcount} position(s)
                    {line.hours_per_week ? ` Â· ${line.hours_per_week} hours/week` : ''}
                  </p>
                  <small>{feeDescription(line.employment_model, Number(line.fee_value))}</small>
                  {line.scope_description && <p>{line.scope_description}</p>}
                </div>
              </article>
            ))}
            {detail.serviceLines.length === 0 && <p>No service lines are available for this agreement.</p>}
          </div>

          {detail.version?.canDownloadDraft || detail.version?.canDownloadSignedCopy ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setPreviewKind(detail.version?.canDownloadSignedCopy ? 'signed' : 'draft')}
              >
                <Eye size={15} /> View agreement
              </button>
              <button type="button" className="btn btn-outline" onClick={downloadReference} disabled={busy}>
                <Download size={15} /> Download PDF
              </button>
            </div>
          ) : (
            <span className="agreement-status" title="The agreement PDF is not ready yet">PDF pending</span>
          )}
          {detail.version?.canDownloadDraft && (
            <button type="button" className="btn btn-outline" onClick={() => void download('draft')} disabled={busy}>
              <Download size={15} /> Download draft PDF
            </button>
          )}
          {detail.version?.canDownloadSignedCopy && (
            <button type="button" className="btn btn-outline" onClick={() => void download('signed')} disabled={busy}>
              <FileCheck2 size={15} /> Download signed copy
            </button>
          )}

          {detail.version?.status === 'PENDING_CUSTOMER_SIGNATURE' && (
            <>
              <form className="agreement-sign-form" onSubmit={(event) => void signAgreement(event)}>
                <h3>Sign this agreement electronically</h3>
                <p>
                  Enter your full legal name and confirm your intent to sign electronically.
                  The signed copy will be recorded for administrator review.
                </p>
                <label htmlFor="agreementSignatureName">Full legal name</label>
                <input
                  id="agreementSignatureName"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  maxLength={200}
                  required
                  value={signatureName}
                  onChange={(event) => setSignatureName(event.target.value)}
                />
                <label className="agreement-sign-consent">
                  <input
                    type="checkbox"
                    checked={signatureConsent}
                    onChange={(event) => setSignatureConsent(event.target.checked)}
                  />
                  <span>
                    I agree to use an electronic signature and intend my typed full name to sign this agreement.
                  </span>
                </label>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  <FileCheck2 size={15} /> {busy ? 'Recording signature...' : 'Sign agreement'}
                </button>
              </form>
              <form className="agreement-change-form" onSubmit={(event) => void requestChanges(event)}>
                <label htmlFor="agreementChangeRequest">Need a correction before signing?</label>
                <textarea
                  id="agreementChangeRequest"
                  value={changeRequest}
                  onChange={(event) => setChangeRequest(event.target.value)}
                  maxLength={1000}
                  rows={3}
                  required
                />
                <button type="submit" className="btn btn-outline" disabled={busy || !changeRequest.trim()}>
                  Request changes
                </button>
              </form>
            </>
          )}

          {detail.version?.status === 'SIGNED_PENDING_ADMIN_ACTIVATION' && (
            <p className="agreement-waiting">
              <Info size={14} /> Signed agreement received. Waiting for the administrator to verify and activate it.
            </p>
          )}

          {detail.version?.status === 'ACTIVE' && (
            <div className="agreement-active-state">
              <p className="agreement-active-text">
                <CheckCircle size={14} /> This agreement is active and ready for service orders.
              </p>
            </div>
          )}

          <div className="agreement-event-list">
            <h3>History</h3>
            {detail.events.map((event, index) => (
              <div className="agreement-event" key={`${event.action_code}-${event.occurred_at}-${index}`}>
                <strong>{statusLabel(event.action_code)}</strong>
                <span>{event.customer_visible_comment ?? 'Status updated'}</span>
                <small>{formatDateTime(event.occurred_at)}</small>
              </div>
            ))}
          </div>
        </>
      )}
      <DocumentPreviewDialog
        isOpen={previewKind !== null}
        title={`${detail?.agreement.agreementNumber ?? 'Agreement'} ${previewKind ?? ''}`}
        fileName={`${detail?.agreement.agreementNumber ?? 'agreement'}-v${detail?.version?.versionNumber ?? ''}-${previewKind ?? 'draft'}.pdf`}
        url={previewKind && detail?.version
          ? `/api/agreements/customer/${agreementId}/versions/${detail.version.agreementVersionId}/${previewKind}.pdf`
          : null}
        mimeType="application/pdf"
        onClose={() => setPreviewKind(null)}
      />
    </section>
  )
}

type CustomerAgreementsPageMode = 'agreements' | 'create-service'

export default function CustomerAgreementsPage({ mode }: { mode: CustomerAgreementsPageMode }) {
  const [catalog, setCatalog] = useState<AgreementCatalog | null>(null)
  const [agreements, setAgreements] = useState<AgreementListItem[]>([])
  const [lines, setLines] = useState<DraftLine[]>([])
  const [customerId, setCustomerId] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [showSampleTemplate, setShowSampleTemplate] = useState(false)
  const [previewAgreement, setPreviewAgreement] = useState<AgreementListItem | null>(null)
  const requestKey = useRef<string | null>(null)
  const [filter, setFilter] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const navigate = useNavigate()
  const { agreementId: agreementIdParam } = useParams()
  const detailAgreementId = agreementIdParam === undefined ? null : Number(agreementIdParam)
  const isAgreementDetail = mode === 'agreements' && agreementIdParam !== undefined
  const showToast = useToast()

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    const catalogRequest = mode === 'create-service'
      ? workspaceApi.agreementCatalog()
      : Promise.resolve(null)
    const agreementsRequest = mode === 'agreements' && !isAgreementDetail
      ? workspaceApi.listCustomerAgreements()
      : Promise.resolve([] as AgreementListItem[])
    Promise.all([catalogRequest, agreementsRequest])
      .then(([catalogResult, agreementRows]) => {
        if (!active) return
        setAgreements(agreementRows)
        if (catalogResult) {
          setCatalog(catalogResult)
          setCustomerId((current) => current || String(catalogResult.customers[0]?.customer_id ?? ''))
          setLines((current) => current.length ? current : [blankLine(catalogResult)])
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load agreements.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [mode, isAgreementDetail])

  const updateLine = (index: number, patch: Partial<DraftLine>) => {
    setLines((current) => current.map((line, lineIndex) => (
      lineIndex === index ? { ...line, ...patch } : line
    )))
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!customerId) {
      showToast('Your account is not associated with a customer company. Contact the administrator.', 'error')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      requestKey.current ??= uuidv4()
      const serviceLines: AgreementServiceLineInput[] = lines.map((line) => ({
        serviceTypeId: Number(line.serviceTypeId),
        jobProfileId: line.jobProfileId === 'CUSTOM' ? null : Number(line.jobProfileId),
        customJobProfile: line.jobProfileId === 'CUSTOM' ? line.customJobProfile : undefined,
        employmentSchedule: line.employmentSchedule,
        hoursPerWeek: line.hoursPerWeek === '' ? null : Number(line.hoursPerWeek),
        headcount: Number(line.headcount),
        scopeDescription: line.scopeDescription || undefined,
      }))
      const created = await workspaceApi.createCustomerAgreement({
        customerId: Number(customerId),
        requestKey: requestKey.current,
        serviceLines,
      })
      requestKey.current = null
      showToast(`Agreement ${created.agreement.agreementNumber} was created and submitted for administrator review.`)
      setLines([blankLine(catalog)])
      navigate('/app/agreements')
    } catch (submitError) {
      showToast(
        submitError instanceof Error ? submitError.message : 'Unable to create the agreement.',
        'error',
      )
    } finally {
      setSubmitting(false)
    }
  }

  const downloadReferencePdf = async (agreement: AgreementListItem) => {
    if (!agreement.agreement_version_id) return
    const kind = agreement.has_signed_document
      ? 'signed'
      : agreement.has_draft_document
        ? 'draft'
        : null
    if (!kind) {
      showToast('No agreement PDF is available for download yet.', 'error')
      return
    }
    try {
      const blob = await workspaceApi.downloadAgreementDocument(
        'customer',
        agreement.agreement_id,
        agreement.agreement_version_id,
        kind,
      )
      downloadBlob(blob, `${agreement.agreement_number}-v${agreement.version_number}-${kind}.pdf`)
    } catch (downloadError) {
      showToast(
        downloadError instanceof Error ? downloadError.message : 'Unable to download the agreement PDF.',
        'error',
      )
    }
  }

  const downloadListDocument = async (agreement: AgreementListItem, kind: 'draft' | 'signed') => {
    if (!agreement.agreement_version_id) return
    try {
      const blob = await workspaceApi.downloadAgreementDocument(
        'customer',
        agreement.agreement_id,
        agreement.agreement_version_id,
        kind,
      )
      downloadBlob(blob, `${agreement.agreement_number}-v${agreement.version_number}-${kind}.pdf`)
    } catch (downloadError) {
      showToast(downloadError instanceof Error ? downloadError.message : 'Unable to download the PDF.', 'error')
    }
  }

  const visibleAgreements = agreements.filter((agreement) => {
    const status = agreement.version_status ?? agreement.status
    const matchesStatus = !filter
      || (filter === 'PENDING_SIGNATURE'
        ? ['PENDING_SIGNATURE', 'PENDING_CUSTOMER_SIGNATURE'].includes(status)
        : status === filter)
    const query = searchTerm.trim().toLowerCase()
    const matchesSearch = !query || [
      agreement.agreement_number,
      agreement.company_name,
      agreement.title,
    ].some((value) => value.toLowerCase().includes(query))
    return matchesStatus && matchesSearch
  })
  const agreementPage = useListPagination(visibleAgreements, `${filter}:${searchTerm}`)

  const addLine = () => setLines((current) => [...current, blankLine(catalog)])
  const removeLine = (index: number) => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))

  return (
    <div className="agreement-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            {mode === 'create-service' ? 'CREATE SERVICE' : isAgreementDetail ? 'AGREEMENT DETAILS' : 'CUSTOMER AGREEMENTS'}
          </div>
          <h1>{mode === 'create-service' ? 'Create Service' : isAgreementDetail ? 'Agreement details' : 'Agreements'}</h1>
          <p>{mode === 'create-service'
            ? 'Choose the services and job profiles you need to create an agreement request.'
            : isAgreementDetail
              ? 'Review the agreement terms, status, history, and available documents.'
              : 'Review your submitted agreements, status, and available documents.'}</p>
        </div>
        {mode === 'create-service' && (
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setShowSampleTemplate(true)}
            title="View standard agreement template and legal clauses"
          >
            <FileText size={15} /> Sample Agreement Template
          </button>
        )}
      </div>

      {error && <div className="form-error" role="alert">{error}</div>}
      {loading && <div className="panel database-message" role="status">Loading agreement workspace…</div>}
      {mode === 'create-service' && !loading && catalog?.customers.length === 0 && (
        <div className="panel database-message">Your account is not connected to a customer company. Contact the administrator.</div>
      )}

      {mode === 'create-service' && !loading && catalog && catalog.customers.length > 0 && (
        <form className="panel agreement-request-form" onSubmit={(event) => void submit(event)}>
          <div className="agreement-section-heading">
            <div>
              <h2>Request services</h2>
              <p>Multiple service selections will be combined in one agreement.</p>
            </div>
            <FileText size={22} />
          </div>
          <label>
            Customer company
            <select value={customerId} onChange={(event) => setCustomerId(event.target.value)} required>
              {catalog.customers.map((customer) => (
                <option key={customer.customer_id} value={customer.customer_id}>{customer.company_name}</option>
              ))}
            </select>
          </label>

          {lines.map((line, index) => {
            const service = catalog.serviceTypes.find((item) => String(item.service_type_id) === line.serviceTypeId)
            return (
              <div className="agreement-draft-line" key={index}>
                <div className="agreement-draft-line-heading">
                  <strong>Service {index + 1}</strong>
                  {lines.length > 1 && (
                    <button type="button" className="agreement-icon-button" onClick={() => removeLine(index)} aria-label={`Remove service ${index + 1}`}>
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
                <div className="agreement-field-grid">
                  <label>
                    Service
                    <select
                      value={line.serviceTypeId}
                      onChange={(event) => updateLine(index, { serviceTypeId: event.target.value })}
                      required
                    >
                      {catalog.serviceTypes.map((option) => (
                        <option key={option.service_type_id} value={option.service_type_id}>{option.service_name}</option>
                      ))}
                    </select>
                    <small>Role not listed? <Link to="/app/job-profiles">Describe your own job title, skills and description</Link>.</small>
                  </label>
                  <label>
                    Job profile
                    <select
                      value={line.jobProfileId}
                      onChange={(event) => updateLine(index, {
                        jobProfileId: event.target.value,
                        customJobProfile: event.target.value === 'CUSTOM' ? line.customJobProfile : '',
                      })}
                      required
                    >
                      <option value="CUSTOM">Write a new shared profile</option>
                      {catalog.jobProfiles.map((profile) => (
                        <option key={profile.job_profile_id} value={profile.job_profile_id}>{profile.profile_name}</option>
                      ))}
                    </select>
                  </label>
                  {line.jobProfileId === 'CUSTOM' && (
                    <label>
                      New job profile name
                      <input
                        value={line.customJobProfile}
                        maxLength={150}
                        required
                        onChange={(event) => updateLine(index, { customJobProfile: event.target.value })}
                      />
                      <small>This profile will be added to the shared catalog for future requests.</small>
                    </label>
                  )}
                  <label>
                    Schedule
                    <select
                      value={line.employmentSchedule}
                      onChange={(event) => updateLine(index, {
                        employmentSchedule: event.target.value as DraftLine['employmentSchedule'],
                      })}
                    >
                      <option value="FULL_TIME">Full-time</option>
                      <option value="PART_TIME">Part-time</option>
                    </select>
                  </label>
                  <label>
                    Weekly hours {line.employmentSchedule === 'PART_TIME' ? '*' : '(optional)'}
                    <input
                      type="number"
                      min="0.5"
                      max="168"
                      step="0.5"
                      required={line.employmentSchedule === 'PART_TIME'}
                      value={line.hoursPerWeek}
                      onChange={(event) => updateLine(index, { hoursPerWeek: event.target.value })}
                    />
                  </label>
                  <label>
                    Headcount
                    <input
                      type="number"
                      min="1"
                      max="65535"
                      step="1"
                      value={line.headcount}
                      onChange={(event) => updateLine(index, { headcount: event.target.value })}
                      required
                    />
                  </label>
                  <label className="agreement-scope-field">
                    Scope or notes (optional)
                    <textarea
                      value={line.scopeDescription}
                      maxLength={60000}
                      rows={2}
                      onChange={(event) => updateLine(index, { scopeDescription: event.target.value })}
                    />
                  </label>
                </div>
                <div className="agreement-fee-note">
                  Indicative fee basis: {service
                    ? feeDescription(service.employment_model)
                    : 'Set by the service model'}
                </div>
              </div>
            )
          })}

          <div className="agreement-form-actions">
            <button type="button" className="btn btn-outline" onClick={addLine}>
              <Plus size={15} /> Add another service
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting || !catalog.serviceTypes.length}>
              <Send size={15} /> {submitting ? 'Submitting…' : 'Submit for admin review'}
            </button>
          </div>
          <p className="agreement-disclaimer">
            This is a sample workflow. Fees, salary/CTC definitions, taxes, and final legal terms are confirmed by the administrator before signature.
          </p>
        </form>
      )}

      {isAgreementDetail && (
        <>
          <Link to="/app/agreements" className="btn btn-outline customer-back-link">
            Back to all agreements
          </Link>
          {Number.isSafeInteger(detailAgreementId) && Number(detailAgreementId) > 0 ? (
            <AgreementDetailPanel agreementId={Number(detailAgreementId)} />
          ) : (
            <div className="form-error" role="alert">This agreement link is invalid.</div>
          )}
        </>
      )}

      {mode === 'agreements' && !isAgreementDetail && (
      <section className="panel agreement-list-panel">
        <div className="agreement-section-heading">
          <div>
            <h2>Your agreements</h2>
            <p>Only agreements for your customer company are shown.</p>
          </div>
          <div className="agreement-filters">
            <select
              aria-label="Filter agreements by status"
              onChange={(e) => setFilter(e.target.value)}
              value={filter}
              className="agreement-filter-select"
            >
              <option value="">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="PENDING_SIGNATURE">Pending Signature</option>
              <option value="SIGNED_PENDING_ADMIN_ACTIVATION">Signed Pending Admin</option>
              <option value="DRAFT">Draft</option>
            </select>
            <input
              type="text"
              aria-label="Search agreements"
              placeholder="Search agreement number..."
              onChange={(e) => setSearchTerm(e.target.value)}
              value={searchTerm}
              className="agreement-filter-input"
            />
          </div>
        </div>
        {visibleAgreements.length === 0 && !loading && (
          <div className="agreement-empty">
            {agreements.length === 0 ? 'No agreements yet.' : 'No agreements match these filters.'}
          </div>
        )}
        {agreementPage.items.map((agreement) => (
          <article className="agreement-list-row" key={agreement.agreement_id}>
            <Link to={`/app/agreements/${agreement.agreement_id}`} className="agreement-row-main">
              <div>
                <strong>{agreement.agreement_number}</strong>
                <span>{agreement.company_name} · {agreement.title}</span>
              </div>
              <span className="agreement-status">{statusLabel(agreement.version_status ?? agreement.status)}</span>
              <span className="customer-requirement-link-action">View details</span>
            </Link>
            <div className="agreement-row-actions">
              {agreement.has_signed_document || agreement.has_draft_document ? (
                <>
                  {agreement.agreement_version_id && (
                    <button type="button" className="btn btn-outline" onClick={() => setPreviewAgreement(agreement)}>
                      <Eye size={14} /> View agreement
                    </button>
                  )}
                  <button type="button" className="btn btn-outline" onClick={() => void downloadReferencePdf(agreement)}>
                    <Download size={14} /> Agreement PDF
                  </button>
                </>
              ) : (
                <span className="agreement-status" title="The agreement PDF is not ready yet">PDF pending</span>
              )}
              {agreement.has_draft_document && agreement.agreement_version_id && (
                <button type="button" className="btn btn-outline" onClick={() => void downloadListDocument(agreement, 'draft')}>
                  <Download size={14} /> Draft PDF
                </button>
              )}
              {agreement.has_signed_document && agreement.agreement_version_id && (
                <button type="button" className="btn btn-outline" onClick={() => void downloadListDocument(agreement, 'signed')}>
                  <Download size={14} /> Signed PDF
                </button>
              )}
            </div>
          </article>
        ))}
        <PaginationControls
          page={agreementPage.page}
          pageCount={agreementPage.pageCount}
          total={agreementPage.total}
          onPageChange={agreementPage.setPage}
        />
      </section>
      )}

      {mode === 'create-service' && showSampleTemplate && (
        <AgreementSampleTemplateModal onClose={() => setShowSampleTemplate(false)} />
      )}
      <DocumentPreviewDialog
        isOpen={previewAgreement !== null}
        title={`Agreement ${previewAgreement?.agreement_number ?? ''}`}
        fileName={`${previewAgreement?.agreement_number ?? 'agreement'}-v${previewAgreement?.version_number ?? ''}.pdf`}
        url={previewAgreement?.agreement_version_id
          ? `/api/agreements/customer/${previewAgreement.agreement_id}/versions/${previewAgreement.agreement_version_id}/${previewAgreement.has_signed_document ? 'signed' : 'draft'}.pdf`
          : null}
        mimeType="application/pdf"
        onClose={() => setPreviewAgreement(null)}
      />
    </div>
  )
}