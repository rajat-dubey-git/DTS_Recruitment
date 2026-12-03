import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { workspaceApi } from '../../api/workspace'
import type { AdminInvoice } from '../../api/workspace'
import ConfirmDialog from '../../components/ConfirmDialog'
import AdminInvoiceRegister from './AdminInvoiceRegister'
import { useToast } from '../../context/ToastContext'

export default function AdminInvoicesPage() {
  const [invoices, setInvoices] = useState<AdminInvoice[]>([])
  const [loading, setLoading] = useState(true)
  const [issuingId, setIssuingId] = useState<number | null>(null)
  const [pendingInvoice, setPendingInvoice] = useState<AdminInvoice | null>(null)
  const [error, setError] = useState('')
  const showToast = useToast()

  const loadInvoices = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setInvoices(await workspaceApi.listAdminInvoices())
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load invoices.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadInvoices()
  }, [loadInvoices])

  const issueInvoice = async (invoice: AdminInvoice) => {
    setIssuingId(invoice.invoice_id)
    setError('')
    try {
      const result = await workspaceApi.issueAdminInvoice(invoice.invoice_id)
      showToast(result.message)
      await loadInvoices()
    } catch (issueError) {
      setError(issueError instanceof Error ? issueError.message : 'Unable to issue this invoice.')
    } finally {
      setIssuingId(null)
    }
  }

  return (
    <div className="dashboard invoice-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">FINANCE / BILLING</div>
          <h1>Invoices</h1>
          <p>Review the invoice register, download PDFs, and issue draft invoices to customers.</p>
        </div>
        <button type="button" className="btn btn-outline" onClick={() => void loadInvoices()} disabled={loading}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      {error && <div className="form-error" role="alert">{error}</div>}

      <AdminInvoiceRegister
        invoices={invoices}
        loading={loading}
        issuingId={issuingId}
        onIssue={setPendingInvoice}
      />
      <ConfirmDialog
        open={pendingInvoice !== null}
        title="Issue this invoice?"
        description={pendingInvoice
          ? `Invoice ${pendingInvoice.invoice_number} will be issued to ${pendingInvoice.company_name} and made available in the customer portal.`
          : ''}
        confirmLabel="Issue invoice"
        onCancel={() => setPendingInvoice(null)}
        onConfirm={() => {
          if (!pendingInvoice) return
          const invoice = pendingInvoice
          setPendingInvoice(null)
          void issueInvoice(invoice)
        }}
      />
    </div>
  )
}
