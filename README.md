# DTS Recruitment & Staffing Platform

A full-stack recruitment and staffing management system for coordinating customers, requirements, recruiters, candidates, agreements, interviews, placements, and invoices.

> This project is under active development and is not production-ready. Review security, privacy, legal terms, infrastructure, and deployment controls before real-world use.

## Overview

The platform provides role-based workspaces for administrators, customer contacts, recruiters, and candidates.

### Key capabilities

- Customer, service order, requirement, agreement, and job-profile management
- Recruiter assignment and candidate sourcing workflows
- Candidate profiles, resumes, applications, education, and work history
- Customer requirement intake and candidate screening decisions
- Interview scheduling and outcome tracking
- Typed-name electronic agreement signing and generated PDF records
- Placement selection and manual placement-invoice workflows
- Role-based authentication with bcrypt password hashing and secure cookies
- Private server-side storage for resumes and generated documents
- Invitation, password setup, notification, and SMTP email workflows

## Technology

| Layer | Technology |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS |
| Backend | Node.js, Express |
| Database | MySQL 8.0.16+ |
| Authentication | JWT, HttpOnly cookies, bcrypt |
| Document storage | Server-side private filesystem storage |
| PDF generation | PDFKit |

## Project structure

```text
.
├── src/                    # React frontend
├── backend/
│   ├── src/                # Express API
│   ├── scripts/            # Database/admin utilities
│   └── test/               # Backend tests
├── database migrations     # Additive database scripts
└── README.md
```

## Prerequisites

- Node.js 20 or later
- npm
- MySQL 8.0.16 or later
- SMTP server for invitation and notification emails

## Local setup

### 1. Install dependencies

From the project root:

```powershell
npm install
cd backend
npm install
cd ..
```

### 2. Create the database

Create a new MySQL database and apply the repository's setup and migration scripts using a MySQL administrator account. Back up an existing database before applying migrations.

Do not apply a fresh database seed or destructive setup script to an existing database.

### 3. Configure the backend

Copy the example environment file:

```powershell
cd backend
Copy-Item .env.example .env
```

Set the following values in `backend/.env`:

- MySQL host, port, database name, and application account credentials
- A random JWT access secret of at least 32 bytes
- An initial administrator email and strong initial password
- SMTP host, port, credentials, security mode, and sender address
- An absolute private path for resumes and generated documents

Never commit `backend/.env`, real passwords, API keys, customer data, candidate documents, or generated agreements.

### 4. Create the administrator

```powershell
npm run create-admin
```

### 5. Start the application

Start the API:

```powershell
npm run dev
```

In a second terminal, start the frontend:

```powershell
npm install
npm run dev
```

Open the local URL printed by Vite.

## Validation

Run from the project root:

```powershell
npm run build
```

Run backend checks:

```powershell
cd backend
npm run check
npm test
```

## Security and privacy

- Use least-privilege database credentials.
- Keep passwords and secrets only in the environment.
- Store resumes and agreement documents outside the public web root.
- Candidate portal uploads require administrator review and an external malware scan.
- Recruiter-added resumes require candidate consent and must be treated as unscanned.
- Password-reset, OTP, malware scanning, and all compliance workflows must be explicitly implemented and tested before production use.
- Agreement templates contain or may contain placeholder legal terms and require legal/commercial approval.

## API documentation

The backend README provides additional endpoint and development details:

- [Backend documentation](backend/README.md)

## Limitations

- No automatic placement-fee, tax, requirement-number, agreement-number, or invoice-number calculation is guaranteed.
- No built-in malware scanner.
- No SMS or email OTP login workflow.
- No claim of legal validity or regulatory compliance.
- Setup and workflow behavior may change while the project is under development.
