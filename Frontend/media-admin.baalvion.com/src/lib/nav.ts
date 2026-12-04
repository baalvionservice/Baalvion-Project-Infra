import type { IconName } from '@/app/ui/icons';
import type { Me, Row } from './api';

export type View =
  | 'home' | 'overview' | 'production' | 'schedule' | 'research' | 'platform' | 'ourchannels' | 'inbox' | 'creators' | 'brands' | 'briefs' | 'support' | 'outbox' | 'contracts' | 'rights' | 'network'
  | 'finance' | 'reports' | 'documents' | 'security' | 'privacy' | 'referrals' | 'retention' | 'team' | 'audit' | 'regions' | 'announcements';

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
  { view: 'overview', label: 'Today', icon: 'home', group: 'Overview', show: () => true },
  { view: 'home', label: 'Network', icon: 'chart', group: 'Overview', show: (can) => can('network.read') || can('finance.read') },
  { view: 'production', label: 'Production', icon: 'film', group: 'Content', show: needs('production.read') },
  { view: 'schedule', label: 'To schedule', icon: 'clock', group: 'Content', show: needs('production.read') },
  { view: 'research', label: 'Channel research', icon: 'chart', group: 'Content', show: needs('research.read') },
  { view: 'platform', label: 'Research platform', icon: 'chart', group: 'Administration', show: needs('research.read') },
  { view: 'ourchannels', label: 'Our channels', icon: 'network', group: 'Content', show: needs('production.read') },
  { view: 'inbox', label: 'Applications', icon: 'inbox', group: 'Creators', show: (_, me) => me.permissions.some((p) => p.startsWith('enquiry.')) },
  { view: 'creators', label: 'Creators', icon: 'users', group: 'Creators', show: needs('creator.read') },
  { view: 'network', label: 'Channels', icon: 'network', group: 'Creators', show: needs('network.read') },
  { view: 'contracts', label: 'Contracts', icon: 'file', group: 'Creators', show: needs('contract.read') },
  { view: 'referrals', label: 'Referrals', icon: 'gift', group: 'Creators', show: needs('creator.read') },
  { view: 'regions', label: 'Regional teams', icon: 'team', group: 'Creators', show: needs('region.read') },
  { view: 'announcements', label: 'Announcements', icon: 'megaphone', group: 'Creators', show: needs('announcement.read') },
  { view: 'brands', label: 'Brands', icon: 'building', group: 'Brands', show: needs('brand.read') },
  { view: 'briefs', label: 'Campaign briefs', icon: 'megaphone', group: 'Brands', show: needs('brief.read') },
  { view: 'finance', label: 'Revenue and payouts', icon: 'wallet', group: 'Money and rights', show: needs('finance.read') },
  { view: 'rights', label: 'Rights and claims', icon: 'shield', group: 'Money and rights', show: needs('rights.read') },
  { view: 'support', label: 'Support desk', icon: 'support', group: 'Operations', show: needs('ticket.read') },
  { view: 'documents', label: 'Documents', icon: 'folder', group: 'Operations', show: needs('documents.read') },
  { view: 'outbox', label: 'Email notices', icon: 'mail', group: 'Operations', show: needs('outbox.read') },
  { view: 'reports', label: 'Reports and system', icon: 'chart', group: 'Operations', show: (can) => can('report.read') || can('health.read') },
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
  /** What the button on a waiting item says. */
  action: string;
  item: (row: Row) => { title: string; detail: string; q: string };
}

const enquiry = (row: Row) => ({ title: row.name, detail: row.email, q: row.email });

/** Work waiting for a person. Each total is the server's own count for that filter. */
export const QUEUES: Queue[] = [
  { permission: 'enquiry.membership.read', label: 'Membership application', path: '/brand-bff/enquiries?type=membership&status=new', view: 'inbox', action: 'Review', item: enquiry },
  { permission: 'enquiry.service.read', label: 'Service request', path: '/brand-bff/enquiries?type=service&status=new', view: 'inbox', action: 'Review', item: enquiry },
  { permission: 'enquiry.contact.read', label: 'Message', path: '/brand-bff/enquiries?type=contact&status=new', view: 'inbox', action: 'Read', item: enquiry },
  { permission: 'creator.read', label: 'Creator', path: '/brand-bff/media-creators?status=applied', view: 'creators', action: 'Screen', item: (r) => ({ title: r.display_name, detail: [r.niche, r.country].filter(Boolean).join(' · ') || r.email, q: r.email }) },
  { permission: 'brand.read', label: 'Brand', path: 'brands?status=pending', view: 'brands', action: 'Verify', item: (r) => ({ title: r.company_name, detail: r.website, q: r.company_name }) },
  { permission: 'brief.read', label: 'Campaign brief', path: 'briefs?status=submitted', view: 'briefs', action: 'Review', item: (r) => ({ title: r.title, detail: r.company_name, q: r.title }) },
  { permission: 'ticket.read', label: 'Support', path: 'tickets?status=open', view: 'support', action: 'Reply', item: (r) => ({ title: r.subject, detail: r.email, q: r.subject }) },
  { permission: 'rights.read', label: 'Copyright case', path: 'cases?status=open', view: 'rights', action: 'Open', item: (r) => ({ title: String(r.kind).replaceAll('_', ' '), detail: r.creator_name, q: '' }) },
  { permission: 'privacy.manage', label: 'Data deletion', path: 'privacy?status=open', view: 'privacy', action: 'Open', item: (r) => ({ title: r.email || `Account ${r.user_id}`, detail: 'Asked to be deleted', q: '' }) },
];
