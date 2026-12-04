import type { AppointmentStatus } from '@/lib/types';

export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  booked: 'Booked',
  needs_new_time: 'Needs a new time',
  attended: 'Came',
  missed: 'Did not come',
  cancelled: 'Cancelled',
};

/** Today's date as the business's own clock has it. */
export const todayIn = (timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());

export const addDays = (day: string, count: number) => new Date(Date.parse(`${day}T00:00:00Z`) + count * 86_400_000).toISOString().slice(0, 10);

export const longDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

export const timeIn = (iso: string, timeZone: string) => new Date(iso).toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' });

export const dayAndTime = (iso: string, timeZone: string) =>
  `${new Date(iso).toLocaleDateString('en-GB', { timeZone, weekday: 'short', day: 'numeric', month: 'short' })}, ${timeIn(iso, timeZone)}`;
