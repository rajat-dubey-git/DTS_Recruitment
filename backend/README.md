
# DTS Recruitment & Staffing Platform

A recruitment and staffing management platform for managing customers, users, job profiles, hiring requirements, candidate pipelines, interviews, placements and commercial operations.

## Technology Stack

### Frontend
- React 18
- TypeScript
- Vite
- React Router
- Tailwind CSS
- Axios
- React Hook Form
- Zod

### Backend
- Node.js
- Express
- MySQL2
- JWT
- bcrypt
- HttpOnly cookie-based authentication

### Database
- MySQL 8.0.16+
- InnoDB
- UTF-8 (`utf8mb4`)

## Project Structure

```text
DTS-Recruitment/
├── backend/
├── src/
├── database command and value.txt
├── database_additive_migration.sql
├── README.md
└── INSTRUCTIONS.md
```

## Prerequisites

- Node.js 20+
- npm
- MySQL 8.0.16+
- Git

## Local Setup

### 1. Clone the repository

```bash
git clone <your-repository-url>
cd DTS-Recruitment
```

### 2. Configure MySQL

Create and configure the `dts_recruitment` database using the approved SQL setup.

Do not rerun the complete database seed script against an existing database.

### 3. Configure the backend

```bash
cd backend
npm install
```

Copy `.env.example` to `.env` and configure the database connection, JWT secret and administrator bootstrap credentials.

### 4. Initialize the administrator

```bash
npm run create-admin
```

### 5. Start the backend

```bash
npm run dev
```

The API runs at:

```text
http://127.0.0.1:3000
```

### 6. Start the frontend

Open a second terminal:

```bash
npm install
npm run dev
```

Open the Vite URL displayed in the terminal.

## Authentication

The application uses backend-managed authentication.

- Passwords are hashed using bcrypt.
- 15-minute JWT access tokens and rotating refresh tokens are stored in HttpOnly cookies.
- Refresh-token hashes, session expiry/revocation timestamps, last activity, IP address, and user agent are stored in `user_sessions`; raw cookie tokens are never stored.
- A session expires 7 days after sign-in. Signing out revokes it immediately.
- The backend validates user status and role.
- Passwords and password hashes must never be exposed to the frontend.

Recruiter and customer-contact invitations use one-time setup links. Configure SMTP to deliver links; development can display links for manual sharing if SMTP is absent. Production refuses email-link creation without SMTP. Password reset and OTP authentication are not implemented.

## API

Current authentication endpoints:

- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `GET /api/auth/me`

Role-scoped dashboard analytics:

- `GET /api/dashboard/analytics` (requires an active authenticated user; data scope is derived from the user's ADMIN, CUSTOMER, RECRUITER, or CANDIDATE role)

Admin endpoints (all require an active ADMIN session):

- `GET /api/admin/dashboard`
- `GET /api/admin/customers`
- `GET /api/admin/customer-addresses`
- `GET /api/admin/customer-contacts`
- `GET /api/admin/recruiters`
- `GET /api/admin/users`
- `DELETE /api/admin/users/:userId`
- `GET /api/admin/invoices`
- `GET /api/admin/invoices/eligible-selections`
- `POST /api/admin/invoices`
- `POST /api/admin/invoices/:invoiceId/issue`
- `GET /api/admin/skills`
- `GET /api/admin/service-types`
- `GET /api/admin/job-profiles`
- `GET /api/admin/agreements`
- `GET /api/admin/rate-cards`
- `GET /api/admin/service-orders`
- `GET /api/admin/requirements`
- `GET /api/admin/requirements/options`
- `GET /api/admin/requirements/:requirementId/assignment-options`
- `POST /api/admin/requirements/:requirementId/assign`
- `POST /api/admin/requirements`
- `GET /api/admin/requirement-intakes`
- `POST /api/admin/customers/:customerId/requirement-intakes`
- `POST /api/admin/requirement-intakes/:intakeId/convert`
- `POST /api/admin/service-orders/:serviceOrderId/approve`
- `POST /api/admin/users/invitations`
- `POST /api/auth/invitations/accept` (public, rate-limited, one-time token)
- `GET /api/public/requirement-intakes/:token` and `POST` (public, rate-limited, expiring one-time form)

Allowlisted create endpoints are available for customers, skills, service types, job profiles, agreements, rate cards and service orders. Admins can create requirements against approved/in-progress service orders; requirements open immediately and are available to recruiters after assignment. Customer agreement requests may add job profiles to the shared catalog. Primary record lists across the admin, customer, recruiter and candidate workspaces show at most 10 records per page. List endpoints accept `limit`, `offset` and `search`. Responses contain only fields needed by these modules. Arbitrary database-table read/write endpoints were removed.

Recruiter endpoints (require an active RECRUITER or ADMIN session):

- `GET /api/recruiter/requirements`
- `GET /api/recruiter/requirements/:requirementId` (full assigned-requirement details)
- `GET /api/recruiter/requirements/:requirementId/submissions`
- `GET /api/recruiter/candidates?requirementId=...` and `GET /api/recruiter/candidates/:candidateId?requirementId=...` (require an assigned requirement for recruiters)
- `GET /api/recruiter/candidates/:candidateId/resume` (requires an authorized assignment; recruiter-added resumes may be pending scan status)
- `POST /api/recruiter/candidates/bulk` (up to 10 candidate profiles and PDF resumes per request)
- `POST /api/recruiter/submissions` (requires explicit candidate-consent confirmation)
- `GET /api/recruiter/applications`
- `PATCH /api/recruiter/applications/:applicationId/status`
- `GET /api/recruiter/interviews`
- `POST /api/recruiter/interviews`
- `PATCH /api/recruiter/interviews/:interviewId/status`
- `POST /api/recruiter/resume-shares`
- `GET` and `POST /api/recruiter/applications/:applicationId/document-requests`
- `GET /api/recruiter/applications/:applicationId/document-requests/:requestId`
- `GET /api/recruiter/applications/:applicationId/documents/:fileId/download`
- `PATCH /api/recruiter/applications/:applicationId/documents/:fileId/review`
- `POST /api/recruiter/applications/:applicationId/document-requests/:requestId/share`

Customer endpoints (require an active CUSTOMER session and are scoped to that account):

- `GET` and `POST /api/customer/requirements`
- `GET /api/customer/job-profiles`
- `GET /api/customer/recruiters`
- `GET /api/customer/interviews`
- `GET /api/customer/invoices` (issued invoices only)
- `GET /api/customer/invoices/:invoiceId/download`
- `GET /api/customer/candidates`
- `POST /api/customer/candidates/:shareId/decision`

An application moved to `SELECTED` creates a selection and pending placement. Admins manually enter invoice number, amount, tax and dates from approved terms; invoices stay in draft until explicitly issued. Automatic fee calculation and automatic number generation are not implemented.

Candidate endpoints (require an active CANDIDATE session):

- `GET /api/candidate/dashboard`
- `GET` and `PUT /api/candidate/profile`
- `GET` and `PUT /api/candidate/skills`
- `PUT /api/candidate/education` and `PUT /api/candidate/experience`
- `GET /api/candidate/requirements` and `POST /api/candidate/requirements/:requirementId/apply`
- `GET /api/candidate/applications`, `GET /api/candidate/applications/:applicationId/timeline`, and `POST /api/candidate/applications/:applicationId/withdraw`
- `GET` and `POST /api/candidate/resume`, plus `GET /api/candidate/resume/download`
- `GET /api/candidate/document-requests` and `/api/candidate/document-requests/:requestId`
- `POST /api/candidate/document-requests/:requestId/items/:itemId/file`
- `POST /api/candidate/document-requests/:requestId/submit`

Customer document-share endpoints (require an active CUSTOMER session scoped to the recipient contact):

- `GET /api/customer/document-shares`
- `GET /api/customer/document-shares/:shareId/download`

Admin candidate review endpoints (require an active ADMIN session):

- `GET /api/admin/candidates` and `GET /api/admin/candidates/:candidateId`
- `GET /api/admin/candidates/:candidateId/documents/:documentId/download`
- `PATCH /api/admin/candidates/:candidateId/documents/:documentId/review`

Creating a CANDIDATE invitation through `POST /api/admin/users/invitations` also creates or links the corresponding `candidates` record inside the same database transaction. Candidate invitations require a valid mobile number. Existing candidate accounts and legacy profiles are reconciled by the backend using the existing unique email and `user_id` relationships; no schema change is required. If a legacy candidate account has no profile and no valid mobile number, update the account's mobile number from **Admin → Users** before the candidate retries dashboard access.

Candidate resumes, requested application documents, and generated agreement/invoice PDFs use the shared `PRIVATE_FILE_STORAGE_PATH` root. For local development, set it to the repository's `DTS_Private_Storage` directory; application documents are organized under `candidates/<candidateId>/applications/<applicationId>/documents` and are never served from the public frontend. Generated invoice PDFs are saved under the root's `invoice` directory. Candidate portal uploads remain pending until an administrator attests to external verification and malware scanning. Recruiter-added resumes can be shared after explicit candidate consent without admin review; they remain marked pending and are not malware-scanned by the application. Customers see a warning before opening those resumes. Upload only files that are trusted and authorized to share.

Run `npm test` for the focused candidate-account-linking tests, `npm run check` for backend syntax validation, and `npm run build` at the repository root for the frontend type-check/build.
