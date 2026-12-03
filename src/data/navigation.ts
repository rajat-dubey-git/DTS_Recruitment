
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
  group: string
}

export const navByRole: Record<Role, NavItem[]> = {
  ADMIN: [
    { group: 'Overview', label: 'Overview', icon: LayoutDashboard, path: '/app/dashboard' },
    { group: 'People', label: 'Customers', icon: Building2, path: '/app/admin/customers' },
    { group: 'People', label: 'Recruiters', icon: Users, path: '/app/admin/recruiters' },
    { group: 'People', label: 'Users', icon: Users, path: '/app/admin/users' },
    { group: 'Recruitment', label: 'Requirements', icon: ClipboardList, path: '/app/admin/requirements' },
    { group: 'Recruitment', label: 'Candidates', icon: Users, path: '/app/admin/candidates' },
    { group: 'Recruitment', label: 'Offer letters', icon: FileCheck2, path: '/app/admin/offers' },
    { group: 'Recruitment', label: 'Recruiting Operations', icon: Users, path: '/app/assigned-requirements' },
    { group: 'Commercial setup', label: 'Agreements', icon: FileText, path: '/app/admin/agreements' },
    { group: 'Commercial setup', label: 'Service Orders', icon: ClipboardList, path: '/app/admin/service-orders' },
    { group: 'Commercial setup', label: 'Rate Cards', icon: CreditCard, path: '/app/admin/rate-cards' },
    { group: 'Catalog', label: 'Job Profiles', icon: BriefcaseBusiness, path: '/app/admin/job-profiles' },
    { group: 'Catalog', label: 'Skills', icon: BriefcaseBusiness, path: '/app/admin/skills' },
    { group: 'Catalog', label: 'Service Types', icon: ClipboardList, path: '/app/admin/service-types' },
    { group: 'Finance', label: 'Create Invoice', icon: FilePlus2, path: '/app/admin/create-invoice' },
    { group: 'Finance', label: 'Invoices', icon: CreditCard, path: '/app/admin/invoices' },
    { group: 'Support', label: 'User Requests', icon: ClipboardList, path: '/app/admin/user-requests' },
  ],

  CUSTOMER: [
    { group: 'Overview', label: 'Overview', icon: LayoutDashboard, path: '/app/dashboard' },
    { group: 'Hiring', label: 'My Requirements', icon: ClipboardList, path: '/app/my-requirements' },
    { group: 'Hiring', label: 'Create Service', icon: FilePlus2, path: '/app/create-service' },
    { group: 'Hiring', label: 'Job Profiles', icon: BriefcaseBusiness, path: '/app/job-profiles' },
    { group: 'Hiring', label: 'Candidates', icon: Users, path: '/app/candidates' },
    { group: 'Hiring', label: 'Interviews', icon: CalendarDays, path: '/app/interviews' },
    { group: 'Hiring', label: 'Shared Documents', icon: FileText, path: '/app/customer/document-shares' },
    { group: 'Commercial', label: 'Agreements', icon: FileText, path: '/app/agreements' },
    { group: 'Commercial', label: 'Invoices', icon: CreditCard, path: '/app/invoices' },
    { group: 'Support', label: 'My Requests', icon: ClipboardList, path: '/app/user-requests' },
  ],

  RECRUITER: [
    { group: 'Overview', label: 'Overview', icon: LayoutDashboard, path: '/app/dashboard' },
    { group: 'Recruitment', label: 'Assigned Requirements', icon: ClipboardList, path: '/app/assigned-requirements' },
    { group: 'Recruitment', label: 'Candidates', icon: Users, path: '/app/recruiter/candidates' },
    { group: 'Recruitment', label: 'Add candidates', icon: UserPlus, path: '/app/recruiter/candidate-intake' },
    { group: 'Recruitment', label: 'Applications', icon: BriefcaseBusiness, path: '/app/recruiter/applications' },
    { group: 'Recruitment', label: 'Interviews', icon: CalendarDays, path: '/app/recruiter/interviews' },
    { group: 'Support', label: 'User Requests', icon: ClipboardList, path: '/app/user-requests' },
  ],

  CANDIDATE: [
    { group: 'Overview', label: 'Overview', icon: LayoutDashboard, path: '/app/dashboard' },
    { group: 'My profile', label: 'Profile', icon: Users, path: '/app/candidate/profile' },
    { group: 'My profile', label: 'Resume', icon: FileText, path: '/app/candidate/resume' },
    { group: 'Opportunities', label: 'Open Requirements', icon: ClipboardList, path: '/app/candidate/requirements' },
    { group: 'Opportunities', label: 'Applications', icon: BriefcaseBusiness, path: '/app/candidate/applications' },
    { group: 'Next steps', label: 'Document Requests', icon: FileText, path: '/app/candidate/document-requests' },
    { group: 'Next steps', label: 'Offer letters', icon: FileCheck2, path: '/app/candidate/offers' },
    { group: 'Support', label: 'Help & Requests', icon: ClipboardList, path: '/app/user-requests' },
  ],
}
