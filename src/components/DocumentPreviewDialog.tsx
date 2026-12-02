import { useEffect, useState } from 'react'
import { Download, ExternalLink, FileText, X } from 'lucide-react'

type DocumentPreviewDialogProps = {
  isOpen: boolean
  title: string
  fileName: string
  url: string | null
  mimeType: string
  onClose: () => void
}

const PREVIEW_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png'])

export default function DocumentPreviewDialog({
  isOpen,
  title,
  fileName,
  url,
  mimeType,
  onClose,
}: DocumentPreviewDialogProps) {
  const [blobUrl, setBlobUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const supportedType = PREVIEW_TYPES.has(mimeType.toLowerCase())

  useEffect(() => {
    if (!isOpen || !url) {
      setBlobUrl('')
      setError('')
      return
    }

    const controller = new AbortController()
    let active = true
    let objectUrl = ''
    setLoading(true)
    setError('')
    setBlobUrl('')
    fetch(url, { credentials: 'include', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          let message = 'Unable to load this document.'
          try {
            const result = await response.json() as { message?: string }
            if (result.message) message = result.message
          } catch {
            // The server may return a non-JSON error response.
          }
          throw new Error(message)
        }
        const blob = await response.blob()
        if (!PREVIEW_TYPES.has(blob.type.toLowerCase()) || blob.type.toLowerCase() !== mimeType.toLowerCase()) {
          throw new Error('This file type cannot be previewed safely.')
        }
        objectUrl = URL.createObjectURL(blob)
        if (active) setBlobUrl(objectUrl)
        else URL.revokeObjectURL(objectUrl)
      })
      .catch((loadError: unknown) => {
        if (active && !(loadError instanceof DOMException && loadError.name === 'AbortError')) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load this document.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [isOpen, mimeType, url])

  if (!isOpen) return null

  const download = () => {
    if (!blobUrl) return
    const anchor = document.createElement('a')
    anchor.href = blobUrl
    anchor.download = fileName
    anchor.click()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="document-preview-title"
        className="flex h-[min(90vh,900px)] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
      >
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="rounded-lg bg-blue-100 p-2 text-blue-700"><FileText size={19} /></span>
            <div className="min-w-0">
              <h2 id="document-preview-title" className="truncate font-semibold text-slate-800">{title}</h2>
              <p className="truncate text-xs text-slate-500">{fileName}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" className="btn btn-outline" onClick={download} disabled={!blobUrl}>
              <Download size={15} /> Download
            </button>
            {blobUrl && (
              <a className="btn btn-outline hidden sm:inline-flex" href={blobUrl} target="_blank" rel="noreferrer">
                <ExternalLink size={15} /> Open
              </a>
            )}
            <button type="button" className="btn btn-outline px-2" onClick={onClose} aria-label="Close preview">
              <X size={17} />
            </button>
          </div>
        </header>
        <div className="min-h-0 flex-1 bg-slate-100 p-2 sm:p-4">
          {loading && <div className="flex h-full items-center justify-center text-sm text-slate-500" role="status">Loading preview…</div>}
          {error && <div className="flex h-full items-center justify-center p-6 text-center text-sm text-rose-700" role="alert">{error}</div>}
          {!loading && !error && !supportedType && (
            <div className="flex h-full items-center justify-center text-sm text-slate-600">Preview is available for PDF, JPG, and PNG files.</div>
          )}
          {!loading && !error && blobUrl && mimeType.toLowerCase() === 'application/pdf' && (
            <iframe title={title} src={blobUrl} className="h-full w-full rounded border border-slate-200 bg-white" />
          )}
          {!loading && !error && blobUrl && mimeType.toLowerCase().startsWith('image/') && (
            <div className="flex h-full items-center justify-center overflow-auto rounded bg-white">
              <img src={blobUrl} alt={title} className="max-h-full max-w-full object-contain" />
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
