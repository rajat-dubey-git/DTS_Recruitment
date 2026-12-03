// import { Navigate, Route, Routes } from 'react-router-dom'
// import AppLayout from './layouts/AppLayout'
// import AcceptInvitationPage from './pages/AcceptInvitationPage'
// import ComingSoonPage from './pages/ComingSoonPage'
// import LandingPage from './pages/LandingPage'
// import LoginPage from './pages/LoginPage'
// import OperationalDashboardPage from './pages/OperationalDashboardPage'
// import AdminWorkspacePage from './pages/admin/AdminWorkspacePage'
// import AdminAgreementReviewPage from './pages/admin/AdminAgreementReviewPage'
// import CustomerAgreementsPage from './pages/CustomerAgreementsPage'
// import RecruiterWorkspacePage from './pages/RecruiterWorkspacePage'
// import CustomerCandidatesPage from './pages/CustomerCandidatesPage'
// import RequirementIntakePage from './pages/RequirementIntakePage'
// import AdminRoute from './routes/AdminRoute'
// import ProtectedRoute from './routes/ProtectedRoute'
// import CustomerRoute from './routes/CustomerRoute'

// export default function App() {
//   return (
//     <Routes>
//       <Route path="/" element={<LandingPage />} />
//       <Route path="/login" element={<LoginPage />} />
//       <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
//       <Route path="/requirement-form/:token" element={<RequirementIntakePage />} />

//       <Route element={<ProtectedRoute />}>
//         <Route element={<AppLayout />}>
//           <Route path="/app" element={<Navigate to="/app/dashboard" replace />} />
//           <Route path="/app/dashboard" element={<OperationalDashboardPage />} />

//           <Route element={<AdminRoute />}>
//             <Route path="/app/admin" element={<Navigate to="/app/admin/customers" replace />} />
//             <Route path="/app/admin/:module" element={<AdminWorkspacePage />} />
//             <Route path="/app/admin/agreements/:agreementId/review" element={<AdminAgreementReviewPage />} />
//           </Route>

//           <Route element={<CustomerRoute />}>
//             <Route path="/app/agreements" element={<CustomerAgreementsPage />} />
//             <Route path="/app/candidates" element={<CustomerCandidatesPage />} />
//             <Route path="/app/job-profiles" element={<CustomerJobProfilesPage />} />
//             <Route path="/app/my-requirements" element={<CustomerRequirementsPage />} />
//             <Route path="/app/recruiters" element={<CustomerRecruitersPage />} />
//             <Route path="/app/invoices" element={<CustomerInvoicesPage />} />
//           </Route>

//           <Route path="/app/assigned-requirements" element={<RecruiterWorkspacePage />} />

//           <Route path="/app/:section" element={<ComingSoonPage />} />
//         </Route>
//       </Route>

//       <Route path="*" element={<Navigate to="/" replace />} />
//     </Routes>
//   )
// }

import { Component, lazy, Suspense } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './layouts/AppLayout'
import CandidateRoute from './routes/CandidateRoute'
import { useAuth } from './context/AuthContext'
import AdminRoute from './routes/AdminRoute'
import ProtectedRoute from './routes/ProtectedRoute'
import CustomerRoute from './routes/CustomerRoute'
import RecruiterRoute from './routes/RecruiterRoute'

const AcceptInvitationPage = lazy(() => import('./pages/AcceptInvitationPage'))
const ComingSoonPage = lazy(() => import('./pages/ComingSoonPage'))
const LandingPage = lazy(() => import('./pages/LandingPage'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const OperationalDashboardPage = lazy(() => import('./pages/OperationalDashboardPage'))
const AdminWorkspacePage = lazy(() => import('./pages/admin/AdminWorkspacePage'))
const AdminAgreementReviewPage = lazy(() => import('./pages/admin/AdminAgreementReviewPage'))
const AdminCandidatesPage = lazy(() => import('./pages/admin/AdminCandidatesPage'))
const AdminCreateInvoicePage = lazy(() => import('./pages/admin/AdminCreateInvoicePage'))
const AdminInvoicesPage = lazy(() => import('./pages/admin/AdminInvoicesPage'))
const AdminOffersPage = lazy(() => import('./pages/admin/AdminOffersPage'))
const CustomerAgreementsPage = lazy(() => import('./pages/CustomerAgreementsPage'))
const RecruiterWorkspacePage = lazy(() => import('./pages/RecruiterWorkspacePage'))
const RecruiterRequirementDetailsPage = lazy(() => import('./pages/RecruiterRequirementDetailsPage'))
const RecruiterCandidatesPage = lazy(() => import('./pages/RecruiterCandidatesPage'))
const RecruiterCandidateIntakePage = lazy(() => import('./pages/RecruiterCandidateIntakePage'))
const RecruiterApplicationsPage = lazy(() => import('./pages/RecruiterApplicationsPage'))
const RecruiterInterviewsPage = lazy(() => import('./pages/RecruiterInterviewsPage'))
const CustomerCandidatesPage = lazy(() => import('./pages/CustomerCandidatesPage'))
const CustomerJobProfilesPage = lazy(() => import('./pages/CustomerJobProfilesPage'))
const CustomerRequirementsPage = lazy(() => import('./pages/CustomerRequirementsPage'))
const CustomerRequirementDetailPage = lazy(() => import('./pages/CustomerRequirementDetailPage'))
const CustomerRecruitersPage = lazy(() => import('./pages/CustomerRecruitersPage'))
const CustomerInterviewsPage = lazy(() => import('./pages/CustomerInterviewsPage'))
const CustomerInvoicesPage = lazy(() => import('./pages/CustomerInvoicesPage'))
const CandidateDashboardPage = lazy(() => import('./pages/CandidateDashboardPage'))
const CandidateResumePage = lazy(() => import('./pages/CandidateResumePage'))
const CandidateProfilePage = lazy(() => import('./pages/CandidateProfilePage'))
const CandidateApplicationsPage = lazy(() => import('./pages/CandidateApplicationsPage'))
const CandidateOffersPage = lazy(() => import('./pages/CandidateOffersPage'))
const FirstLoginPasswordPage = lazy(() => import('./pages/FirstLoginPasswordPage'))
const CandidateDocumentRequestsPage = lazy(() => import('./pages/CandidateDocumentRequestsPage'))
const CustomerDocumentSharesPage = lazy(() => import('./pages/CustomerDocumentSharesPage'))
const CandidateRequirementsPage = lazy(() => import('./pages/CandidateRequirementsPage'))
const RequirementIntakePage = lazy(() => import('./pages/RequirementIntakePage'))
const UserRequestsPage = lazy(() => import('./pages/UserRequestsPage'))

class RouteErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application page failed to render:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 p-6 text-center">
          <h1 className="text-xl font-semibold text-slate-800">This page couldn’t load</h1>
          <p className="max-w-md text-sm text-slate-600">Check your connection, then reload the application to try again.</p>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            Reload application
          </button>
        </main>
      )
    }
    return this.props.children
  }
}

function PageLoadingFallback() {
  return (
    <div className="flex min-h-48 items-center justify-center text-sm text-slate-500" role="status">
      Loading page…
    </div>
  )
}

function RoleDashboardPage() {
  const { user } = useAuth()
  return user?.role === 'CANDIDATE' ? <CandidateDashboardPage /> : <OperationalDashboardPage />
}

export default function App() {
  return (
    <RouteErrorBoundary>
      <Suspense fallback={<PageLoadingFallback />}>
        <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/first-login" element={<FirstLoginPasswordPage />} />
        <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
        <Route path="/requirement-form/:token" element={<RequirementIntakePage />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/app" element={<Navigate to="/app/dashboard" replace />} />
            <Route path="/app/dashboard" element={<RoleDashboardPage />} />
            <Route path="/app/user-requests" element={<UserRequestsPage />} />

            <Route element={<AdminRoute />}>
              <Route path="/app/admin" element={<Navigate to="/app/admin/customers" replace />} />
              <Route path="/app/admin/candidates" element={<AdminCandidatesPage />} />
              <Route path="/app/admin/create-invoice" element={<AdminCreateInvoicePage />} />
              <Route path="/app/admin/invoices" element={<AdminInvoicesPage />} />
              <Route path="/app/admin/offers" element={<AdminOffersPage />} />
              <Route path="/app/admin/user-requests" element={<UserRequestsPage />} />
              <Route path="/app/admin/:module" element={<AdminWorkspacePage />} />
              <Route path="/app/admin/agreements/:agreementId/review" element={<AdminAgreementReviewPage />} />
            </Route>

            <Route element={<CustomerRoute />}>
              <Route path="/app/agreements" element={<CustomerAgreementsPage mode="agreements" />} />
              <Route path="/app/agreements/:agreementId" element={<CustomerAgreementsPage mode="agreements" />} />
              <Route path="/app/create-service" element={<CustomerAgreementsPage mode="create-service" />} />
              <Route path="/app/candidates" element={<CustomerCandidatesPage />} />
              <Route path="/app/customer/document-shares" element={<CustomerDocumentSharesPage />} />
              <Route path="/app/job-profiles" element={<CustomerJobProfilesPage />} />
              <Route path="/app/my-requirements" element={<CustomerRequirementsPage />} />
              <Route path="/app/my-requirements/request/:intakeId" element={<CustomerRequirementDetailPage />} />
              <Route path="/app/my-requirements/:requirementId" element={<CustomerRequirementDetailPage />} />
              <Route path="/app/recruiters" element={<CustomerRecruitersPage />} />
              <Route path="/app/interviews" element={<CustomerInterviewsPage />} />
              <Route path="/app/invoices" element={<CustomerInvoicesPage />} />
            </Route>

            <Route element={<RecruiterRoute />}>
              <Route path="/app/assigned-requirements" element={<RecruiterWorkspacePage />} />
              <Route path="/app/recruiter/requirements/:requirementId" element={<RecruiterRequirementDetailsPage />} />
              <Route path="/app/recruiter/candidate-intake" element={<RecruiterCandidateIntakePage />} />
              <Route path="/app/recruiter/candidates" element={<RecruiterCandidatesPage />} />
              <Route path="/app/recruiter/applications" element={<RecruiterApplicationsPage />} />
              <Route path="/app/recruiter/interviews" element={<RecruiterInterviewsPage />} />
            </Route>
            <Route element={<CandidateRoute />}>
              <Route path="/app/candidate/profile" element={<CandidateProfilePage />} />
              <Route path="/app/candidate/resume" element={<CandidateResumePage />} />
              <Route path="/app/candidate/requirements" element={<CandidateRequirementsPage />} />
              <Route path="/app/candidate/applications" element={<CandidateApplicationsPage />} />
              <Route path="/app/candidate/document-requests" element={<CandidateDocumentRequestsPage />} />
              <Route path="/app/candidate/offers" element={<CandidateOffersPage />} />
            </Route>

            <Route path="/app/:section" element={<ComingSoonPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </RouteErrorBoundary>
  )
}
