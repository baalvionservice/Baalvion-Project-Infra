import { formatDay, formatMoney } from './text';
import type { Stage } from './types';

export const CONFIGURATION_LABEL = {
  '1rk': '1 RK', '1bhk': '1 BHK', '2bhk': '2 BHK', '3bhk': '3 BHK', '4bhk': '4 BHK or larger',
  villa: 'Villa', plot: 'Plot', shop: 'Shop', office: 'Office',
};
export type Configuration = keyof typeof CONFIGURATION_LABEL;
export const CONFIGURATIONS = Object.keys(CONFIGURATION_LABEL) as Configuration[];

export const CURRENCIES = ['INR', 'USD', 'AED', 'SAR', 'QAR', 'NPR', 'SGD', 'GBP', 'CAD', 'AUD'];

export const TIMELINE_LABEL = { now: 'Now', '3_months': 'Within 3 months', '6_months': 'Within 6 months', '12_months': 'Within a year', later: 'Later' };
export const FINANCING_LABEL = { own_funds: 'Own funds', loan_approved: 'Loan approved', loan_needed: 'Needs a loan', not_sure: 'Not sure yet' };
export const PURPOSE_LABEL = { own_use: 'To live in or use', investment: 'Investment' };
export const BAND_LABEL = { hot: 'Ring first', warm: 'Worth a call', early: 'Early days' };

export const UNIT_STATUS_LABEL = { available: 'Free', held: 'On hold', booked: 'Booked', sold: 'Sold', withdrawn: 'Not for sale' };
export const DEAL_LABEL = { held: 'On hold', booked: 'Booked', agreement: 'Agreement', completed: 'Completed', cancelled: 'Cancelled' };
export const DEAL_STEPS = ['held', 'booked', 'agreement', 'completed'] as const;
export const NEXT_STEP_LABEL = { held: 'Mark booked', booked: 'Agreement signed', agreement: 'Mark completed' };
export const CHECKLIST_LABEL = {
  identity_documents: 'Identity documents received',
  booking_form: 'Booking form signed',
  agreement_signed: 'Agreement signed',
  registration: 'Registration done',
  loan_disbursed: 'Loan paid out',
  keys_handed_over: 'Keys handed over',
};
export const REQUEST_LABEL = { handover: 'Handover', document: 'Paperwork', payment: 'Payment', defect: 'Repair', question: 'Question' };

export interface Score {
  points: number;
  band: keyof typeof BAND_LABEL;
  reasons: string[];
}

export interface PropertyProject {
  id: string;
  name: string;
  city: string;
  locality: string;
  registrationNumber: string;
  possessionNote: string;
  description: string;
  homes: number;
  available: number;
  quotable: number;
  taken: number;
  sold: number;
}

export interface Home {
  id: string;
  projectId: string;
  projectName: string;
  code: string;
  configuration: Configuration;
  areaSqft: string | null;
  price: string | null;
  currency: string;
  floor: string;
  note: string;
  status: keyof typeof UNIT_STATUS_LABEL;
  approvedAt: string | null;
  inDeal: boolean;
}

export interface Match extends Pick<Home, 'id' | 'code' | 'configuration' | 'areaSqft' | 'price' | 'currency' | 'floor' | 'projectName'> {
  locality: string;
  city: string;
  approved: boolean;
  inArea: boolean;
}

export interface Needs {
  configurations: Configuration[];
  budgetMin: string | null;
  budgetMax: string | null;
  currency: string;
  area: string;
  timeline: keyof typeof TIMELINE_LABEL | null;
  financing: keyof typeof FINANCING_LABEL | null;
  purpose: keyof typeof PURPOSE_LABEL | null;
  callback: string;
  nextStep: string;
  nextStepOn: string | null;
}

export interface Handover {
  id: string;
  leadId: string;
  callId: string | null;
  reason: string;
  status: 'open' | 'taken' | 'done';
  outcome: string;
  takenBy: string | null;
  takenByName: string | null;
  createdAt: string;
}

export interface WaitingHandover extends Handover {
  fullName: string | null;
  phone: string | null;
  stage: Stage;
}

export interface Buyer {
  profile: Needs | null;
  score: Score;
  matches: Match[];
  handoffs: Handover[];
}

export interface RankedBuyer {
  id: string;
  fullName: string | null;
  phone: string | null;
  email: string | null;
  source: string | null;
  stage: Stage;
  configurations: Configuration[] | null;
  budgetMax: string | null;
  currency: string | null;
  timeline: keyof typeof TIMELINE_LABEL | null;
  matches: number;
  score: Score;
}

export interface Deal {
  id: string;
  leadId: string;
  fullName: string | null;
  phone: string | null;
  unitId: string;
  code: string;
  configuration: Configuration;
  projectName: string;
  listPrice: string | null;
  status: keyof typeof DEAL_LABEL;
  holdUntil: string | null;
  holdExpired: boolean;
  agreedPrice: string | null;
  currency: string;
  tokenAmount: string | null;
  tokenReference: string;
  tokenOn: string | null;
  checklist: (keyof typeof CHECKLIST_LABEL)[];
  cancelReason: string;
}

export interface ServiceRequest {
  id: string;
  dealId: string;
  kind: keyof typeof REQUEST_LABEL;
  detail: string;
  dueOn: string | null;
  status: 'open' | 'done';
  resolution: string;
}

export interface OpenRequest extends ServiceRequest {
  fullName: string | null;
  phone: string | null;
  code: string;
  projectName: string;
}

export interface Overview {
  homes: { total: number; available: number; quotable: number; held: number; booked: number; sold: number };
  handoffs: { open: number; taken: number };
  priority: RankedBuyer[];
  stepsDue: { leadId: string; fullName: string | null; phone: string | null; nextStep: string; nextStepOn: string }[];
  deals: Deal[];
  requests: { open: number; overdue: number };
}

export interface SourceRow {
  source: string;
  buyers: number;
  spokenTo: number;
  visitBooked: number;
  visited: number;
  bought: number;
}

/** Amounts are stored with two decimals; whole ones are shown without them. */
export function price(currency: string, amount: string | null) {
  if (amount === null) return 'Price not written';
  const grouped = formatMoney(currency, amount);
  if (currency !== 'INR' && currency !== 'NPR') return grouped;
  // Lakhs and crores: the last three digits, then pairs.
  const [whole = '0', fraction = ''] = amount.split('.');
  const head = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${currency} ${head ? `${head},` : ''}${whole.slice(-3)}${/[1-9]/.test(fraction) ? `.${fraction}` : ''}`;
}

export const plain = (amount: string | null) => (amount ?? '').replace(/\.00$/, '');

/** A bare number in the floor box means a floor; anything else already says what it is. */
export const floorOf = (floor: string) => (/^\d+$/.test(floor) ? `floor ${floor}` : floor);

export const sizeOf = (areaSqft: string | null) => (areaSqft === null ? '' : `${plain(areaSqft)} sq ft`);

/** A calendar date with no time, which must not shift with the reader's zone. */
export const date = (day: string | null) => formatDay(day && `${day}T12:00:00Z`, 'UTC');

export const wants = ({ configurations, budgetMax, currency, timeline }: Pick<RankedBuyer, 'configurations' | 'budgetMax' | 'currency' | 'timeline'>) => [
  configurations?.map((c) => CONFIGURATION_LABEL[c]).join(' or '),
  budgetMax && `up to ${price(currency ?? 'INR', budgetMax)}`,
  timeline && TIMELINE_LABEL[timeline].toLowerCase(),
].filter(Boolean).join(' · ');
