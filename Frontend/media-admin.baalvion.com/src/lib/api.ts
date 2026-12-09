import { digitsOf } from './currencies';
export interface Enquiry {
  id: number;
  type: 'membership' | 'contact' | 'service';
  name: string;
  email: string;
  channel_url: string | null;
  audience_size: number | null;
  topic: string | null;
  message: string | null;
  status: Status;
  created_at?: string;
  createdAt?: string;
  reviewed_at?: string | null;
}

export type Status = 'new' | 'approved' | 'rejected';

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

// The access token lives in memory only; the httpOnly refresh cookie restores it after a reload.
let accessToken: string | null = null;

async function request(path: string, init: RequestInit = {}) {
  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(body?.error?.message || `Request failed (${res.status})`, res.status);
  return { data: body?.data ?? body, total: Number(res.headers.get('x-total-count') ?? NaN), capped: res.headers.get('x-total-capped') === 'true' };
}

const send = async (path: string, init?: RequestInit) => (await request(path, init)).data;

// Screens load several things at once. They must share one refresh, because the login service
// rotates the refresh token and treats a second use of the old one as theft.
let restoring: Promise<boolean> | null = null;

export function restoreSession() {
  restoring ??= send('/auth-bff/refresh', { method: 'POST' })
    .then((data) => (accessToken = data.accessToken ?? null), () => (accessToken = null))
    .then(() => accessToken !== null)
    .finally(() => (restoring = null));
  return restoring;
}

async function authorised(path: string, init?: RequestInit) {
  try {
    return await send(path, init);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401 && (await restoreSession())) return send(path, init);
    throw err;
  }
}

export class EnrolmentRequired extends Error {
  constructor(readonly challengeToken: string) {
    super('Set up two-factor sign-in to continue');
  }
}

export interface Enrolment {
  qrCodeUrl: string;
  secret: string;
  recoveryCodes: string[];
}

const post = (path: string, body: object) => send(path, { method: 'POST', body: JSON.stringify(body) });

/** Forced setup during sign-in. */
export const startEnrolment = (challengeToken: string): Promise<Enrolment> => post('/auth-bff/mfa/enroll/start', { challengeToken });
export async function finishEnrolment(challengeToken: string, code: string) {
  accessToken = (await post('/auth-bff/mfa/enroll', { challengeToken, code })).accessToken;
}

/** Setup by someone already signed in. */
export const enableMfa = (): Promise<Enrolment> => authorised('/auth-bff/mfa/enable', { method: 'POST' });
export const confirmMfa = (code: string) => authorised('/auth-bff/mfa/verify', { method: 'POST', body: JSON.stringify({ code }) });

export async function downloadExport(kind: string, filters = '') {
  const res = await fetch(`/brand-bff/media/staff/export/${kind}${filters ? `?${filters}` : ''}`, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new ApiError('Could not download. Refresh and try again.', res.status);
  const url = URL.createObjectURL(await res.blob());
  Object.assign(document.createElement('a'), { href: url, download: `${kind}.csv` }).click();
  URL.revokeObjectURL(url);
}

export async function openDocument(id: number, filename: string) {
  const res = await fetch(`/brand-bff/media/staff/documents/${id}`, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new ApiError('Could not open the document. Refresh and try again.', res.status);
  const url = URL.createObjectURL(await res.blob());
  Object.assign(document.createElement('a'), { href: url, download: filename }).click();
  URL.revokeObjectURL(url);
}

/** One page of a staff list and how many records match in total. */
/** capped: there are more matches than the server counted (it stops at 10,000 on very large lists). */
export async function fetchPage<T>(path: string): Promise<{ rows: T[]; total: number; capped: boolean }> {
  const url = path.startsWith('/') ? path : `/brand-bff/media/staff/${path}`;
  const call = () => request(url);
  let result;
  try {
    result = await call();
  } catch (err) {
    if (!(err instanceof ApiError && err.status === 401 && (await restoreSession()))) throw err;
    result = await call();
  }
  return { rows: result.data, total: Number.isNaN(result.total) ? result.data.length : result.total, capped: result.capped };
}

/** Returns a challenge token when a two-factor code is still needed. */
export async function login(email: string, password: string): Promise<string | null> {
  const data = await send('/auth-bff/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  if (data.mfa_required) return data.challengeToken;
  if (data.mfa_enrollment_required) throw new EnrolmentRequired(data.challengeToken);
  accessToken = data.accessToken;
  return null;
}

/** Asks the login service to email a reset link. It answers the same whether or not the account exists. */
export async function requestPasswordReset(email: string) {
  await send('/auth-bff/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
}

/** Sets a new password from the one-time link in the reset email. */
export async function resetPassword(token: string, newPassword: string) {
  await send('/auth-bff/reset-password', { method: 'POST', body: JSON.stringify({ token, newPassword }) });
}

export async function verifyCode(challengeToken: string, code: string) {
  const data = await send('/auth-bff/mfa/challenge', { method: 'POST', body: JSON.stringify({ challengeToken, code }) });
  accessToken = data.accessToken;
}

export async function logout() {
  try {
    await authorised('/auth-bff/logout', { method: 'POST' });
  } finally {
    accessToken = null;
  }
}

export interface Session {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string | null;
  lastSeenAt: string | null;
}

/** Which session this browser holds, read from the token. Display only. */
export function currentSessionId(): string | null {
  try {
    const part = accessToken!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(part));
    return claims.sid ?? claims.sessionId ?? null;
  } catch {
    return null;
  }
}

export const rejectEnquiries = (ids: number[]): Promise<{ changed: number; skipped: number }> =>
  authorised('/brand-bff/enquiries/bulk', { method: 'POST', body: JSON.stringify({ ids, status: 'rejected' }) });

export const listSessions = (): Promise<Session[]> => authorised('/auth-bff/sessions');
export const endSession = (id: string) => authorised(`/auth-bff/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const endOtherSessions = () => authorised('/auth-bff/sessions', { method: 'DELETE' });
export const getAccount = (): Promise<{ mfaEnabled?: boolean }> => authorised('/auth-bff/me');

export const listEnquiries = (): Promise<Enquiry[]> => authorised('/brand-bff/enquiries');

export const setStatus = (id: number, status: Status, note: string, invite = false): Promise<Enquiry & { invited: boolean; creator_added: boolean }> =>
  authorised(`/brand-bff/enquiries/${id}`, { method: 'PATCH', body: JSON.stringify({ status, note, invite }) });

/** Counts of records by status, per record type. */
export type Summary = Record<string, Record<string, number>>;

export interface Health {
  database: string;
  uptime_seconds: number;
  notices_waiting: number;
  integrations: Record<string, string>;
}

export interface Me {
  user_id: string;
  role: string | null;
  label: string | null;
  permissions: string[];
  mfa_enforced?: boolean;
}

export interface StaffMember {
  id: number;
  user_id: string;
  display_name: string;
  role: string;
  active: boolean;
}

export interface Role {
  value: string;
  label: string;
}

export interface AuditEvent {
  id: number;
  actor_id: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string;
  after: Record<string, unknown> | null;
  note: string | null;
  created_at?: string;
  createdAt?: string;
}

export interface Creator {
  id: number;
  user_id: string | null;
  display_name: string;
  email: string;
  channel_url: string;
  niche: string | null;
  country: string | null;
  timezone: string | null;
  language: string | null;
  payout_currency: string | null;
  bio: string | null;
  relationship: 'independent' | 'managed';
  status: string;
  manager_user_id: string | null;
  listed_consent: boolean;
  next_statuses: string[];
  phone: string | null;
  total_followers: number;
  platforms: { platform: string; url: string; handle?: string | null; followers: number; monthly_views?: number | null; posts_per_month?: number | null; engagement_rate?: number | null }[];
  audience: { countries?: { code: string; percent: number }[]; languages?: string[]; ages?: Record<string, number | null>; genders?: Record<string, number | null> };
  commercial: { currency?: string; rate_post?: number | null; rate_video?: number | null; rate_story?: number | null; brand_work?: string | null };
  kit_updated_at: string | null;
  kit_checked_at: string | null;
}

export const setFiguresChecked = (id: number, checked: boolean): Promise<Creator> =>
  authorised(`/brand-bff/media-creators/${id}/kit-check`, { method: 'POST', body: JSON.stringify({ checked }) });

export const listCreators = (): Promise<Creator[]> => authorised('/brand-bff/media-creators');
/** How many creators per country (or status, niche, relationship); counted by the database. */
export const creatorSummary = (params: string): Promise<{ key: string | null; count: number }[]> =>
  authorised(`/brand-bff/media-creators/summary?${params}`);
export const createCreator = (enquiryId: number): Promise<Creator> =>
  authorised(`/brand-bff/media-creators/from-enquiry/${enquiryId}`, { method: 'POST' });
export const updateCreator = (id: number, changes: Record<string, string>): Promise<Creator> =>
  authorised(`/brand-bff/media-creators/${id}`, { method: 'PATCH', body: JSON.stringify(changes) });

export interface Brand {
  id: number;
  company_name: string;
  website: string;
  contact_name: string;
  email: string;
  country: string | null;
  status: string;
}

export interface Brief {
  id: number;
  invites?: { id: number; creator_id: number; status: string }[];
  company_name: string;
  title: string;
  goals: string;
  deliverables: string;
  usage_rights: string;
  cancellation_terms: string;
  budget: string;
  currency: string;
  deadline: string;
  status: string;
}

const patch = (path: string, body: object) => authorised(path, { method: 'PATCH', body: JSON.stringify(body) });
export const listBrands = (): Promise<Brand[]> => authorised('/brand-bff/media/staff/brands');
export const reviewBrand = (id: number, status: string, note?: string) => patch(`/brand-bff/media/staff/brands/${id}`, { status, note });
export const listBriefs = (): Promise<Brief[]> => authorised('/brand-bff/media/staff/briefs');
export const reviewBrief = (id: number, status: string, note?: string) => patch(`/brand-bff/media/staff/briefs/${id}`, { status, note });

export interface Ticket {
  id: number;
  email: string;
  subject: string;
  category: string;
  status: string;
  priority: string;
  assignee_id: string | null;
  overdue: boolean;
}

export interface TicketMessage {
  id: number;
  from_staff: boolean;
  internal: boolean;
  body: string;
}

export interface Notice {
  id: number;
  to_email: string;
  subject: string;
  body: string;
  status: string;
  created_at?: string;
  createdAt?: string;
}

export const listTickets = (): Promise<Ticket[]> => authorised('/brand-bff/media/staff/tickets');
export const readTicket = (id: number): Promise<TicketMessage[]> => authorised(`/brand-bff/media/staff/tickets/${id}`);
export const updateTicket = (id: number, changes: object) => patch(`/brand-bff/media/staff/tickets/${id}`, changes);
export const listOutbox = (): Promise<Notice[]> => authorised('/brand-bff/media/staff/outbox');

export const bulkCreators = (ids: number[], status: string): Promise<{ changed: number; skipped: number }> =>
  authorised('/brand-bff/media-creators/bulk', { method: 'POST', body: JSON.stringify({ ids, status }) });
export const bulkBrands = (ids: number[], status: string): Promise<{ changed: number; skipped: number }> =>
  authorised('/brand-bff/media/staff/brands/bulk', { method: 'POST', body: JSON.stringify({ ids, status }) });

export const getMe = (): Promise<Me> => authorised('/brand-bff/staff/me');
export const listStaff = (): Promise<StaffMember[]> => authorised('/brand-bff/staff');
export const listRoles = (): Promise<Role[]> => authorised('/brand-bff/staff/roles');
export const addStaff = (data: { user_id: string; display_name: string; role: string }): Promise<StaffMember> =>
  authorised('/brand-bff/staff', { method: 'POST', body: JSON.stringify(data) });
export const updateStaff = (id: number, data: { role?: string; active?: boolean }): Promise<StaffMember> =>
  authorised(`/brand-bff/staff/${id}`, { method: 'PATCH', body: JSON.stringify(data) });
export const listAudit = (target?: { type: string; id: number }): Promise<AuditEvent[]> =>
  authorised(`/brand-bff/staff/audit${target ? `?target_type=${target.type}&target_id=${target.id}` : ''}`);

export const when = (row: { created_at?: string; createdAt?: string }) => {
  const value = row.created_at ?? row.createdAt;
  return value ? new Date(value).toLocaleString() : '';
};

export type Row = Record<string, any> & { id: number };

export const fetchData = <T = any>(path: string): Promise<T> => authorised(`/brand-bff/media/staff/${path}`);
export const sendData = <T = any>(method: 'POST' | 'PATCH', path: string, body: object): Promise<T> =>
  authorised(`/brand-bff/media/staff/${path}`, { method, body: JSON.stringify(body) });
export const removeData = <T = any>(path: string): Promise<T> => authorised(`/brand-bff/media/staff/${path}`, { method: 'DELETE' });

/** Minor units with the currency code first: "USD 1,234.50", "JPY 1,234". Decimals follow the currency. */
export const money = (minor: number | string, currency: string) =>
  `${currency} ${(Number(minor) / 10 ** digitsOf(currency)).toLocaleString(undefined, { minimumFractionDigits: digitsOf(currency), maximumFractionDigits: digitsOf(currency) })}`;
