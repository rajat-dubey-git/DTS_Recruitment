import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Download, Eye, X } from 'lucide-react'
import {
  applicationDocumentsApi,
} from '../api/applicationDocuments'
import type {
  ApplicationDocumentItem,
  CandidateDocumentRequest,
} from '../api/applicationDocuments'
import { formatDate, formatDateTime } from '../utils/dateTime'
import DocumentPreviewDialog from './DocumentPreviewDialog'

type CustomerContact = { contactId: number; name: string; email: string | null }

export default function RecruiterApplicationDocumentsDialog({
  applicationId,
  applicationNumber,
  onClose,
}: {
  applicationId: number
  applicationNumber: string
  onClose: () => void
}) {
  const [requests, setRequests] = useState<CandidateDocumentRequest[]>([])
  const [contacts, setContacts] = useState<CustomerContact[]>([])
  const [options, setOptions] = useState<string[]>([])
  const [selectedDocuments, setSelectedDocuments] = useState<string[]>([])
  const [customName, setCustomName] = useState('')
  const [customDocuments, setCustomDocuments] = useState<string[]>([])
  const [notes, setNotes] = useState('')
  const [deadline, setDeadline] = useState('')
  const [contactId, setContactId] = useState('')
  const [remarks, setRemarks] = useState<Record<number, string>>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [preview, setPreview] = useState<{ item: ApplicationDocumentItem } | null>(null)

  const loadData = useCallback(async () => {
    const [requestResult, optionResult] = await Promise.all([
      applicationDocumentsApi.recruiterRequests(applicationId),
      applicationDocumentsApi.recruiterOptions(),
    ])
    setRequests(requestResult.requests)
    setContacts(requestResult.customerContacts)
    setOptions(optionResult.documents)
    setContactId((current) => current || String(requestResult.customerContacts[0]?.contactId ?? ''))
  }, [applicationId])

  useEffect(() => {
    let active = true
    Promise.all([
      applicationDocumentsApi.recruiterRequests(applicationId),
      applicationDocumentsApi.recruiterOptions(),
    ])
      .then(([requestResult, optionResult]) => {
        if (!active) return
        setRequests(requestResult.requests)
        setContacts(requestResult.customerContacts)
        setOptions(optionResult.documents)
        setContactId(String(requestResult.customerContacts[0]?.contactId ?? ''))
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load document requests.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [applicationId])

  function toggleDocument(name: string) {
    setSelectedDocuments((current) => current.includes(name)
      ? current.filter((value) => value !== name)
      : [...current, name])
  }

  async function refresh() {
    setError('')
    try {
      await loadData()
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to refresh document requests.')
    }
  }

  async function createRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    const documents = [
      ...selectedDocuments.map((name) => ({ name, custom: false })),
      ...customDocuments.map((name) => ({ name, custom: true })),
    ]
    if (!documents.length) {
      setError('Choose at least one required document.')
      return
    }
    setBusy(true)
    try {
      const result = await applicationDocumentsApi.createRecruiterRequest(applicationId, {
        documents,
        notes,
        deadline,
      })
      await loadData()
      setSelectedDocuments([])
      setCustomDocuments([])
      setCustomName('')
      setNotes('')
      setDeadline('')
      setNotice(result.emailWarning ? `${result.message} ${result.emailWarning}` : result.message)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to create the document request.')
    } finally {
      setBusy(false)
    }
  }

  async function reviewFile(item: ApplicationDocumentItem, decision: 'ACCEPTED' | 'REJECTED') {
    if (!item.file) return
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const result = await applicationDocumentsApi.reviewFile(
        applicationId,
        item.file.fileId,
        decision,
        remarks[item.file.fileId] || '',
      )
      await loadData()
      setNotice(result.emailWarning ? `${result.message} ${result.emailWarning}` : result.message)
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : 'Unable to review this document.')
    } finally {
      setBusy(false)
    }
  }

  async function shareRequest(request: CandidateDocumentRequest) {
    if (!contactId) {
      setError('Choose an active customer contact before sharing.')
      return
    }
    const fileIds = request.items
      .filter((item) => item.status === 'ACCEPTED' && item.file)
      .map((item) => item.file!.fileId)
    if (!fileIds.length) {
      setError('This request has no accepted documents to share.')
      return
    }
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const result = await applicationDocumentsApi.shareFiles(
        applicationId,
        request.requestId,
        Number(contactId),
        fileIds,
      )
      setNotice(result.emailWarning ? `${result.message} ${result.emailWarning}` : result.message)
    } catch (shareError) {
      setError(shareError instanceof Error ? shareError.message : 'Unable to share these documents.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="application-documents-title"
        className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-white p-5 shadow-2xl"
      >
        <header className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Application documents</p>
            <h2 id="application-documents-title" className="mt-1 text-xl font-bold text-slate-800">
              {applicationNumber}
            </h2>
          </div>
          <button type="button" className="btn btn-outline" onClick={onClose} aria-label="Close document requests">
            <X size={16} />
          </button>
        </header>
        {error && <div className="form-error mt-4" role="alert">{error}</div>}
        {notice && <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800" role="status">{notice}</div>}

        {loading ? <p className="mt-5 text-sm text-slate-500" role="status">Loading document requests…</p> : (
          <div className="mt-5 space-y-6">
            <form onSubmit={(event) => void createRequest(event)} className="rounded-lg border border-slate-200 p-4">
              <h3 className="font-semibold text-slate-800">Create document request</h3>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {options.map((name) => (
                  <label key={name} className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={selectedDocuments.includes(name)} onChange={() => toggleDocument(name)} />
                    {name}
                  </label>
                ))}
              </div>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <input
                  value={customName}
                  onChange={(event) => setCustomName(event.target.value)}
                  maxLength={150}
                  placeholder="Custom document name"
                  aria-label="Custom document name"
                />
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={!customName.trim() || customDocuments.includes(customName.trim())}
                  onClick={() => {
                    setCustomDocuments((current) => [...current, customName.trim()])
                    setCustomName('')
                  }}
                >
                  Add custom document
                </button>
              </div>
              {customDocuments.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {customDocuments.map((name) => (
                    <li key={name} className="rounded-full bg-slate-100 px-3 py-1 text-xs">
                      {name}
                      <button type="button" className="ml-2 text-rose-700" aria-label={`Remove ${name}`} onClick={() => setCustomDocuments((current) => current.filter((item) => item !== name))}>×</button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="text-sm text-slate-700">
                  Deadline (optional)
                  <input className="mt-1 w-full" type="date" value={deadline} onChange={(event) => setDeadline(event.target.value)} />
                </label>
                <label className="text-sm text-slate-700">
                  Notes (optional)
                  <textarea className="mt-1 w-full" rows={2} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} />
                </label>
              </div>
              <button type="submit" className="btn btn-primary mt-4" disabled={busy}>
                {busy ? 'Saving…' : 'Create request and email candidate'}
              </button>
            </form>

            <section className="space-y-4">
              <h3 className="font-semibold text-slate-800">Requests and review</h3>
              {requests.length === 0 ? <p className="text-sm text-slate-500">No document requests yet.</p> : requests.map((request) => (
                <article key={request.requestId} className="rounded-lg border border-slate-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h4 className="font-medium text-slate-800">Request {request.requestId} · {request.requestStatus}</h4>
                      <p className="mt-1 text-xs text-slate-500">
                        Requested {formatDateTime(request.requestedAt)}
                        {request.deadline ? ` · Due ${formatDate(request.deadline)}` : ''}
                      </p>
                      {request.notes && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{request.notes}</p>}
                    </div>
                    {request.requestStatus === 'COMPLETED' && (
                      <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void shareRequest(request)}>
                        Share accepted documents
                      </button>
                    )}
                  </div>
                  <div className="mt-3 space-y-3">
                    {request.items.map((item) => (
                      <div key={item.itemId} className="rounded-md bg-slate-50 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <strong className="text-sm text-slate-800">{item.name}</strong>
                          <span className="text-xs font-semibold text-slate-600">{item.status}</span>
                        </div>
                        {item.file && (
                          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                            <span className="text-slate-600">{item.file.fileName}</span>
                            <button
                              type="button"
                              className="btn btn-outline"
                              onClick={() => setPreview({ item })}
                            >
                              <Eye size={14} /> View
                            </button>
                            <a className="btn btn-outline" href={`/api/recruiter/applications/${applicationId}/documents/${item.file.fileId}/download`}>
                              <Download size={14} /> Download
                            </a>
                          </div>
                        )}
                        {item.reviewRemark && <p className="mt-2 text-sm text-rose-700">Remark: {item.reviewRemark}</p>}
                        {item.file && ['SUBMITTED', 'IN_REVIEW'].includes(request.requestStatus) && item.status !== 'ACCEPTED' && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            <input
                              className="min-w-48 flex-1"
                              maxLength={1000}
                              aria-label={`Rejection remark for ${item.name}`}
                              placeholder="Required for rejection"
                              value={remarks[item.file.fileId] || ''}
                              onChange={(event) => setRemarks((current) => ({ ...current, [item.file!.fileId]: event.target.value }))}
                            />
                            <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void reviewFile(item, 'ACCEPTED')}>Accept</button>
                            <button
                              type="button"
                              className="btn btn-outline"
                              disabled={busy || !remarks[item.file.fileId]?.trim()}
                              onClick={() => void reviewFile(item, 'REJECTED')}
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </section>

            {requests.some((request) => request.requestStatus === 'COMPLETED'
              && request.items.some((item) => item.status === 'ACCEPTED' && item.file)) && (
              <label className="block text-sm text-slate-700">
                Customer contact for sharing
                <select className="mt-1 w-full" value={contactId} onChange={(event) => setContactId(event.target.value)}>
                  <option value="">Select contact</option>
                  {contacts.map((contact) => (
                    <option key={contact.contactId} value={contact.contactId}>
                      {contact.name}{contact.email ? ` · ${contact.email}` : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
      </section>
      <DocumentPreviewDialog
        isOpen={preview !== null}
        title={preview?.item.name ?? 'Application document'}
        fileName={preview?.item.file?.fileName ?? ''}
        url={preview?.item.file
          ? `/api/recruiter/applications/${applicationId}/documents/${preview.item.file.fileId}/download`
          : null}
        mimeType={preview?.item.file?.mimeType ?? ''}
        onClose={() => setPreview(null)}
      />
    </div>
  )
}
