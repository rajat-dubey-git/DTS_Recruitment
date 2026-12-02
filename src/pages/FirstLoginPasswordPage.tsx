import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useAuth } from '../context/AuthContext'

const schema = z.object({
  password: z.string().min(1, 'Enter a new password.'),
  confirmPassword: z.string().min(1, 'Confirm your new password.'),
}).superRefine(({ password, confirmPassword }, context) => {
  if (password.length < 8
    || !/[A-Z]/.test(password)
    || !/[a-z]/.test(password)
    || !/[0-9]/.test(password)
    || !/[^A-Za-z0-9]/.test(password)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['password'],
      message: 'Use at least 8 characters with uppercase, lowercase, a number, and a symbol.',
    })
  }
  if (password !== confirmPassword) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['confirmPassword'],
      message: 'The passwords do not match.',
    })
  }
})

type FormValues = z.infer<typeof schema>

export default function FirstLoginPasswordPage() {
  const { user, isLoading, completeFirstLoginPasswordChange } = useAuth()
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  if (isLoading) return <div role="status" className="page-loading">Checking your session…</div>
  if (!user) return <Navigate to="/login" replace />
  if (!user.mustChangePassword) return <Navigate to="/app/dashboard" replace />

  const submit = async ({ password, confirmPassword }: FormValues) => {
    setError('')
    try {
      await completeFirstLoginPasswordChange(password, confirmPassword)
      navigate('/app/dashboard', { replace: true })
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to update your password.')
    }
  }

  return (
    <main className="login-page">
      <section className="login-right">
        <div className="login-form-wrap">
          <div className="eyebrow">SECURE YOUR ACCOUNT</div>
          <h1>Create new password</h1>
          <p className="form-intro">Choose a password before continuing to your candidate workspace.</p>
          <form onSubmit={handleSubmit(submit)} noValidate>
            <label htmlFor="new-password">New password</label>
            <input id="new-password" type="password" autoComplete="new-password" {...register('password')} />
            {errors.password && <small className="field-error">{errors.password.message}</small>}

            <label htmlFor="confirm-new-password" className="mt-4 block">Confirm new password</label>
            <input id="confirm-new-password" type="password" autoComplete="new-password" {...register('confirmPassword')} />
            {errors.confirmPassword && <small className="field-error">{errors.confirmPassword.message}</small>}
            <p className="mt-2 text-xs text-slate-500">The new password cannot be your mobile number.</p>
            {error && <div className="form-error" role="alert">{error}</div>}
            <button className="btn btn-primary submit-btn" disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : 'Create new password'}
            </button>
          </form>
        </div>
      </section>
    </main>
  )
}
