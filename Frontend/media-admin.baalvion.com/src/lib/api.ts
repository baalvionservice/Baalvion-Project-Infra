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

async function send(path: string, init: RequestInit = {}) {
  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(body?.error?.message || `Request failed (${res.status})`, res.status);
  return body?.data ?? body;
}

export async function restoreSession() {
  try {
    const data = await send('/auth-bff/refresh', { method: 'POST' });
    accessToken = data.accessToken ?? null;
  } catch {
    accessToken = null;
  }
  return accessToken !== null;
}

async function authorised(path: string, init?: RequestInit) {
  try {
    return await send(path, init);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401 && (await restoreSession())) return send(path, init);
    throw err;
  }
}

/** Returns a challenge token when a two-factor code is still needed. */
export async function login(email: string, password: string): Promise<string | null> {
  const data = await send('/auth-bff/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  if (data.mfa_required) return data.challengeToken;
  if (data.mfa_enrollment_required) {
    throw new ApiError('This account must set up two-factor sign-in first, in the main Baalvion sign-in.', 403);
  }
  accessToken = data.accessToken;
  return null;
}

export async function verifyCode(challengeToken: string, code: string) {
  const data = await send('/auth-bff/mfa/challenge', { method: 'POST', body: JSON.stringify({ challengeToken, code }) });
  accessToken = data.accessToken;
}

export async function logout() {
  try {
    await send('/auth-bff/logout', { method: 'POST' });
  } finally {
    accessToken = null;
  }
}

export const listEnquiries = (): Promise<Enquiry[]> => authorised('/brand-bff/enquiries');

export const setStatus = (id: number, status: Status, note: string): Promise<Enquiry> =>
  authorised(`/brand-bff/enquiries/${id}`, { method: 'PATCH', body: JSON.stringify({ status, note }) });

export interface Me {
  user_id: string;
  role: string | null;
  label: string | null;
  permissions: string[];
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
  bio: string | null;
  relationship: 'independent' | 'managed';
  status: string;
  manager_user_id: string | null;
  listed_consent: boolean;
  next_statuses: string[];
}

export const listCreators = (): Promise<Creator[]> => authorised('/brand-bff/media-creators');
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
  created_at?: string;
  createdAt?: string;
}

export const listTickets = (): Promise<Ticket[]> => authorised('/brand-bff/media/staff/tickets');
export const readTicket = (id: number): Promise<TicketMessage[]> => authorised(`/brand-bff/media/staff/tickets/${id}`);
export const updateTicket = (id: number, changes: object) => patch(`/brand-bff/media/staff/tickets/${id}`, changes);
export const listOutbox = (): Promise<Notice[]> => authorised('/brand-bff/media/staff/outbox');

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

export const money = (minor: number | string, currency: string) =>
  `${currency} ${(Number(minor) / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
