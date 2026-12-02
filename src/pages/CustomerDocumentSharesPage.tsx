import { useEffect, useState } from 'react'
import { Download, Eye, FileText } from 'lucide-react'
import { applicationDocumentsApi } from '../api/applicationDocuments'
import type { CustomerDocumentShare } from '../api/applicationDocuments'
import { formatDateTime } from '../utils/dateTime'
import DocumentPreviewDialog from '../components/DocumentPreviewDialog'

export default function CustomerDocumentSharesPage() {
  const [shares, setShares] = useState<CustomerDocumentShare[]>([])
  const [previewShare, setPreviewShare] = useState<CustomerDocumentShare | null>(null)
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
          : <div className="grid gap-4 lg:grid-cols-2">
            {shares.map((share) => (
              <article key={share.shareId} className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-start gap-3">
                  <span className="rounded-lg bg-blue-50 p-2.5 text-blue-700"><FileText size={19} /></span>
                  <div className="min-w-0">
                    <h2 className="font-semibold text-slate-800">{share.documentName}</h2>
                    <p className="mt-1 text-sm text-slate-600">{share.candidateName} · {share.jobTitle}</p>
                    <p className="mt-2 text-xs text-slate-500">
                      {share.applicationNumber} · Shared by {share.sharedBy} · {formatDateTime(share.sharedAt)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">Access expires {formatDateTime(share.expiresAt)}</p>
                    <p className="mt-2 truncate text-xs text-slate-500">{share.fileName}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  <button type="button" className="btn btn-primary" onClick={() => setPreviewShare(share)}>
                    <Eye size={15} /> View document
                  </button>
                  <a className="btn btn-outline" href={`/api/customer/document-shares/${share.shareId}/download`}>
                    <Download size={15} /> Download
                  </a>
                </div>
              </article>
            ))}
          </div>}
      <DocumentPreviewDialog
        isOpen={previewShare !== null}
        title={previewShare?.documentName ?? 'Shared document'}
        fileName={previewShare?.fileName ?? ''}
        url={previewShare ? `/api/customer/document-shares/${previewShare.shareId}/download` : null}
        mimeType={previewShare?.mimeType ?? ''}
        onClose={() => setPreviewShare(null)}
      />
    </div>
  )
}
