import type { AgentStatus, CallStatus, Channel, ComplianceStatus, Direction, ScriptLanguage, Stage, UseCase } from './types';

export const PRODUCT = 'Baalvion Sales';

/** Amounts arrive as exact text. Only the thousands separators are added here. */
export const formatMoney = (currency: string, amount: string) => {
  const [whole = '0', fraction = ''] = amount.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${currency} ${grouped}${/[1-9]/.test(fraction) ? `.${fraction}` : ''}`;
};

export const BILLING_LABEL = { yearly: 'Every year', lifetime: 'Once, permanent' };

export const CUSTOMER_STATUS_LABEL = { visited: 'Visited', interested: 'Interested', not_interested: 'Not interested', joined: 'Joined' };

export const formatDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Areas typed as "Pune, Baner". */
export const splitAreas = (value: string) => [...new Set(value.split(',').map((a) => a.trim()).filter(Boolean))];

export const CHANNELS: Channel[] = ['voice', 'whatsapp', 'email', 'sms'];
export const CHANNEL_LABEL: Record<Channel, string> = { voice: 'Phone call', whatsapp: 'WhatsApp', email: 'Email', sms: 'SMS' };

export const STAGE_LABEL: Record<Stage, string> = {
  new: 'New',
  consent_pending: 'Waiting for consent',
  eligible: 'Ready to contact',
  queued: 'In the queue',
  contacting: 'Being contacted',
  connected: 'Reached',
  qualified: 'Qualified',
  follow_up: 'Follow up',
  visit_booked: 'Visit booked',
  visit_completed: 'Visit done',
  won: 'Won',
  lost: 'Lost',
  do_not_contact: 'Do not contact',
};

export const PIPELINE: Stage[] = [
  'consent_pending', 'eligible', 'queued', 'contacting', 'connected', 'qualified',
  'follow_up', 'visit_booked', 'visit_completed', 'won', 'lost', 'do_not_contact',
];

/** Moves a person may make by hand. The service enforces the same list. */
export const MOVES: Partial<Record<Stage, { to: Stage; label: string }[]>> = {
  queued: [{ to: 'eligible', label: 'Take out of the queue' }],
  connected: [{ to: 'qualified', label: 'Mark qualified' }, { to: 'follow_up', label: 'Needs follow-up' }, { to: 'lost', label: 'Mark lost' }],
  qualified: [{ to: 'visit_booked', label: 'Visit booked' }, { to: 'follow_up', label: 'Needs follow-up' }, { to: 'lost', label: 'Mark lost' }],
  follow_up: [{ to: 'visit_booked', label: 'Visit booked' }, { to: 'lost', label: 'Mark lost' }],
  visit_booked: [{ to: 'visit_completed', label: 'Visit done' }, { to: 'follow_up', label: 'Visit missed' }],
  visit_completed: [{ to: 'won', label: 'Mark won' }, { to: 'lost', label: 'Mark lost' }],
  lost: [{ to: 'follow_up', label: 'Reopen' }],
};

export const BLOCKER_LABEL: Record<string, string> = {
  demo_workspace: 'Demo account: nobody is ever contacted',
  on_do_not_contact_list: 'On a do-not-contact list',
  lead_closed: 'The lead is closed',
  duplicate_not_reviewed: 'Possible duplicate waiting for review',
  duplicate_lead: 'Confirmed duplicate',
  no_consent: 'No consent on record',
  opted_out: 'Opted out',
  no_phone: 'No phone number',
  no_email: 'No email address',
  time_zone_unknown: 'Set the time zone for this foreign number',
  quiet_hours: 'Outside calling hours',
  compliance_not_approved: 'Phone calls are not approved yet',
  on_preference_register: 'On the do-not-disturb register',
  preference_check_missing: 'No recent do-not-disturb check',
};

/** These do not stop a lead waiting in the queue; they are checked again when it is taken. */
export const WAITABLE = ['quiet_hours', 'demo_workspace', 'compliance_not_approved', 'preference_check_missing'];

export const COMPLIANCE_LABEL: Record<ComplianceStatus, string> = {
  not_submitted: 'Not submitted',
  documents_pending: 'Documents pending',
  under_review: 'Under review',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
};

export const USE_CASE_LABEL: Record<UseCase, string> = {
  promotional: 'Promotional (sales and offers)',
  service: 'Service (about something they asked for)',
  transactional: 'Transactional (about a payment or order)',
};

export const SCRIPT_LANGUAGE_LABEL: Record<ScriptLanguage, string> = { hi: 'Hindi', mr: 'Marathi', en: 'English', hinglish: 'Hinglish' };

export const DECISION_LABEL: Record<string, string> = {
  approve: 'Approve',
  request_documents: 'Ask for more documents',
  reject: 'Reject',
  suspend: 'Suspend',
  lift_suspension: 'Lift the suspension',
};

export const DECIDED_LABEL: Record<string, string> = {
  approve: 'Approved',
  request_documents: 'Documents requested',
  reject: 'Rejected',
  suspend: 'Suspended',
  lift_suspension: 'Suspension lifted',
};

export const AGENT_STATUS_LABEL: Record<AgentStatus, string> = {
  draft: 'Draft',
  published: 'Published',
  changed: 'Published, with newer changes',
  archived: 'Archived',
};

export const DIRECTION_LABEL: Record<Direction, string> = { outbound: 'Makes calls', inbound: 'Answers calls', both: 'Makes and answers calls' };

export const CALL_STATUS_LABEL: Record<CallStatus, string> = {
  queued: 'Waiting to dial',
  ringing: 'Ringing',
  in_progress: 'In progress',
  completed: 'Completed',
  no_answer: 'No answer',
  busy: 'Busy',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

/** A dash when nobody measured the call. */
export const formatDuration = (seconds: number | null) => (seconds === null ? '—' : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);

export const COMPONENT_LABEL: Record<string, string> = {
  telephony: 'Telephony',
  voice_agent: 'Voice agent',
  speech_to_text: 'Speech recognition',
  text_to_speech: 'Voice generation',
  language_model: 'Language model',
  infrastructure: 'Infrastructure',
  other: 'Other',
};

export const QUOTE_WARNING: Record<string, string> = {
  unverified_rates: 'Some rates are not from a signed quote or invoice, so treat this as an estimate.',
  retired_rates: 'This tier still uses a retired rate.',
  no_telephony_rate: 'No telephony rate is included.',
  no_voice_rate: 'No voice rate is included: add a voice agent, or both speech recognition and voice generation.',
  no_language_model_rate: 'No language model rate is included. Confirm your voice provider covers it.',
  no_infrastructure_rate: 'No infrastructure share is included.',
  loses_money: 'At this price the call loses money.',
};

const IMPORT_NOTES: Record<string, string> = {
  no_usable_phone_or_email: 'No usable phone or email',
  phone_invalid: 'Phone number is not valid',
  phone_lost_by_spreadsheet: 'The spreadsheet shortened the phone number (format the column as text)',
  phone_needs_country_code: 'Phone number needs a country code',
  email_invalid: 'Email address is not valid',
  email_matches_several_leads: 'Email matches several leads',
  possible_duplicate_same_email: 'Same email as another lead with a different number',
  on_do_not_contact_list: 'On the do-not-contact list',
};

export function importNote(code: string): string {
  if (IMPORT_NOTES[code]) return IMPORT_NOTES[code];
  const consent = code.match(/^consent_(voice|whatsapp|email|sms)_(.+)$/);
  if (consent) {
    const channel = CHANNEL_LABEL[consent[1] as Channel];
    if (consent[2] === 'ignored_needs_date_and_source') return `${channel} consent ignored: date and source are both needed`;
    if (consent[2] === 'ignored_person_opted_out') return `${channel} consent ignored: this person opted out earlier`;
    return `${channel} consent not understood (use yes or no)`;
  }
  const shortened = code.match(/^(.+)_shortened$/);
  if (shortened) return 'A long value was shortened';
  return code.replaceAll('_', ' ');
}

export function formatWhen(iso: string | null, timeZone: string): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-IN', { timeZone, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
}

export function formatDay(iso: string | null, timeZone: string): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-IN', { timeZone, day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
}

/** Turns the reason the service stores with a stage change into a sentence for the team. */
export function stageReason(reason: string): string {
  if (reason === 'claimed') return 'Taken from the queue';
  const queued = reason.match(/^queued for (voice|whatsapp|email|sms)$/);
  if (queued) return `Added to the queue: ${CHANNEL_LABEL[queued[1] as Channel]}`;
  const consent = reason.match(/^(voice|whatsapp|email|sms) consent (granted|withdrawn)$/);
  if (consent) return `${CHANNEL_LABEL[consent[1] as Channel]}: ${consent[2] === 'granted' ? 'agreed to contact' : 'opted out'}`;
  const blocked = reason.match(/^blocked: (.+)$/);
  if (blocked) return blocked[1]!.split(', ').map((b) => BLOCKER_LABEL[b] ?? b).join('; ');
  return reason.charAt(0).toUpperCase() + reason.slice(1);
}

export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const toClock = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

export function fromClock(value: string): number {
  const [hours = 0, minutes = 0] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

export const leadName = (lead: { fullName: string | null; phone: string | null; email: string | null }) =>
  lead.fullName ?? lead.phone ?? lead.email ?? 'Unnamed lead';
