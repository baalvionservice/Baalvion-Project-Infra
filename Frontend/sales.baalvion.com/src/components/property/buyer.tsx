'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { addDays, dayAndTime, STATUS_LABEL, todayIn } from '@/components/book/time';
import { Button, Empty, Field, Notice, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import {
  CONFIGURATION_LABEL, CONFIGURATIONS, CURRENCIES, FINANCING_LABEL, floorOf, plain, price, PURPOSE_LABEL, sizeOf, TIMELINE_LABEL,
  type Buyer, type Deal, type Handover, type Match, type Needs, type WaitingHandover,
} from '@/lib/property';
import { CALL_STATUS_LABEL, formatWhen } from '@/lib/text';
import type { AppointmentStatus, CallStatus, LeadDetail } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';
import { Band, DealRow, HandoverRow } from './rows';

const HOLD_DAYS = 7;

type Full = Buyer & {
  visits: { id: string; startsAt: string; status: AppointmentStatus; calendarName: string; source: string }[];
  calls: { id: string; startedAt: string; direction: 'inbound' | 'outbound'; status: CallStatus; summary: string | null }[];
};

const choices = (labels: Record<string, string>) => (
  <>
    <option value="">Not asked yet</option>
    {Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
  </>
);

function NeedsForm({ profile, url, onSaved }: { profile: Needs | null; url: string; onSaved: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? '').trim();
    const figure = (name: string) => read(name).replace(/[,\s]/g, '') || null;
    const body = {
      configurations: form.getAll('configurations'), budgetMin: figure('budgetMin'), budgetMax: figure('budgetMax'), currency: read('currency'),
      area: read('area'), timeline: read('timeline') || null, financing: read('financing') || null, purpose: read('purpose') || null,
      callback: read('callback'), nextStep: read('nextStep'), nextStepOn: read('nextStepOn') || null,
    };
    setSaved(false);
    void run(async () => {
      await api(`${url}/needs`, { method: 'PUT', body });
      await onSaved();
    }).then(setSaved);
  }

  return (
    <form onSubmit={save} className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
      <fieldset className="sm:col-span-2 lg:col-span-3">
        <legend className="mb-1.5 text-[13px] font-medium text-ink">Looking for</legend>
        <div className="flex flex-wrap gap-x-4">
          {CONFIGURATIONS.map((c) => (
            <label key={c} className="flex min-h-11 items-center gap-2">
              <input type="checkbox" name="configurations" value={c} defaultChecked={profile?.configurations.includes(c)} className="h-4 w-4 accent-[rgb(var(--accent))]" />
              {CONFIGURATION_LABEL[c]}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Budget from"><input name="budgetMin" inputMode="decimal" defaultValue={plain(profile?.budgetMin ?? null)} className="control" /></Field>
      <Field label="Budget up to" hint="The full number"><input name="budgetMax" inputMode="decimal" defaultValue={plain(profile?.budgetMax ?? null)} className="control" /></Field>
      <Field label="Currency"><select name="currency" defaultValue={profile?.currency ?? 'INR'} className="control">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
      <Field label="Preferred areas" hint="Separate with commas"><input name="area" maxLength={200} defaultValue={profile?.area} className="control" /></Field>
      <Field label="When they want to buy"><select name="timeline" defaultValue={profile?.timeline ?? ''} className="control">{choices(TIMELINE_LABEL)}</select></Field>
      <Field label="How they will pay"><select name="financing" defaultValue={profile?.financing ?? ''} className="control">{choices(FINANCING_LABEL)}</select></Field>
      <Field label="What it is for"><select name="purpose" defaultValue={profile?.purpose ?? ''} className="control">{choices(PURPOSE_LABEL)}</select></Field>
      <Field label="Best time to ring"><input name="callback" maxLength={200} defaultValue={profile?.callback} className="control" /></Field>
      <Field label="Next step"><input name="nextStep" maxLength={300} defaultValue={profile?.nextStep} className="control" /></Field>
      <Field label="Do it on"><input type="date" name="nextStepOn" defaultValue={profile?.nextStepOn ?? ''} className="control" /></Field>
      {error && <div className="sm:col-span-2 lg:col-span-3"><Notice tone="error">{error}</Notice></div>}
      <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-3">
        <Button type="submit" tone="primary" busy={busy}>Save what they need</Button>
        {saved && <span role="status" className="text-accent">Saved</span>}
      </div>
    </form>
  );
}

function MatchRow({ home, canHold, url, onChanged }: { home: Match; canHold: boolean; url: string; onChanged: () => Promise<void> }) {
  const { workspace } = useWorkspace();
  const { busy, error, run } = useAction();
  const [holding, setHolding] = useState(false);
  const today = todayIn(workspace.timezone);

  function hold(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const holdUntil = String(new FormData(event.currentTarget).get('holdUntil'));
    void run(async () => {
      try {
        await api(`${url}/bookings`, { method: 'POST', body: { unitId: home.id, holdUntil } });
      } finally {
        await onChanged();
      }
    });
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
      <div className="min-w-0 flex-1 basis-56">
        <p><span className="name mr-2">{home.projectName}, {home.code}</span></p>
        <p className="text-[13px]">{[CONFIGURATION_LABEL[home.configuration], sizeOf(home.areaSqft), floorOf(home.floor), home.locality].filter(Boolean).join(' · ')}</p>
        <p className="text-[13px]"><span className="font-medium text-ink">{price(home.currency, home.price)}</span>
          {home.inArea && <span className="ml-3 text-accent">In their area</span>}
          {!home.approved && <span className="ml-3 text-warn">Price not approved for the assistant</span>}
        </p>
      </div>
      {canHold && !holding && <Button onClick={() => setHolding(true)}>Hold for them</Button>}
      {holding && (
        <form onSubmit={hold} className="flex flex-wrap items-end gap-2">
          <Field label="Hold until"><input type="date" name="holdUntil" required min={today} defaultValue={addDays(today, HOLD_DAYS)} className="control w-44" /></Field>
          <Button type="submit" tone="primary" busy={busy}>Hold</Button>
          <Button onClick={() => setHolding(false)}>Not yet</Button>
        </form>
      )}
      {error && <div className="w-full"><Notice tone="error">{error}</Notice></div>}
    </li>
  );
}

function HandOver({ handoffs, lead, url, onChanged }: { handoffs: Handover[]; lead: LeadDetail; url: string; onChanged: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  const waiting = handoffs.some((h) => h.status !== 'done');

  function open(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const reason = String(new FormData(element).get('reason')).trim();
    void run(async () => {
      await api(`${url}/handoffs`, { method: 'POST', body: { reason } });
      element.reset();
      await onChanged();
    });
  }

  const shown = (h: Handover): WaitingHandover => ({ ...h, fullName: lead.fullName, phone: lead.phone, stage: lead.stage });

  return (
    <Panel title="Salesperson" note="Who should look after this buyer in person">
      {handoffs.length > 0 && <ul className="divide-y divide-line">{handoffs.map((h) => <HandoverRow key={h.id} handover={shown(h)} onChanged={onChanged} named={false} />)}</ul>}
      {!waiting && (
        <form onSubmit={open} className="flex flex-wrap items-end gap-2 border-t border-line p-4">
          <div className="min-w-0 flex-1 basis-56"><Field label="Why a salesperson is needed"><input name="reason" required minLength={2} maxLength={500} className="control" /></Field></div>
          <Button type="submit" busy={busy}>Hand over</Button>
        </form>
      )}
      {error && <div className="p-4"><Notice tone="error">{error}</Notice></div>}
    </Panel>
  );
}

interface EmailState {
  canEmail: boolean;
  reasons: string[];
  sending: boolean;
  sent: { id: string; status: 'sent' | 'queued' | 'failed'; sentAt: string }[];
}

function EmailHomes({ url, onChanged }: { url: string; onChanged: () => Promise<void> }) {
  const { workspace } = useWorkspace();
  const { data, reload } = useLoad(useCallback(() => api<EmailState>(`${url}/email`), [url]));
  const { busy, error, run } = useAction();
  if (!data) return null;
  const when = (iso: string) => formatWhen(iso, workspace.timezone);

  return (
    <Panel title="Email the homes that suit them" note="Only approved, free homes, and only to a buyer who agreed to email">
      <div className="space-y-3 p-4">
        {data.sent.length > 0 && (
          <ul className="text-[13px]">{data.sent.map((s) => <li key={s.id}>{s.status === 'queued' ? 'Queued to send' : 'Sent'} {when(s.sentAt)}</li>)}</ul>
        )}
        {data.reasons.length > 0 && <Notice tone="warn"><ul>{data.reasons.map((r) => <li key={r}>{r}</li>)}</ul></Notice>}
        {!data.sending && data.canEmail && <Notice tone="warn">Email sending is not set up on the server yet, so this would not reach anyone.</Notice>}
        {error && <Notice tone="error">{error}</Notice>}
        <Button
          tone="primary"
          busy={busy}
          disabled={!data.canEmail || !data.sending}
          onClick={() => void run(async () => {
            try {
              await api(`${url}/email-homes`, { method: 'POST' });
            } finally {
              await reload();
              await onChanged();
            }
          })}
        >
          Send the email
        </Button>
      </div>
    </Panel>
  );
}

/** Everything about one property buyer that other kinds of business do not keep. */
export function BuyerPanels({ lead, onLeadChanged }: { lead: LeadDetail; onLeadChanged: () => Promise<void> }) {
  const { workspace, base, path } = useWorkspace();
  const url = `${base}/property/buyers/${lead.id}`;
  const load = useCallback(async () => {
    const [buyer, deals] = await Promise.all([api<Full>(url), api<Deal[]>(`${url}/bookings`)]);
    return { buyer, deals };
  }, [url]);
  const { data, error, reload } = useLoad(load);
  const changed = async () => {
    await Promise.all([reload(), onLeadChanged()]);
  };

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return null;
  const { buyer, deals } = data;
  const canHold = !['lost', 'do_not_contact'].includes(lead.stage);

  return (
    <>
      {buyer.score.points > 0 && (
        <Notice>
          <span className="mr-3"><Band score={buyer.score} /></span>
          {buyer.score.reasons.join(' · ')}
        </Notice>
      )}
      <Panel title="What they are looking for" note="Filled in by your team, or by the assistant from what the buyer said on a call">
        <NeedsForm key={JSON.stringify(buyer.profile)} profile={buyer.profile} url={url} onSaved={changed} />
      </Panel>
      {deals.length > 0 && (
        <Panel title="Their bookings"><ul className="divide-y divide-line">{deals.map((d) => <DealRow key={d.id} deal={d} />)}</ul></Panel>
      )}
      <EmailHomes url={url} onChanged={changed} />
      <Panel title="Homes that suit them" note="Free homes of the kind and price they gave">
        {!buyer.profile && <Empty>Save what they are looking for to see homes that suit them.</Empty>}
        {buyer.profile && buyer.matches.length === 0 && <Empty>No free home fits that. <Link href={`${path}/homes`} className="link">See all homes</Link></Empty>}
        {buyer.matches.length > 0 && <ul className="divide-y divide-line">{buyer.matches.map((m) => <MatchRow key={m.id} home={m} canHold={canHold} url={url} onChanged={changed} />)}</ul>}
      </Panel>
      <HandOver handoffs={buyer.handoffs} lead={lead} url={url} onChanged={changed} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel title="Site visits">
          {buyer.visits.length === 0 ? <Empty>None yet. <Link href={`${path}/appointments`} className="link">Book a visit</Link></Empty> : (
            <ul className="divide-y divide-line">
              {buyer.visits.map((v) => (
                <li key={v.id} className="px-5 py-3">
                  <span className="font-medium text-ink">{dayAndTime(v.startsAt, workspace.timezone)}</span>
                  <span className="block text-[13px] text-muted">{STATUS_LABEL[v.status]} · {v.calendarName}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Calls">
          {buyer.calls.length === 0 ? <Empty>No calls yet.</Empty> : (
            <ul className="divide-y divide-line">
              {buyer.calls.map((c) => (
                <li key={c.id} className="px-5 py-3">
                  <Link href={`${path}/records/${c.id}`} className="link">{dayAndTime(c.startedAt, workspace.timezone)}</Link>
                  <span className="block text-[13px] text-muted">{c.direction === 'inbound' ? 'They rang' : 'We rang'} · {CALL_STATUS_LABEL[c.status]}</span>
                  {c.summary && <p className="break-words text-[13px]">{c.summary}</p>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
