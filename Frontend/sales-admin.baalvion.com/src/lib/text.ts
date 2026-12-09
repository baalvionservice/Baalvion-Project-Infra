import type { CallStatus, ComplianceStatus, ScriptLanguage, UseCase } from './types';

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

export function formatWhen(iso: string | null, timeZone: string): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-IN', { timeZone, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
}

export const count = (n: number, word: string, many = `${word}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? word : many}`;

/** One line per currency, since amounts in different currencies cannot be added. */
export const formatTotals = (totals: { currency: string; amount: string }[]) =>
  totals.length ? totals.map((t) => formatMoney(t.currency, t.amount)).join(' · ') : 'None';
