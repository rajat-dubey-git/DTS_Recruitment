import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AlertCircle, CheckCircle2, X } from 'lucide-react'

export type ToastKind = 'success' | 'error'

type Toast = {
  id: number
  kind: ToastKind
  message: string
}

type ShowToast = (message: string, kind?: ToastKind) => void

const ToastContext = createContext<ShowToast | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null)
  const timer = useRef<number | null>(null)

  const dismiss = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    setToast(null)
  }, [])

  const showToast = useCallback<ShowToast>((message, kind = 'success') => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    setToast({ id: Date.now(), kind, message })
    timer.current = window.setTimeout(() => setToast(null), 6000)
  }, [])

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
  }, [])

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <div className="app-toast-viewport" aria-live="polite" aria-atomic="true">
        {toast && (
          <div
            key={toast.id}
            className={`app-toast app-toast-${toast.kind}`}
            role={toast.kind === 'error' ? 'alert' : 'status'}
          >
            {toast.kind === 'success' ? <CheckCircle2 size={19} /> : <AlertCircle size={19} />}
            <span>{toast.message}</span>
            <button type="button" onClick={dismiss} aria-label="Dismiss notification">
              <X size={17} />
            </button>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const showToast = useContext(ToastContext)
  if (!showToast) throw new Error('useToast must be used inside ToastProvider.')
  return showToast
}
