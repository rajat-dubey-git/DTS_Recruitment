import { useCallback, useEffect, useState } from 'react'
import { Download, Eye, FileText, Upload } from 'lucide-react'
import { applicationDocumentsApi } from '../api/applicationDocuments'
import type { ApplicationDocumentItem, CandidateDocumentRequest } from '../api/applicationDocuments'
import { formatDate, formatDateTime } from '../utils/dateTime'
import DocumentPreviewDialog from '../components/DocumentPreviewDialog'

export default function CandidateDocumentRequestsPage() {
  const [requests, setRequests] = useState<CandidateDocumentRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [busyItem, setBusyItem] = useState<number | null>(null)
  const [busyRequest, setBusyRequest] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [preview, setPreview] = useState<{ requestId: number; item: ApplicationDocumentItem } | null>(null)

  const loadRequests = useCallback(async () => {
    const result = await applicationDocumentsApi.candidateRequests()
    setRequests(result.requests)
  }, [])

  useEffect(() => {
    let active = true
    applicationDocumentsApi.candidateRequests()
      .then((result) => {
        if (active) setRequests(result.requests)
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load document requests.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  async function uploadFile(requestId: number, itemId: number, file?: File) {
    if (!file) return
    setError('')
    setNotice('')
    if (file.size > 100 * 1024 * 1024) {
      setError('Each document must be 100 MB or smaller.')
      return
    }
    setBusyItem(itemId)
    try {
      const result = await applicationDocumentsApi.uploadCandidateFile(requestId, itemId, file)
      await loadRequests()
      setNotice(result.emailWarning ? `${result.message} ${result.emailWarning}` : result.message)
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Unable to upload this document.')
    } finally {
      setBusyItem(null)
    }
  }

  async function submitRequest(requestId: number) {
    setError('')
    setNotice('')
    setBusyRequest(requestId)
    try {
      const result = await applicationDocumentsApi.submitCandidateRequest(requestId)
      await loadRequests()
      setNotice(result.emailWarning ? `${result.message} ${result.emailWarning}` : result.message)
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to submit these documents.')
    } finally {
      setBusyRequest(null)
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Candidate workspace</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-800">Document requests</h1>
        <p className="mt-1 text-sm text-slate-500">Upload the requested documents for your shortlisted applications.</p>
      </header>
      {error && <div className="form-error" role="alert">{error}</div>}
      {notice && <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800" role="status">{notice}</div>}

      {loading ? <div className="panel database-message" role="status">Loading document requests…</div>
        : requests.length === 0 ? (
          <div className="panel database-message">There are no pending document requests for your shortlisted applications.</div>
        ) : requests.map((request) => (
          <section key={request.requestId} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="font-semibold text-slate-800">{request.jobTitle}</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {request.requirementNumber} · {request.customerName || 'Customer'} · {request.applicationStatus}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Request {request.requestId} · {formatDateTime(request.requestedAt)}
                  {request.deadline ? ` · Due ${formatDate(request.deadline)}` : ''}
                </p>
                {request.notes && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600">{request.notes}</p>}
              </div>
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                {request.requestStatus.replace(/_/g, ' ')}
              </span>
            </div>

            <div className="mt-5 divide-y divide-slate-100">
              {request.items.map((item) => {
                const canUpload = request.requestStatus === 'OPEN' && item.status !== 'ACCEPTED'
                return (
                  <article key={item.itemId} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-medium text-slate-800">{item.name}</h3>
                        {item.file && (
                          <>
                            <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                              <FileText size={13} /> {item.file.fileName} · {(item.file.sizeBytes / (1024 * 1024)).toFixed(1)} MB
                            </p>
                            <div className="mt-2 flex gap-2">
                              <button type="button" className="btn btn-outline" onClick={() => setPreview({ requestId: request.requestId, item })}>
                                <Eye size={14} /> View
                              </button>
                              <a
                                className="btn btn-outline"
                                href={applicationDocumentsApi.candidateFileUrl(request.requestId, item.itemId)}
                              >
                                <Download size={14} /> Download
                              </a>
                            </div>
                          </>
                        )}
                        {item.reviewRemark && (
                          <p className="mt-2 text-sm text-rose-700">Reviewer note: {item.reviewRemark}</p>
                        )}
                      </div>
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        item.status === 'ACCEPTED' ? 'bg-green-50 text-green-700'
                          : item.status === 'REJECTED' ? 'bg-rose-50 text-rose-700'
                            : item.status === 'UPLOADED' ? 'bg-blue-50 text-blue-700'
                              : 'bg-slate-100 text-slate-600'
                      }`}>
                        {item.status}
                      </span>
                    </div>
                    {canUpload && (
                      <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                        <Upload size={15} />
                        {busyItem === item.itemId ? 'Uploading…' : item.file ? 'Replace before submitting' : 'Upload document'}
                        <input
                          className="sr-only"
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                          disabled={busyItem !== null || busyRequest !== null}
                          onChange={(event) => {
                            void uploadFile(request.requestId, item.itemId, event.currentTarget.files?.[0])
                            event.currentTarget.value = ''
                          }}
                        />
                      </label>
                    )}
                  </article>
                )
              })}
            </div>
            {request.requestStatus === 'OPEN' && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busyRequest !== null || busyItem !== null || request.items.some((item) => !item.file || !['UPLOADED', 'ACCEPTED'].includes(item.status))}
                  onClick={() => void submitRequest(request.requestId)}
                >
                  {busyRequest === request.requestId ? 'Submitting…' : 'Submit all documents'}
                </button>
                <p className="mt-2 text-xs text-slate-500">All requested documents must be uploaded before you submit.</p>
              </div>
            )}
          </section>
        ))}
      <DocumentPreviewDialog
        isOpen={preview !== null}
        title={preview?.item.name ?? 'Candidate document'}
        fileName={preview?.item.file?.fileName ?? ''}
        url={preview ? applicationDocumentsApi.candidateFileUrl(preview.requestId, preview.item.itemId) : null}
        mimeType={preview?.item.file?.mimeType ?? ''}
        onClose={() => setPreview(null)}
      />
    </div>
  )
}
