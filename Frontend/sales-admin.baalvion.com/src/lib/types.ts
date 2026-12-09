export type Role = 'owner' | 'manager' | 'sales';

export type UseCase = 'promotional' | 'service' | 'transactional';
export type ScriptLanguage = 'hi' | 'mr' | 'en' | 'hinglish';

export interface Script {
  title: string;
  useCase: UseCase;
  language: ScriptLanguage;
  text: string;
}

export type ComplianceStatus = 'not_submitted' | 'documents_pending' | 'under_review' | 'approved' | 'rejected' | 'suspended';

export interface ComplianceDetails {
  [field: string]: unknown;
  useCases?: UseCase[];
  scripts?: Script[];
  documents?: { title: string; reference: string }[];
}

export interface Decision {
  revision: number;
  decision: string;
  to: ComplianceStatus;
  note: string;
  at: string;
}

export interface QueueEntry {
  workspaceId: string;
  name: string;
  status: ComplianceStatus;
  revision: number;
  submittedAt: string | null;
}

export interface Submission {
  workspaceId: string;
  name: string;
  isDemo: boolean;
  status: ComplianceStatus;
  revision: number;
  details: ComplianceDetails;
  pan: string | null;
  expired: boolean;
  missing: string[];
  approvedUseCases: UseCase[] | null;
  approvedNumbers: string | null;
  validUntil: string | null;
  decisions: Decision[];
}

export interface Rate {
  id: string;
  component: string;
  provider: string;
  label: string;
  currency: 'INR' | 'USD';
  amountPerMinute: string;
  pulseSeconds: number;
  source: string;
  verified: boolean;
  retired: boolean;
}

export interface Tier {
  id: string;
  name: string;
  pricePerMinute: string;
  pricePulseSeconds: number;
  usdInr: string | null;
  rateIds: string[];
}

export interface Quote {
  durationSeconds: number;
  billedSeconds: number;
  components: { component: string; provider: string; label: string; billedSeconds: number; cost: string }[];
  cost: string;
  revenue: string;
  margin: string;
  marginPercent: string | null;
  costPerMinute: string;
  breakEvenPerMinute: string;
  targetPerMinute: string;
  timesTarget: string;
  warnings: string[];
}

export type CallStatus = 'queued' | 'ringing' | 'in_progress' | 'completed' | 'no_answer' | 'busy' | 'failed' | 'cancelled';

export interface SalesOptions {
  countries: { id: string; label: string; callingCode: string }[];
  industries: { id: string; label: string }[];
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
  updatedAt: string;
}

export interface NewInvite {
  id: string;
  token: string;
  expiresAt: string;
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

export interface Subscription {
  id: string;
  planName: string;
  currency: string;
  price: string;
  billing: 'yearly' | 'lifetime';
  minutesPerYear: number;
  startsOn: string;
  endsOn: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  paid: string;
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

export interface Payment {
  id: number;
  subscriptionId: string;
  amount: string;
  receivedOn: string;
  reference: string;
}

export interface PlatformAccount {
  workspace: { id: string; name: string; isDemo: boolean };
  current: AccountUsage | null;
  subscriptions: Subscription[];
  payments: Payment[];
}

export interface Overview {
  accounts: AccountUsage[];
  received: { currency: string; amount: string }[];
  calls: { status: CallStatus; calls: number; minutes: number }[];
  team: { salespeople: number; businesses: number; interested: number; joined: number };
  daily: { day: string; minutes: number }[];
  outstanding: Outstanding[];
  outstandingTotals: { currency: string; amount: string }[];
  payments: ReceivedPayment[];
}

export interface Outstanding {
  workspaceId: string;
  name: string;
  subscriptionId: string;
  planName: string;
  currency: string;
  startsOn: string;
  due: string;
}

export interface ReceivedPayment {
  id: number;
  workspaceId: string;
  name: string;
  planName: string;
  currency: string;
  amount: string;
  receivedOn: string;
  reference: string;
}

export interface VoicePlatform {
  enabled: boolean;
  ready: boolean;
  released: boolean;
  testNumbers: number;
  missing: string[];
}

export interface AccountNumbers {
  agents: { id: string; name: string; version: number }[];
  lines: { id: string; phone: string; agentId: string }[];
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

export type SetupStep = 'plan' | 'agent' | 'knowledge' | 'calendar' | 'number' | 'approval';

export interface Sector {
  id: string;
  label: string;
}

export interface BusinessActivity {
  id: string;
  name: string;
  industry: string | null;
  setup: Record<SetupStep, boolean>;
  week: { incoming: number; outgoing: number; failed: number; booked: number; unanswered: number };
  waiting: { messages: number; urgent: number; oldestUrgent: string | null; toRing: number };
  live: { id: string; direction: 'inbound' | 'outbound'; status: CallStatus; startedAt: string }[];
}

export interface CampaignOverview {
  lines: number;
  calling: number;
  campaigns: {
    id: string;
    name: string;
    status: 'draft' | 'running' | 'paused' | 'finished' | 'stopped';
    business: string;
    businessId: string;
    onEnquiries: boolean;
    figures: { total: number; waiting: number; calling: number; blocked: number; done: number; dialled: number; spoken: number; wantPerson: number; visitBooked: number };
  }[];
}

export interface Activity {
  businesses: BusinessActivity[];
  sectors: Sector[];
}

export interface Booking {
  id: string;
  businessName: string;
  personName: string;
  industry: string;
  country: string;
  phone: string;
  email: string | null;
  note: string;
  status: 'new' | 'contacted' | 'closed';
  bookedAt: string;
  advance: { amount: string; currency: string; reference: string; receivedOn: string } | null;
}
