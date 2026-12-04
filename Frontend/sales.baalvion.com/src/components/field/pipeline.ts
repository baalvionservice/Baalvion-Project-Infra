import type { Customer } from '@/lib/types';

export type Step = 'visited' | 'interested' | 'link' | 'joined' | 'not_interested';

export const STEP_LABEL: Record<Step, string> = {
  visited: 'Visited',
  interested: 'Interested',
  link: 'Link sent',
  joined: 'Joined',
  not_interested: 'Not interested',
};

/** Where a business stands. A waiting sign-up link counts as its own step. */
export function stepOf(c: Customer): Step {
  if (c.status === 'joined' || c.status === 'not_interested') return c.status;
  return c.invitationExpiresAt ? 'link' : c.status;
}

const DAY = 86_400_000;
const startOfDay = (when: Date) => new Date(when.getFullYear(), when.getMonth(), when.getDate()).getTime();
/** Whole calendar days from today, in the salesperson's own time zone. Negative is in the past. */
export const daysAway = (iso: string, now = new Date()) => Math.round((startOfDay(new Date(iso)) - startOfDay(now)) / DAY);

export const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
export const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export function whenLabel(iso: string) {
  const away = daysAway(iso);
  if (away === 0) return `Today, ${clock(iso)}`;
  if (away === 1) return `Tomorrow, ${clock(iso)}`;
  return `${day(iso)}, ${clock(iso)}`;
}

/** The value a date-and-time box expects, in local time. */
export function toInput(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export const fromInput = (value: string) => (value ? new Date(value).toISOString() : null);

const isOpen = (c: Customer) => c.status === 'visited' || c.status === 'interested';

export const visitsToday = (list: Customer[]) =>
  list.filter((c) => isOpen(c) && c.nextVisitAt && daysAway(c.nextVisitAt) === 0)
    .sort((a, b) => a.nextVisitAt!.localeCompare(b.nextVisitAt!));

export const visitsAhead = (list: Customer[]) =>
  list.filter((c) => isOpen(c) && c.nextVisitAt && daysAway(c.nextVisitAt) > 0)
    .sort((a, b) => a.nextVisitAt!.localeCompare(b.nextVisitAt!));

export interface Chase {
  customer: Customer;
  reason: string;
  action: string;
}

/** What is slipping, most pressing first. Each business appears once, with its first reason. */
export function chases(list: Customer[]): Chase[] {
  const rules: ((c: Customer) => Omit<Chase, 'customer'> | null)[] = [
    (c) => isOpen(c) && c.invitationExpiresAt && daysAway(c.invitationExpiresAt) <= 2
      ? { reason: `Sign-up link ends ${day(c.invitationExpiresAt)}`, action: 'Remind them' } : null,
    (c) => isOpen(c) && c.linkLapsedAt ? { reason: 'Sign-up link ran out', action: 'Send a new one' } : null,
    (c) => isOpen(c) && c.nextVisitAt && daysAway(c.nextVisitAt) < 0
      ? { reason: `Visit planned for ${day(c.nextVisitAt)} has passed`, action: 'Update' } : null,
    (c) => c.status === 'interested' && !c.invitationExpiresAt && !c.nextVisitAt
      ? { reason: 'Interested, with no next step', action: 'Plan it' } : null,
    (c) => c.status === 'joined' && c.joinedAt && daysAway(c.joinedAt) >= -14
      ? { reason: 'Joined lately: help them set up', action: 'Open' } : null,
  ];
  const seen = new Set<string>();
  return rules.flatMap((rule) => list.flatMap((customer) => {
    const hit = seen.has(customer.id) ? null : rule(customer);
    if (!hit) return [];
    seen.add(customer.id);
    return [{ customer, ...hit }];
  }));
}
