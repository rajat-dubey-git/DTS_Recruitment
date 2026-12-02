
import {
  LayoutDashboard,
  Users,
  BriefcaseBusiness,
  ClipboardList,
  CalendarDays,
  CreditCard,
  Building2,
  FileText,
  FileCheck2,
  FilePlus2,
  UserPlus,
} from 'lucide-react'

import type { LucideIcon } from 'lucide-react'

export type Role = 'ADMIN' | 'CUSTOMER' | 'RECRUITER' | 'CANDIDATE'

export type NavItem = {
  label: string
  icon: LucideIcon
  path: string
}

export const navByRole: Record<Role, NavItem[]> = {
  ADMIN: [
    { label: 'Overview', icon: LayoutDashboard, path: '/app/dashboard' },
    { label: 'Customers', icon: Building2, path: '/app/admin/customers' },
    { label: 'Recruiters', icon: Users, path: '/app/admin/recruiters' },
    { label: 'Users', icon: Users, path: '/app/admin/users' },
    { label: 'Requirements', icon: ClipboardList, path: '/app/admin/requirements' },
    { label: 'Candidates', icon: Users, path: '/app/admin/candidates' },
    { label: 'Offer letters', icon: FileCheck2, path: '/app/admin/offers' },
    { label: 'Job Profiles', icon: BriefcaseBusiness, path: '/app/admin/job-profiles' },
    { label: 'Skills', icon: BriefcaseBusiness, path: '/app/admin/skills' },
    { label: 'Service Types', icon: ClipboardList, path: '/app/admin/service-types' },
    { label: 'Agreements', icon: FileText, path: '/app/admin/agreements' },
    { label: 'Rate Cards', icon: CreditCard, path: '/app/admin/rate-cards' },
    { label: 'Service Orders', icon: ClipboardList, path: '/app/admin/service-orders' },
    { label: 'Create Invoice', icon: FilePlus2, path: '/app/admin/create-invoice' },
    { label: 'Invoices', icon: CreditCard, path: '/app/admin/invoices' },
    { label: 'User Requests', icon: ClipboardList, path: '/app/admin/user-requests' },
    { label: 'Recruiting Operations', icon: Users, path: '/app/assigned-requirements' },
  ],

  CUSTOMER: [
    { label: 'Overview', icon: LayoutDashboard, path: '/app/dashboard' },
    { label: 'Agreements', icon: FileText, path: '/app/agreements' },
    { label: 'Create Service', icon: FilePlus2, path: '/app/create-service' },
    { label: 'Job Profiles', icon: BriefcaseBusiness, path: '/app/job-profiles' },
    { label: 'My Requirements', icon: ClipboardList, path: '/app/my-requirements' },
    { label: 'Candidates', icon: Users, path: '/app/candidates' },
    { label: 'Shared Documents', icon: FileText, path: '/app/customer/document-shares' },
    { label: 'Interviews', icon: CalendarDays, path: '/app/interviews' },
    { label: 'Invoices', icon: CreditCard, path: '/app/invoices' },
    { label: 'My Requests', icon: ClipboardList, path: '/app/user-requests' },
  ],

  RECRUITER: [
    { label: 'Overview', icon: LayoutDashboard, path: '/app/dashboard' },
    { label: 'Assigned Requirements', icon: ClipboardList, path: '/app/assigned-requirements' },
    { label: 'Candidates', icon: Users, path: '/app/recruiter/candidates' },
    { label: 'Add candidates', icon: UserPlus, path: '/app/recruiter/candidate-intake' },
    { label: 'Applications', icon: BriefcaseBusiness, path: '/app/recruiter/applications' },
    { label: 'Interviews', icon: CalendarDays, path: '/app/recruiter/interviews' },
    { label: 'User Requests', icon: ClipboardList, path: '/app/user-requests' },
  ],

  CANDIDATE: [
    { label: 'Overview', icon: LayoutDashboard, path: '/app/dashboard' },
    { label: 'Profile', icon: Users, path: '/app/candidate/profile' },
    { label: 'Resume', icon: FileText, path: '/app/candidate/resume' },
    { label: 'Open Requirements', icon: ClipboardList, path: '/app/candidate/requirements' },
    { label: 'Applications', icon: BriefcaseBusiness, path: '/app/candidate/applications' },
    { label: 'Document Requests', icon: FileText, path: '/app/candidate/document-requests' },
    { label: 'Offer letters', icon: FileCheck2, path: '/app/candidate/offers' },
    { label: 'Help & Requests', icon: ClipboardList, path: '/app/user-requests' },
  ],
}
