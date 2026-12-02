import { useEffect, useState } from 'react'
import { ArrowLeft, Briefcase, ChevronRight, Download, Eye, FileText, FolderOpen, Users } from 'lucide-react'
import { applicationDocumentsApi } from '../api/applicationDocuments'
import type { CustomerDocumentShare } from '../api/applicationDocuments'
import { formatDateTime } from '../utils/dateTime'
import DocumentPreviewDialog from '../components/DocumentPreviewDialog'

type RequirementGroup = {
  key: string
  requirementNumber: string
  jobTitle: string
  shares: CustomerDocumentShare[]
}

type CandidateGroup = {
  applicationId: number
  candidateName: string
  applicationNumber: string
  shares: CustomerDocumentShare[]
}

export default function CustomerDocumentSharesPage() {
  const [shares, setShares] = useState<CustomerDocumentShare[]>([])
  const [previewShare, setPreviewShare] = useState<CustomerDocumentShare | null>(null)
  const [selectedRequirementKey, setSelectedRequirementKey] = useState<string | null>(null)
  const [selectedApplicationId, setSelectedApplicationId] = useState<number | null>(null)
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

  const requirements = Object.values(shares.reduce<Record<string, RequirementGroup>>((groups, share) => {
    const key = `${share.requirementNumber}:${share.jobTitle}`
    if (!groups[key]) {
      groups[key] = {
        key,
        requirementNumber: share.requirementNumber,
        jobTitle: share.jobTitle,
        shares: [],
      }
    }
    groups[key].shares.push(share)
    return groups
  }, {}))
  const selectedRequirement = requirements.find((requirement) => requirement.key === selectedRequirementKey) ?? null
  const candidatesByApplication = new Map<number, CandidateGroup>()
  for (const share of selectedRequirement?.shares ?? []) {
    let candidate = candidatesByApplication.get(share.applicationId)
    if (!candidate) {
      candidate = {
        applicationId: share.applicationId,
        candidateName: share.candidateName,
        applicationNumber: share.applicationNumber,
        shares: [],
      }
      candidatesByApplication.set(share.applicationId, candidate)
    }
    candidate.shares.push(share)
  }
  const candidates = [...candidatesByApplication.values()]
  const selectedCandidate = candidates.find((candidate) => candidate.applicationId === selectedApplicationId) ?? null

  function showRequirements() {
    setSelectedRequirementKey(null)
    setSelectedApplicationId(null)
  }

  function showCandidates() {
    setSelectedApplicationId(null)
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Customer workspace</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-800">Shared candidate documents</h1>
        <p className="mt-1 text-sm text-slate-500">Browse documents by requirement, then candidate.</p>
      </header>
      {error && <div className="form-error" role="alert">{error}</div>}
      {loading ? <div className="panel database-message" role="status">Loading shared documents…</div>
        : shares.length === 0 ? <div className="panel database-message">No active candidate documents have been shared with your account.</div>
          : (
            <section className="space-y-4">
              {(selectedRequirement || selectedCandidate) && (
                <nav aria-label="Shared document navigation" className="flex flex-wrap items-center gap-2 text-sm">
                  <button type="button" className="font-medium text-blue-700 hover:underline" onClick={showRequirements}>
                    Requirements
                  </button>
                  {selectedRequirement && (
                    <>
                      <ChevronRight size={15} className="text-slate-400" />
                      {selectedCandidate ? (
                        <button type="button" className="font-medium text-blue-700 hover:underline" onClick={showCandidates}>
                          {selectedRequirement.requirementNumber} · {selectedRequirement.jobTitle}
                        </button>
                      ) : (
                        <span className="text-slate-600">{selectedRequirement.requirementNumber} · {selectedRequirement.jobTitle}</span>
                      )}
                    </>
                  )}
                  {selectedCandidate && (
                    <>
                      <ChevronRight size={15} className="text-slate-400" />
                      <span className="text-slate-600">{selectedCandidate.candidateName}</span>
                    </>
                  )}
                </nav>
              )}

              {!selectedRequirement && (
                <>
                  <div>
                    <h2 className="text-lg font-semibold text-slate-800">Requirements</h2>
                    <p className="text-sm text-slate-500">{requirements.length} requirement(s) with shared documents</p>
                  </div>
                  <div className="grid gap-4 lg:grid-cols-2">
                    {requirements.map((requirement) => {
                      const candidateCount = new Set(requirement.shares.map((share) => share.applicationId)).size
                      return (
                        <button
                          key={requirement.key}
                          type="button"
                          className="group flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-blue-300 hover:shadow-md"
                          onClick={() => {
                            setSelectedRequirementKey(requirement.key)
                            setSelectedApplicationId(null)
                          }}
                        >
                          <span className="flex min-w-0 items-start gap-3">
                            <span className="rounded-lg bg-blue-50 p-2.5 text-blue-700"><Briefcase size={19} /></span>
                            <span className="min-w-0">
                              <span className="block text-xs font-semibold uppercase tracking-wide text-blue-700">{requirement.requirementNumber}</span>
                              <span className="mt-1 block font-semibold text-slate-800">{requirement.jobTitle}</span>
                              <span className="mt-2 block text-sm text-slate-500">
                                {candidateCount} candidate(s) · {requirement.shares.length} document(s)
                              </span>
                            </span>
                          </span>
                          <ChevronRight size={19} className="shrink-0 text-slate-400 group-hover:text-blue-700" />
                        </button>
                      )
                    })}
                  </div>
                </>
              )}

              {selectedRequirement && !selectedCandidate && (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold text-slate-800">Candidates</h2>
                      <p className="text-sm text-slate-500">Candidates with documents shared for this requirement</p>
                    </div>
                    <button type="button" className="btn btn-outline shrink-0" onClick={showRequirements}>
                      <ArrowLeft size={15} /> Requirements
                    </button>
                  </div>
                  <div className="grid gap-4 lg:grid-cols-2">
                    {candidates.map((candidate) => (
                      <button
                        key={candidate.applicationId}
                        type="button"
                        className="group flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-blue-300 hover:shadow-md"
                        onClick={() => setSelectedApplicationId(candidate.applicationId)}
                      >
                        <span className="flex min-w-0 items-start gap-3">
                          <span className="rounded-lg bg-violet-50 p-2.5 text-violet-700"><Users size={19} /></span>
                          <span className="min-w-0">
                            <span className="block font-semibold text-slate-800">{candidate.candidateName}</span>
                            <span className="mt-1 block text-sm text-slate-500">{candidate.applicationNumber}</span>
                            <span className="mt-2 block text-sm text-slate-500">{candidate.shares.length} shared document(s)</span>
                          </span>
                        </span>
                        <ChevronRight size={19} className="shrink-0 text-slate-400 group-hover:text-blue-700" />
                      </button>
                    ))}
                  </div>
                </>
              )}

              {selectedCandidate && (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold text-slate-800">{selectedCandidate.candidateName}</h2>
                      <p className="text-sm text-slate-500">{selectedCandidate.applicationNumber} · {selectedRequirement?.jobTitle}</p>
                    </div>
                    <button type="button" className="btn btn-outline shrink-0" onClick={showCandidates}>
                      <ArrowLeft size={15} /> Candidates
                    </button>
                  </div>
                  <div className="grid gap-4 lg:grid-cols-2">
                    {selectedCandidate.shares.map((share) => (
                      <article key={share.shareId} className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div className="flex items-start gap-3">
                          <span className="rounded-lg bg-blue-50 p-2.5 text-blue-700"><FolderOpen size={19} /></span>
                          <div className="min-w-0">
                            <h3 className="font-semibold text-slate-800">{share.documentName}</h3>
                            <p className="mt-1 truncate text-sm text-slate-500">{share.fileName}</p>
                            <p className="mt-2 text-xs text-slate-500">
                              Shared by {share.sharedBy} · {formatDateTime(share.sharedAt)}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">Access expires {formatDateTime(share.expiresAt)}</p>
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
                  </div>
                </>
              )}
            </section>
          )}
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
