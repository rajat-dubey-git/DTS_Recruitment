import { useEffect, useState } from 'react'
import { Download, FileText } from 'lucide-react'
import { applicationDocumentsApi } from '../api/applicationDocuments'
import type { CustomerDocumentShare } from '../api/applicationDocuments'
import { formatDateTime } from '../utils/dateTime'

export default function CustomerDocumentSharesPage() {
  const [shares, setShares] = useState<CustomerDocumentShare[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    applicationDocumentsApi.customerShares()
      .then((result) => {
        if (active) setShares(result.shares)
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load shared documents.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Customer workspace</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-800">Shared candidate documents</h1>
        <p className="mt-1 text-sm text-slate-500">Documents shared with your active customer account are available until their access expires.</p>
      </header>
      {error && <div className="form-error" role="alert">{error}</div>}
      {loading ? <div className="panel database-message" role="status">Loading shared documents…</div>
        : shares.length === 0 ? <div className="panel database-message">No active candidate documents have been shared with your account.</div>
          : <div className="space-y-3">
            {shares.map((share) => (
              <article key={share.shareId} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-semibold text-slate-800">{share.documentName}</h2>
                  <p className="mt-1 text-sm text-slate-600">{share.candidateName} · {share.jobTitle}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {share.applicationNumber} · Shared by {share.sharedBy} · {formatDateTime(share.sharedAt)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Access expires {formatDateTime(share.expiresAt)}</p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-500"><FileText size={13} /> {share.fileName}</p>
                </div>
                <a
                  className="btn btn-primary shrink-0"
                  href={`/api/customer/document-shares/${share.shareId}/download`}
                >
                  <Download size={15} /> Download
                </a>
              </article>
            ))}
          </div>}
    </div>
  )
}
