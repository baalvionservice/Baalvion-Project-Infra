import { CALL_STATUS_LABEL, formatWhen, STAGE_LABEL } from './text';
import type { CallStatus, Stage } from './types';

export type CampaignStatus = 'draft' | 'running' | 'paused' | 'finished' | 'stopped';
export const CAMPAIGN_LABEL: Record<CampaignStatus, string> = { draft: 'Not started', running: 'Running', paused: 'Paused', finished: 'Finished', stopped: 'Stopped' };

export interface Counts {
  total: number;
  waiting: number;
  calling: number;
  blocked: number;
  done: number;
  dialled: number;
  spoken: number;
  wantPerson: number;
  visitBooked: number;
  interested: number;
  notInterested: number;
  callBack: number;
  wrongPerson: number;
}

export interface CampaignRow extends Counts {
  id: string;
  name: string;
  agentName: string;
  status: CampaignStatus;
}

export interface Person {
  leadId: string;
  name: string | null;
  phone: string | null;
  stage: Stage;
  state: 'waiting' | 'calling' | 'done' | 'blocked';
  note: string;
  attempts: number;
  callId: string | null;
  callStatus: CallStatus | null;
  durationSeconds: number | null;
  summary: string | null;
  lastSaid: string | null;
  wantsPerson: string | null;
  visitAt: string | null;
  outcome: 'interested' | 'not_interested' | 'call_back' | 'wrong_person' | null;
  callbackAt: string | null;
}

export interface Campaign {
  id: string;
  name: string;
  agentName: string;
  status: CampaignStatus;
  lines: number;
  linesInUse: number;
  sourceName: string | null;
  note: string;
  declaration: string;
  figures: Counts;
  people: Person[];
  readiness: { obstacles: string[]; canRing: number; reasons: { reason: string; count: number }[] } | null;
  estimate: { minutes: number; secondsPerCall: number; measured: boolean } | null;
}

export const STATE_LABEL = { waiting: 'Waiting', calling: 'On a call', done: 'Finished', blocked: 'Cannot be rung' };

export const OUTCOME_LABEL = { interested: 'Interested', not_interested: 'Not interested', call_back: 'Asked to be rung back', wrong_person: 'Wrong person or number' };

const dayOf = (iso: string, timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(iso));

/** Names a calendar day the way a salesperson says it. */
export function dayName(day: string, today: string) {
  const diff = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === 2) return 'Day after tomorrow';
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
}

/** People with a visit or appointment, grouped by the day they are coming, earliest first. */
export function comingByDay(people: Person[], timeZone: string) {
  const days = new Map<string, Person[]>();
  for (const p of people.filter((x) => x.visitAt).sort((a, b) => Date.parse(a.visitAt!) - Date.parse(b.visitAt!))) {
    const day = dayOf(p.visitAt!, timeZone);
    days.set(day, [...(days.get(day) ?? []), p]);
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, list]) => ({ day, list }));
}

export const toRingBack = (people: Person[]) => people.filter((p) => p.outcome === 'call_back' && p.callbackAt && p.state !== 'done')
  .sort((a, b) => Date.parse(a.callbackAt!) - Date.parse(b.callbackAt!));

export function resultOf(person: Person) {
  if (person.state === 'blocked') return STATE_LABEL.blocked;
  if (person.state === 'calling') return STATE_LABEL.calling;
  if (!person.callStatus) return STATE_LABEL[person.state];
  return person.callStatus === 'completed' ? 'Spoke' : CALL_STATUS_LABEL[person.callStatus];
}

/** A spreadsheet runs a cell that starts with = or @. Those are written as plain text. */
const cell = (value: string | number | null) => {
  const text = String(value ?? '');
  const safe = /^[=@\t\r]/.test(text) || /^[+-](?!\d+$)/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
};

export const toCsv = (rows: (string | number | null)[][]) => rows.map((row) => row.map(cell).join(',')).join('\r\n');

export function download(filename: string, csv: string) {
  // The mark at the start makes spreadsheets read Hindi and other scripts correctly.
  const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  link.click();
  URL.revokeObjectURL(url);
}

export const reportRows = (campaign: Campaign, timeZone: string) => [
  ['Name', 'Phone', 'Result', 'What they decided', 'Rung back at', 'Times rung', 'Seconds talked', 'Stage', 'Wants a person', 'Site visit or appointment', 'Summary', 'Last thing they said', 'Note'],
  ...campaign.people.map((p) => [
    p.name, p.phone, resultOf(p), p.outcome ? OUTCOME_LABEL[p.outcome] : '', formatWhen(p.callbackAt, timeZone), p.attempts, p.durationSeconds, STAGE_LABEL[p.stage], p.wantsPerson,
    formatWhen(p.visitAt, timeZone), p.summary, p.lastSaid, p.note,
  ]),
];
