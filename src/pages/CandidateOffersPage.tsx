import { useCallback, useEffect, useState } from 'react'
import { Check, Download, Eye, X } from 'lucide-react'
import { offerApi } from '../api/offers'
import type { CandidateOffer } from '../api/offers'
import PaginationControls, { useListPagination } from '../components/PaginationControls'
import ConfirmDialog from '../components/ConfirmDialog'
import { useToast } from '../context/ToastContext'
import { formatDate, formatDateTime } from '../utils/dateTime'
import DocumentPreviewDialog from '../components/DocumentPreviewDialog'

function money(value: number | string | null) {
  if (value === null) return 'Not stated'
  const amount = Number(value)
  return Number.isFinite(amount)
    ? amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : 'Not stated'
}

export default function CandidateOffersPage() {
  const [offers, setOffers] = useState<CandidateOffer[]>([])
  const [loading, setLoading] = useState(true)
  const [busyOfferId, setBusyOfferId] = useState<number | null>(null)
  const [customerFilter, setCustomerFilter] = useState('')
  const [previewOffer, setPreviewOffer] = useState<CandidateOffer | null>(null)
  const [pendingResponse, setPendingResponse] = useState<{
    offer: CandidateOffer
    response: 'ACCEPTED' | 'DECLINED'
  } | null>(null)
  const [error, setError] = useState('')
  const showToast = useToast()
  const customerOptions = [...new Set(offers.map((offer) => offer.company_name))].sort((a, b) => a.localeCompare(b))
  const visibleOffers = offers.filter((offer) => !customerFilter || offer.company_name === customerFilter)
  const offerPage = useListPagination(visibleOffers, customerFilter)

  const loadOffers = useCallback(async () => {
    setError('')
    try {
      const result = await offerApi.candidateOffers()
      setOffers(result.offers)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load offers.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void loadOffers() }, [loadOffers])

  const download = async (offer: CandidateOffer) => {
    setBusyOfferId(offer.offer_id)
    setError('')
    try {
      const blob = await offerApi.download(offer.offer_id)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `${offer.offer_reference || `offer-${offer.offer_id}`}.pdf`
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : 'Unable to download the offer.')
    } finally {
      setBusyOfferId(null)
    }
  }

  const respond = async (offer: CandidateOffer, response: 'ACCEPTED' | 'DECLINED') => {
    setBusyOfferId(offer.offer_id)
    setError('')
    try {
      const result = await offerApi.respond(offer.offer_id, response)
      showToast(result.message)
      await loadOffers()
    } catch (responseError) {
      setError(responseError instanceof Error ? responseError.message : 'Unable to respond to the offer.')
    } finally {
      setBusyOfferId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Candidate portal</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-800">My offer letters</h1>
        <p className="mt-1 text-sm text-slate-500">Review, download, and respond to offers sent to your account.</p>
      </div>
      {offers.length > 0 && (
        <label className="form-field max-w-sm">
          <span>Customer</span>
          <select aria-label="Filter offers by customer" value={customerFilter} onChange={(event) => setCustomerFilter(event.target.value)}>
            <option value="">All customers</option>
            {customerOptions.map((customer) => <option key={customer} value={customer}>{customer}</option>)}
          </select>
        </label>
      )}
      {error && <div className="form-error" role="alert">{error}</div>}

      {loading ? <div className="panel database-message" role="status">Loading offers…</div>
        : visibleOffers.length === 0 ? (
          customerFilter ? <div className="panel database-message">No offers match this customer.</div> :
          <div className="panel database-message">No offer letters have been sent to you yet.</div>
        ) : (
          <div className="space-y-4">
            {offerPage.items.map((offer) => (
              <article key={offer.offer_id} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold text-slate-800">{offer.job_title}</h2>
                      <span className={`offer-status ${offer.status.toLowerCase()}`}>{offer.status.replace(/_/g, ' ')}</span>
                    </div>
                    <p className="mt-1 text-sm text-slate-500">{offer.company_name}</p>
                    <p className="mt-2 text-xs text-slate-500">
                      {offer.offer_reference || `Offer ${offer.offer_id}`} · Application {offer.application_number}
                    </p>
                    <dl className="offer-details">
                      <div><dt>Offered CTC</dt><dd>{money(offer.offered_ctc)}</dd></div>
                      <div><dt>Expires</dt><dd>{offer.expires_at ? formatDateTime(offer.expires_at) : 'Not stated'}</dd></div>
                      <div><dt>Proposed joining</dt><dd>{offer.proposed_joining_date ? formatDate(offer.proposed_joining_date) : 'Not stated'}</dd></div>
                    </dl>
                    <p className="offer-amount-note">Amounts are shown as stated in the offer document.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn btn-outline"
                      disabled={busyOfferId !== null}
                      onClick={() => setPreviewOffer(offer)}
                    >
                      <Eye size={15} /> View PDF
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      disabled={busyOfferId !== null}
                      onClick={() => void download(offer)}
                    >
                      <Download size={15} /> Download PDF
                    </button>
                    {offer.status === 'SENT' && (
                      <>
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={busyOfferId !== null}
                          onClick={() => setPendingResponse({ offer, response: 'ACCEPTED' })}
                        >
                          <Check size={15} /> Accept
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline"
                          disabled={busyOfferId !== null}
                          onClick={() => setPendingResponse({ offer, response: 'DECLINED' })}
                        >
                          <X size={15} /> Decline
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            ))}
            <PaginationControls
              page={offerPage.page}
              pageCount={offerPage.pageCount}
              total={offerPage.total}
              onPageChange={offerPage.setPage}
            />
          </div>
        )}
      <DocumentPreviewDialog
        isOpen={previewOffer !== null}
        title={`Offer ${previewOffer?.offer_reference ?? ''}`}
        fileName={`${previewOffer?.offer_reference || `offer-${previewOffer?.offer_id ?? ''}`}.pdf`}
        url={previewOffer ? `/api/candidate/offers/${previewOffer.offer_id}/download` : null}
        mimeType="application/pdf"
        onClose={() => setPreviewOffer(null)}
      />
      <ConfirmDialog
        open={pendingResponse !== null}
        title={pendingResponse?.response === 'ACCEPTED' ? 'Accept this offer?' : 'Decline this offer?'}
        description={pendingResponse
          ? `This will record your ${pendingResponse.response === 'ACCEPTED' ? 'acceptance' : 'decline'} of ${pendingResponse.offer.offer_reference || `offer ${pendingResponse.offer.offer_id}`} for ${pendingResponse.offer.job_title} at ${pendingResponse.offer.company_name}.`
          : ''}
        confirmLabel={pendingResponse?.response === 'ACCEPTED' ? 'Accept offer' : 'Decline offer'}
        tone={pendingResponse?.response === 'DECLINED' ? 'danger' : 'primary'}
        onCancel={() => setPendingResponse(null)}
        onConfirm={() => {
          if (!pendingResponse) return
          const { offer, response } = pendingResponse
          setPendingResponse(null)
          void respond(offer, response)
        }}
      />
    </div>
  )
}
