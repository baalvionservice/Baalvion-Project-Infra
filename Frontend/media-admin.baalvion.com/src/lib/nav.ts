import type { IconName } from '@/app/ui/icons';
import type { Me, Row } from './api';

export type View =
  | 'home' | 'overview' | 'production' | 'schedule' | 'research' | 'platform' | 'ourchannels' | 'inbox' | 'creators' | 'brands' | 'briefs' | 'support' | 'outbox' | 'contracts' | 'rights' | 'network'
  | 'finance' | 'reports' | 'documents' | 'security' | 'privacy' | 'referrals' | 'retention' | 'team' | 'audit' | 'regions' | 'announcements' | 'guide' | 'payoutaccounts';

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
  /** One plain sentence: what this screen is for. Shown under the page title, on hover and in search. */
  about: string;
  /** Other words people use for this screen, so search finds it ("money" finds Revenue and payouts). */
  keywords?: string[];
  show: (can: (permission: string) => boolean, me: Me) => boolean;
}

const needs = (permission: string): Screen['show'] => (can) => can(permission);

export const SCREENS: Screen[] = [
  { view: 'overview', label: 'Today', icon: 'home', group: 'Overview', about: 'What needs a decision today, your own tasks and whether the system is healthy.', keywords: ['dashboard', 'home', 'start', 'waiting', 'decisions', 'alerts'], show: () => true },
  { view: 'home', label: 'Network', icon: 'chart', group: 'Overview', about: 'The whole network in numbers: creators, channels, money earned and paid, and growth.', keywords: ['stats', 'statistics', 'numbers', 'growth', 'totals', 'mcn', 'analytics'], show: (can) => can('network.read') || can('finance.read') },
  { view: 'guide', label: 'Guide', icon: 'help', group: 'Overview', about: 'What every screen is for, how to do common jobs, and what is left to set up.', keywords: ['help', 'how', 'manual', 'explain', 'tutorial', 'setup', 'checklist', 'start'], show: () => true },
  { view: 'production', label: 'Production', icon: 'film', group: 'Content', about: 'Videos the company makes itself, from idea through filming and editing to scheduled.', keywords: ['videos', 'content', 'pipeline', 'editing', 'filming', 'script'], show: needs('production.read') },
  { view: 'schedule', label: 'To schedule', icon: 'clock', group: 'Content', about: 'Finished videos waiting for a publish date and time on our channels.', keywords: ['publish', 'upload', 'calendar', 'release'], show: needs('production.read') },
  { view: 'research', label: 'Channel research', icon: 'chart', group: 'Content', about: 'Study other YouTube channels: what they post, what works and topic ideas.', keywords: ['competitor', 'youtube', 'ideas', 'topics', 'keywords', 'analysis'], show: needs('research.read') },
  { view: 'ourchannels', label: 'Our channels', icon: 'network', group: 'Content', about: "The company's own YouTube channels and their details.", keywords: ['company channels', 'own channels', 'youtube'], show: needs('production.read') },
  { view: 'inbox', label: 'Applications', icon: 'inbox', group: 'Creators', about: 'Creators asking to join, service requests and contact messages from the website.', keywords: ['join', 'apply', 'new creator', 'requests', 'messages', 'contact', 'enquiries', 'leads'], show: (_, me) => me.permissions.some((p) => p.startsWith('enquiry.')) },
  { view: 'creators', label: 'Creators', icon: 'users', group: 'Creators', about: 'Every creator in the network: find by country or team, check their details, move them through approval.', keywords: ['youtubers', 'influencers', 'members', 'talent', 'artists', 'people', 'approve', 'onboarding'], show: needs('creator.read') },
  { view: 'network', label: 'Channels', icon: 'network', group: 'Creators', about: "Creators' YouTube and social channels registered with the network, and their checks.", keywords: ['youtube channels', 'linked channels', 'verify channel', 'cms', 'subscribers'], show: needs('network.read') },
  { view: 'contracts', label: 'Contracts', icon: 'file', group: 'Creators', about: 'Agreements with creators: write a draft, send it, see who accepted.', keywords: ['agreement', 'sign', 'deal', 'terms', 'legal'], show: needs('contract.read') },
  { view: 'referrals', label: 'Referrals', icon: 'gift', group: 'Creators', about: 'Which creator brought in which new creator.', keywords: ['invite', 'refer', 'bonus'], show: needs('creator.read') },
  { view: 'regions', label: 'Regional teams', icon: 'team', group: 'Creators', about: 'Split the world between staff teams, so each team looks after creators from its countries.', keywords: ['countries', 'region', 'team', 'assign', 'territory'], show: needs('region.read') },
  { view: 'announcements', label: 'Announcements', icon: 'megaphone', group: 'Creators', about: 'Send one message to many creators. One person writes it, another approves and sends it.', keywords: ['message', 'broadcast', 'notify', 'email creators', 'news', 'bulk'], show: needs('announcement.read') },
  { view: 'brands', label: 'Brands', icon: 'building', group: 'Brands', about: 'Companies that want to work with our creators: check and verify them.', keywords: ['sponsors', 'advertisers', 'companies', 'clients', 'verify'], show: needs('brand.read') },
  { view: 'briefs', label: 'Campaign briefs', icon: 'megaphone', group: 'Brands', about: "Brands' campaign requests: approve them and invite the right creators.", keywords: ['campaign', 'sponsorship', 'deal', 'promotion', 'brand deal'], show: needs('brief.read') },
  { view: 'finance', label: 'Revenue and payouts', icon: 'wallet', group: 'Money and rights', about: 'Money received from platforms and brands, each creator\'s share, and paying creators.', keywords: ['money', 'pay', 'payment', 'earnings', 'income', 'salary', 'payout', 'adsense', 'revenue share', 'invoice', 'currency'], show: needs('finance.read') },
  { view: 'payoutaccounts', label: 'Payout details', icon: 'lock', group: 'Money and rights', about: "Each creator's bank, UPI or PayPal details: check them before paying. Shown masked.", keywords: ['bank', 'bank account', 'upi', 'paypal', 'ifsc', 'swift', 'iban', 'pan', 'tax id', 'kyc', 'account number'], show: needs('finance.read') },
  { view: 'rights', label: 'Rights and claims', icon: 'shield', group: 'Money and rights', about: 'Copyright: content owned by creators, and claims or strikes being handled.', keywords: ['copyright', 'claim', 'strike', 'content id', 'takedown', 'dmca'], show: needs('rights.read') },
  { view: 'support', label: 'Support desk', icon: 'support', group: 'Operations', about: 'Questions and problems from creators and brands: reply and close them.', keywords: ['help desk', 'tickets', 'complaints', 'questions', 'reply'], show: needs('ticket.read') },
  { view: 'documents', label: 'Documents', icon: 'folder', group: 'Operations', about: 'Files people uploaded (ID, tax forms, screenshots), checked for viruses.', keywords: ['files', 'uploads', 'kyc', 'id proof', 'tax', 'pan', 'gst'], show: needs('documents.read') },
  { view: 'outbox', label: 'Email notices', icon: 'mail', group: 'Operations', about: 'Every email the system sent or has waiting to send.', keywords: ['emails', 'sent mail', 'notifications'], show: needs('outbox.read') },
  { view: 'reports', label: 'Reports and system', icon: 'chart', group: 'Operations', about: 'Reports to download, and whether each connected service is working.', keywords: ['report', 'download', 'csv', 'health', 'status', 'integrations'], show: (can) => can('report.read') || can('health.read') },
  { view: 'platform', label: 'Research platform', icon: 'chart', group: 'Administration', about: 'Run research.baalvion.com: who has access, their plans and requests.', keywords: ['research site', 'customers', 'access requests'], show: needs('research.read') },
  { view: 'team', label: 'Team and roles', icon: 'team', group: 'Administration', about: 'Add staff, choose what each person may do, or remove access.', keywords: ['staff', 'employees', 'add user', 'permissions', 'access', 'admin', 'role', 'invite staff'], show: needs('staff.manage') },
  { view: 'audit', label: 'Audit log', icon: 'activity', group: 'Administration', about: 'Who did what and when. Every important change is recorded here.', keywords: ['history', 'activity', 'log', 'changes', 'who did'], show: needs('audit.read') },
  { view: 'privacy', label: 'Privacy requests', icon: 'lock', group: 'Administration', about: 'People asking for their data to be deleted.', keywords: ['gdpr', 'delete data', 'personal data', 'dpdp'], show: needs('privacy.manage') },
  { view: 'retention', label: 'Data retention', icon: 'clock', group: 'Administration', about: 'How long old records are kept before they are removed automatically.', keywords: ['cleanup', 'delete old', 'storage'], show: needs('staff.manage') },
  { view: 'security', label: 'My security', icon: 'key', group: 'Administration', about: 'Your two-factor sign-in and where you are signed in.', keywords: ['password', 'two-factor', '2fa', 'sessions', 'sign out', 'login'], show: () => true },
];

/** Common jobs, so a person can search for what they want to do rather than where it lives. */
export interface Task {
  label: string;
  view: View;
  how: string;
  keywords: string[];
}

export const TASKS: Task[] = [
  { label: 'Approve a new creator', view: 'inbox', how: 'Applications: open the application, then approve or decline it.', keywords: ['accept creator', 'join', 'onboard'] },
  { label: 'Find a creator', view: 'creators', how: 'Creators: type a name, email or channel, or filter by country and team.', keywords: ['search creator', 'look up'] },
  { label: 'Add a staff member', view: 'team', how: 'Team and roles: add their account and choose a role. They must set up two-factor sign-in.', keywords: ['add employee', 'give access', 'new user', 'invite staff'] },
  { label: 'Pay creators', view: 'finance', how: 'Revenue and payouts: record money received, then prepare a payout batch per currency.', keywords: ['payment', 'send money', 'payout', 'salary'] },
  { label: "Check a creator's bank details", view: 'payoutaccounts', how: 'Payout details: show the full details (the reason is logged), compare with their documents, then mark checked or send back.', keywords: ['verify bank', 'upi', 'account number', 'ifsc'] },
  { label: 'Record money received', view: 'finance', how: 'Revenue and payouts: add what a platform or brand paid, in its currency.', keywords: ['income', 'adsense', 'revenue'] },
  { label: 'Send a message to creators', view: 'announcements', how: 'Announcements: write it, check the audience, and ask a second person to approve it.', keywords: ['email all', 'broadcast', 'notify'] },
  { label: 'Make a contract', view: 'contracts', how: 'Contracts: New contract, choose the creator, paste the approved wording, save and send.', keywords: ['agreement', 'sign'] },
  { label: 'Verify a brand', view: 'brands', how: 'Brands: open a pending brand, check its website and details, then verify it.', keywords: ['approve brand', 'sponsor'] },
  { label: 'Start a brand campaign', view: 'briefs', how: 'Campaign briefs: approve the brief, then invite matching creators.', keywords: ['sponsorship', 'campaign'] },
  { label: 'Handle a copyright claim', view: 'rights', how: 'Rights and claims: open the case, add the facts and move it to the next step.', keywords: ['strike', 'claim', 'dmca'] },
  { label: 'Split countries between teams', view: 'regions', how: 'Regional teams: create a team, choose its countries and add members.', keywords: ['region', 'territory'] },
  { label: 'Reply to a creator question', view: 'support', how: 'Support desk: open the ticket, reply, and close it when solved.', keywords: ['help', 'ticket', 'complaint'] },
  { label: 'Download a list as a spreadsheet', view: 'creators', how: 'On Creators, Brands or Applications, filter the list, then use "Download these results".', keywords: ['export', 'csv', 'excel'] },
  { label: 'See who changed something', view: 'audit', how: 'Audit log: search by action or person.', keywords: ['history', 'who did'] },
  { label: 'Delete a person\'s data', view: 'privacy', how: 'Privacy requests: open the request and complete it.', keywords: ['gdpr', 'erase'] },
];

/** Search words for a screen or task, all lower case. */
export const searchText = (parts: Array<string | undefined>, keywords: string[] = []) => [...parts, ...keywords].filter(Boolean).join(' ').toLowerCase();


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
