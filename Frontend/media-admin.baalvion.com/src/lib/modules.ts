// Work areas from the product blueprint that are not built yet, and which roles will use them.
export interface PlannedModule {
  name: string;
  phase: number;
  roles: string[];
  will: string;
}

const all = ['super_admin', 'operations_head'];

export const PLANNED: PlannedModule[] = [
  { name: 'Brands', phase: 3, roles: [...all, 'brand_partnerships', 'legal_compliance'], will: 'Brand organisations, verification and contacts.' },
  { name: 'Campaigns', phase: 3, roles: [...all, 'brand_partnerships', 'campaign_manager', 'finance_maker'], will: 'Briefs, proposals, contracts and deliverable approvals.' },
  { name: 'Support desk', phase: 4, roles: [...all, 'creator_support', 'creator_manager'], will: 'Tickets with owners and response targets.' },
  { name: 'Copyright and rights', phase: 5, roles: [...all, 'rights_specialist', 'legal_compliance'], will: 'Rights records and claim cases, with human review.' },
  { name: 'Finance and payouts', phase: 6, roles: [...all, 'finance_maker', 'finance_approver'], will: 'Ledger, statements and payouts. Whoever prepares a batch cannot approve it.' },
  { name: 'YouTube network (CMS / MCN)', phase: 7, roles: [...all, 'rights_specialist', 'technology'], will: 'Stays switched off until YouTube grants access.' },
  { name: 'Reports', phase: 8, roles: [...all, 'analyst', 'auditor'], will: 'Figures from real records only.' },
  { name: 'System health', phase: 8, roles: ['super_admin', 'technology'], will: 'Integrations, errors and background jobs.' },
];

export const plannedFor = (role: string) => PLANNED.filter((m) => m.roles.includes(role));
