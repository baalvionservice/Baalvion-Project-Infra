import type { IconName } from '@/app/ui/icons';
import type { Me } from './api';

export type View =
  | 'overview' | 'inbox' | 'creators' | 'brands' | 'briefs' | 'support' | 'outbox' | 'contracts' | 'rights' | 'network'
  | 'finance' | 'reports' | 'documents' | 'security' | 'privacy' | 'referrals' | 'retention' | 'team' | 'audit';

/** A record to open when a screen is reached from search. */
export interface Focus {
  q: string;
  id: number;
}

export interface Screen {
  view: View;
  label: string;
  icon: IconName;
  group: string;
  show: (can: (permission: string) => boolean, me: Me) => boolean;
}

const needs = (permission: string): Screen['show'] => (can) => can(permission);

export const SCREENS: Screen[] = [
  { view: 'overview', label: 'Overview', icon: 'home', group: 'Home', show: () => true },
  { view: 'inbox', label: 'Applications', icon: 'inbox', group: 'Pipeline', show: (_, me) => me.permissions.some((p) => p.startsWith('enquiry.')) },
  { view: 'creators', label: 'Creators', icon: 'users', group: 'Pipeline', show: needs('creator.read') },
  { view: 'brands', label: 'Brands', icon: 'building', group: 'Pipeline', show: needs('brand.read') },
  { view: 'briefs', label: 'Campaign briefs', icon: 'megaphone', group: 'Pipeline', show: needs('brief.read') },
  { view: 'support', label: 'Support desk', icon: 'support', group: 'Operations', show: needs('ticket.read') },
  { view: 'contracts', label: 'Contracts', icon: 'file', group: 'Operations', show: needs('contract.read') },
  { view: 'rights', label: 'Copyright', icon: 'shield', group: 'Operations', show: needs('rights.read') },
  { view: 'network', label: 'Channel network', icon: 'network', group: 'Operations', show: needs('network.read') },
  { view: 'documents', label: 'Documents', icon: 'folder', group: 'Operations', show: needs('documents.read') },
  { view: 'finance', label: 'Finance and payouts', icon: 'wallet', group: 'Money', show: needs('finance.read') },
  { view: 'reports', label: 'Reports and system', icon: 'chart', group: 'Insight', show: (can) => can('report.read') || can('health.read') },
  { view: 'referrals', label: 'Referrals', icon: 'gift', group: 'Insight', show: needs('creator.read') },
  { view: 'outbox', label: 'Email notices', icon: 'mail', group: 'Insight', show: needs('outbox.read') },
  { view: 'team', label: 'Team and roles', icon: 'team', group: 'Administration', show: needs('staff.manage') },
  { view: 'audit', label: 'Audit log', icon: 'activity', group: 'Administration', show: needs('audit.read') },
  { view: 'privacy', label: 'Privacy requests', icon: 'lock', group: 'Administration', show: needs('privacy.manage') },
  { view: 'retention', label: 'Data retention', icon: 'clock', group: 'Administration', show: needs('staff.manage') },
  { view: 'security', label: 'My security', icon: 'key', group: 'Administration', show: () => true },
];

export interface Queue {
  permission: string;
  label: string;
  path: string;
  view: View;
}

/** Work waiting for a person. Each total is the server's own count for that filter. */
export const QUEUES: Queue[] = [
  { permission: 'enquiry.membership.read', label: 'Membership applications', path: '/brand-bff/enquiries?type=membership&status=new', view: 'inbox' },
  { permission: 'enquiry.service.read', label: 'Service requests', path: '/brand-bff/enquiries?type=service&status=new', view: 'inbox' },
  { permission: 'enquiry.contact.read', label: 'New messages', path: '/brand-bff/enquiries?type=contact&status=new', view: 'inbox' },
  { permission: 'creator.read', label: 'Creators to review', path: '/brand-bff/media-creators?status=applied', view: 'creators' },
  { permission: 'brand.read', label: 'Brands to verify', path: 'brands?status=pending', view: 'brands' },
  { permission: 'brief.read', label: 'Briefs to review', path: 'briefs?status=submitted', view: 'briefs' },
  { permission: 'ticket.read', label: 'Open support requests', path: 'tickets?status=open', view: 'support' },
  { permission: 'rights.read', label: 'New copyright cases', path: 'cases?status=open', view: 'rights' },
  { permission: 'privacy.manage', label: 'Data deletion requests', path: 'privacy?status=open', view: 'privacy' },
];
