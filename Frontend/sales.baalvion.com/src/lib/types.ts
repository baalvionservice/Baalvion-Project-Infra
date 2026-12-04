export type Role = 'owner' | 'manager' | 'sales';
export type Channel = 'voice' | 'whatsapp' | 'email' | 'sms';
export type Stage =
  | 'new' | 'consent_pending' | 'eligible' | 'queued' | 'contacting' | 'connected' | 'qualified'
  | 'follow_up' | 'visit_booked' | 'visit_completed' | 'won' | 'lost' | 'do_not_contact';

export interface Workspace {
  id: string;
  name: string;
  defaultCallingCode: string;
  isDemo: boolean;
  timezone: string;
  contactStartMinute: number;
  contactEndMinute: number;
  contactDays: number[];
  maxAttempts: number;
  retryBaseMinutes: number;
  role: Role;
}

export interface Project {
  id: string;
  name: string;
}

export interface Lead {
  id: string;
  fullName: string | null;
  phone: string | null;
  email: string | null;
  source: string | null;
  notes: string | null;
  stage: Stage;
  timezone: string | null;
  possibleDuplicateOf: string | null;
  duplicateReview: 'pending' | 'distinct' | 'duplicate' | null;
  createdAt: string;
}

export interface ConsentState {
  status: 'unknown' | 'granted' | 'withdrawn';
  capturedAt: string | null;
  source: string | null;
}

export interface LeadDetail extends Lead {
  projects: Project[];
  consent: Record<Channel, ConsentState>;
  stageHistory: { from: Stage; to: Stage; reason: string; at: string }[];
  openTask: { id: string; channel: Channel; status: 'waiting' | 'claimed'; not_before: string; attempts: number } | null;
}

export interface Verdict {
  allowed: boolean;
  blockers: string[];
  nextAllowedAt: string | null;
}

export interface Task {
  id: string;
  leadId: string;
  leadName: string | null;
  phone: string | null;
  email: string | null;
  channel: Channel;
  status: 'waiting' | 'claimed';
  notBefore: string;
  attempts: number;
  leaseExpiresAt: string | null;
  attemptId: string | null;
}

export interface Summary {
  stages: Partial<Record<Stage, number>>;
  queue: { due: number; later: number; inProgress: number };
  duplicatesToReview: number;
}

export interface ImportResult {
  importId: string | null;
  dryRun: boolean;
  alreadyImported: boolean;
  summary: { total: number; created: number; merged: number; rejected: number; consentRecords: number; rowsWithWarnings: number };
  rows?: { rowNumber: number; outcome: 'created' | 'merged' | 'rejected'; errors: string[]; warnings: string[] }[];
}

export interface Suppression {
  id: string;
  kind: 'phone' | 'email';
  value: string;
  reason: string;
  created_at: string;
  removed_at: string | null;
  removal_reason: string | null;
}

export interface Member {
  userId: string;
  role: Role;
}
