export type Role = 'owner' | 'manager' | 'sales';
export type Channel = 'voice' | 'whatsapp' | 'email' | 'sms';
export type Stage =
  | 'new' | 'consent_pending' | 'eligible' | 'queued' | 'contacting' | 'connected' | 'qualified'
  | 'follow_up' | 'visit_booked' | 'visit_completed' | 'won' | 'lost' | 'do_not_contact';

export interface Workspace {
  id: string;
  name: string;
  industry: string | null;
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
  name: string | null;
  role: Role;
}

export type ComplianceStatus = 'not_submitted' | 'documents_pending' | 'under_review' | 'approved' | 'rejected' | 'suspended';
export type UseCase = 'promotional' | 'service' | 'transactional';
export type ScriptLanguage = 'hi' | 'mr' | 'en' | 'hinglish';

export interface Script {
  title: string;
  useCase: UseCase;
  language: ScriptLanguage;
  text: string;
}

export interface ComplianceDetails {
  [field: string]: unknown;
  useCases?: UseCase[];
  scripts?: Script[];
  documents?: { title: string; reference: string }[];
}

export interface Approval {
  useCases: UseCase[];
  numbers: string;
  validUntil: string | null;
  requiresPreferenceCheck: boolean;
  preferenceCheckDays: number | null;
}

export interface Decision {
  revision: number;
  decision: string;
  to: ComplianceStatus;
  note: string;
  at: string;
}

export interface Compliance {
  status: ComplianceStatus;
  callingAllowed: boolean;
  expired: boolean;
  approval: Approval | null;
  // Owners and managers only.
  revision?: number;
  details?: ComplianceDetails;
  panLast4?: string | null;
  missing?: string[];
  decisions?: Decision[];
}

export interface PreferenceCheck {
  id: string;
  phone: string;
  result: 'clear' | 'blocked';
  source: string;
  checkedAt: string;
}

export interface Complaint {
  id: string;
  leadId: string | null;
  phone: string | null;
  description: string;
  status: 'open' | 'resolved';
  resolution: string | null;
  receivedAt: string;
}

export type AgentStatus = 'draft' | 'published' | 'changed' | 'archived';
export type Direction = 'inbound' | 'outbound' | 'both';

export interface AgentTemplate {
  id: string;
  label: string;
  summary: string;
}

export interface AgentSummary {
  id: string;
  name: string;
  template: string;
  useCase: UseCase;
  direction: Direction;
  languages: ScriptLanguage[];
  status: AgentStatus;
  publishedVersion: number | null;
  updatedAt: string;
}

export interface AgentConfig {
  useCase: UseCase;
  assistantName: string;
  direction: Direction;
  languages: ScriptLanguage[];
  greetings: Partial<Record<ScriptLanguage, string>>;
  voiceStyle: string;
  personality: string;
  businessInfo: string;
  products: { name: string; details: string; price: string }[];
  instructions: string;
  faqs: { question: string; answer: string }[];
  objections: { objection: string; response: string }[];
  qualification: { question: string; required: boolean }[];
  bookingRules: string;
  escalationRules: string;
  transferNumber: string;
  hours: { startMinute: number; endMinute: number; days: number[] };
  afterHoursMessage: string;
  restrictions: string[];
}

export interface Agent extends AgentSummary {
  revision: number;
  config: AgentConfig;
  missing: string[];
  brief: string;
  safetyRules: string[];
  useCaseApproved: boolean;
  versions: { version: number; name: string; publishedAt: string }[];
}

export type CallStatus = 'queued' | 'ringing' | 'in_progress' | 'completed' | 'no_answer' | 'busy' | 'failed' | 'cancelled';

export interface CallRecord {
  id: string;
  leadId: string | null;
  leadName: string | null;
  phone: string | null;
  direction: 'outbound' | 'inbound';
  source: 'manual' | 'provider';
  agentId: string | null;
  agentName: string | null;
  agentVersion: number | null;
  status: CallStatus;
  note: string | null;
  startedAt: string;
  durationSeconds: number | null;
  failureReason: string | null;
}

export interface CallDetail extends CallRecord {
  transcript: { speaker: string; text: string }[] | null;
  summary: string | null;
}

export interface VoiceStatus {
  ready: boolean;
  testNumbersOnly: boolean;
  agents: { id: string; name: string; version: number }[];
}

export interface Me {
  isOperator: boolean;
  salesperson: { userId: string; name: string; areas: string[] } | null;
}

export type CustomerStatus = 'visited' | 'interested' | 'not_interested' | 'joined';

export interface Customer {
  id: string;
  businessName: string;
  industry: string;
  contactName: string;
  contactPhone: string | null;
  country: string;
  area: string;
  notes: string;
  status: CustomerStatus;
  salespersonId: string;
  salespersonName: string | null;
  invitationExpiresAt: string | null;
  linkLapsedAt: string | null;
  joinedAt: string | null;
  nextVisitAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SalesOptions {
  countries: { id: string; label: string; callingCode: string }[];
  industries: { id: string; label: string }[];
}

export interface NewInvite {
  id: string;
  token: string;
  expiresAt: string;
}

export interface InvitePreview {
  kind: 'customer' | 'member' | 'salesperson';
  expiresAt: string;
  businessName?: string;
  role?: Role;
  name?: string;
  areas?: string[];
}

export interface PendingInvite {
  id: string;
  role?: Role;
  name?: string;
  areas?: string[];
  expiresAt: string;
}

export interface SalesTeam {
  people: { userId: string; name: string; areas: string[]; businesses: number; joined: number }[];
  invitations: PendingInvite[];
}

export interface Plan {
  id: string;
  name: string;
  currency: string;
  price: string;
  billing: 'yearly' | 'lifetime';
  minutesPerYear: number;
  extraMinutePrice: string | null;
  retired: boolean;
}

/** A business with the plan covering it today. The plan fields are empty when it has none. */
export interface AccountUsage {
  id: string;
  name: string;
  subscriptionId: string | null;
  planName: string | null;
  currency: string | null;
  price: string | null;
  billing: 'yearly' | 'lifetime' | null;
  startsOn: string | null;
  endsOn: string | null;
  paid: string;
  periodStart: string | null;
  periodEnd: string | null;
  minutesIncluded: number | null;
  minutesUsed: number;
  unmeasuredCalls: number;
  extraMinutes: number | null;
  extraValue: string | null;
  endingSoon: boolean | null;
}

export interface HourRange {
  day: number;
  start: number;
  end: number;
}

export interface Calendar {
  id: string;
  name: string;
  slotMinutes: number;
  hours: HourRange[];
  agentBooks: boolean;
  daysOff: { day: string; reason: string }[];
}

export type AppointmentStatus = 'booked' | 'needs_new_time' | 'attended' | 'missed' | 'cancelled';

export interface Appointment {
  id: string;
  calendarId: string;
  calendarName: string;
  leadId: string | null;
  name: string;
  phone: string;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  note: string;
  source: 'desk' | 'agent';
}

export interface DayBook {
  day: string;
  calendars: { id: string; name: string; dayOff: string | null; free: string[]; appointments: Appointment[] }[];
  needsNewTime: Appointment[];
}

export interface KnowledgeEntry {
  id: string;
  title: string;
  format: 'text' | 'table';
  inUse: boolean;
  /** Prepared by somebody else and not yet read by the business. */
  toCheck: boolean;
  characters: number;
  updatedAt: string;
}

export interface PreparedEntry {
  id: string;
  title: string;
  format: 'text' | 'table';
  characters: number;
  updatedAt: string;
}

export interface PreparedDocument extends Omit<PreparedEntry, 'characters'> {
  content: string;
  revision: number;
}

export interface Library {
  documents: KnowledgeEntry[];
  call: { included: number; left: number };
}

export interface KnowledgeDocument extends Omit<KnowledgeEntry, 'characters'> {
  content: string;
  revision: number;
}

export interface Passage {
  documentId: string;
  title: string;
  heading: string;
  text: string;
}

export interface CallMessage {
  id: string;
  callId: string;
  name: string;
  phone: string | null;
  body: string;
  urgent: boolean;
  takenAt: string;
  doneAt: string | null;
  alert: 'waiting' | 'sent' | 'failed' | null;
}

export interface AlertSettings {
  sending: boolean;
  isDemo: boolean;
  count: number;
  emails: string[];
  remindAfterMinutes: number;
}

export interface MessageBox {
  open: CallMessage[];
  done: CallMessage[];
}

export interface AgentAction {
  tool: string;
  ok: boolean;
  summary: string | null;
  unanswered: string | null;
  outcome: string;
  happenedAt: string;
}

export interface Reschedule {
  id: string;
  status: 'waiting' | 'calling' | 'settled' | 'gave_up' | 'stopped';
  attempts: number;
  notBefore: string;
  note: string;
  callId: string | null;
}

export interface WaitingPerson {
  id: string;
  mayCall: boolean | null;
  request: Reschedule | null;
  cannot: string | null;
}

export interface Reschedules {
  ready: boolean;
  testNumbersOnly: boolean;
  agents: { id: string; name: string }[];
  people: WaitingPerson[];
}

export interface Attention {
  toCheck: number;
  messages: number;
  urgent: number;
  needNewTime: number;
  toRingYourself: number;
}

export interface DayReport {
  day: string;
  totals: { incoming: number; incomingAnswered: number; outgoing: number; outgoingAnswered: number; byHand: number; talkSeconds: number; unmeasured: number };
  booked: { byAssistant: number; byStaff: number };
  acted: { moved: number; cancelled: number; messages: number; stopped: number };
  calls: { id: string; startedAt: string; direction: 'inbound' | 'outbound'; source: 'manual' | 'provider'; status: CallStatus; phone: string | null; name: string | null; summary: string | null; did: string[] }[];
  unanswered: { question: string; times: number; lastAsked: string }[];
  unansweredDays: number;
  nextDay: string;
  coming: { id: string; name: string; calendarName: string; startsAt: string; source: 'desk' | 'agent' }[];
  attention: Attention;
}
