'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { Loading, SignedIn } from '@/components/gate';
import { InviteLink } from '@/components/inviteLink';
import { Button, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { CUSTOMER_STATUS_LABEL, formatDate } from '@/lib/text';
import type { Customer, CustomerStatus, Me, NewInvite, SalesOptions, SalesTeam } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

const OPEN_STATUSES: CustomerStatus[] = ['visited', 'interested', 'not_interested'];

function Demos({ options }: { options: SalesOptions }) {
  const router = useRouter();
  const { busy, error, run } = useAction();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const industry = new FormData(event.currentTarget).get('industry');
    void run(async () => {
      const made = await api<{ workspaceId: string }>('/sales/demo', { method: 'POST', body: { industry } });
      router.push(`/w/${made.workspaceId}/agents`);
    });
  }

  return (
    <Panel title="Show a demo">
      <form onSubmit={submit} className="grid items-end gap-3 p-4 sm:grid-cols-[1fr_auto]">
        <Field label="Kind of business">
          <select name="industry" className="control">{options.industries.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</select>
        </Field>
        <Button type="submit" busy={busy}>Open demo</Button>
        {error && <div className="sm:col-span-2"><Notice tone="error">{error}</Notice></div>}
      </form>
      <p className="px-4 pb-4 text-[13px] text-muted">A practice account with an assistant and invented contacts. Nobody in it can be called.</p>
    </Panel>
  );
}

function AddBusiness({ options, onAdded }: { options: SalesOptions; onAdded: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  const [country, setCountry] = useState('IN');
  const code = options.countries.find((c) => c.id === country)?.callingCode;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const text = (key: string) => String(form.get(key) ?? '').trim();
    void run(async () => {
      await api('/sales/customers', {
        method: 'POST',
        body: {
          businessName: text('businessName'),
          industry: text('industry'),
          contactName: text('contactName'),
          contactPhone: text('contactPhone') || undefined,
          country,
          area: text('area'),
          notes: text('notes') || undefined,
        },
      });
      element.reset();
      setCountry('IN');
      await onAdded();
    });
  }

  return (
    <Panel title="Add a business you visited">
      <form onSubmit={submit} className="grid gap-4 p-4 sm:grid-cols-2">
        <Field label="Business name"><input name="businessName" required minLength={2} maxLength={120} className="control" /></Field>
        <Field label="Kind of business">
          <select name="industry" className="control">{options.industries.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</select>
        </Field>
        <Field label="Person you met"><input name="contactName" required minLength={2} maxLength={120} className="control" /></Field>
        <Field label="Their phone" hint={country === 'IN' ? 'Optional' : `Optional. Start with +${code}`}><input name="contactPhone" type="tel" maxLength={30} className="control" /></Field>
        <Field label="Country">
          <select value={country} onChange={(e) => setCountry(e.target.value)} className="control">{options.countries.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
        </Field>
        <Field label="Area or city"><input name="area" required minLength={2} maxLength={80} className="control" /></Field>
        <div className="sm:col-span-2"><Field label="Notes"><textarea name="notes" maxLength={2000} rows={2} className="control py-2" /></Field></div>
        {error && <div className="sm:col-span-2"><Notice tone="error">{error}</Notice></div>}
        <div className="sm:col-span-2"><Button type="submit" tone="primary" busy={busy}>Add business</Button></div>
      </form>
    </Panel>
  );
}

function Business({ customer, options, team, onChanged }: { customer: Customer; options: SalesOptions; team: SalesTeam['people']; onChanged: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  const [invite, setInvite] = useState<NewInvite | null>(null);
  const joined = customer.status === 'joined';
  const label = (list: { id: string; label: string }[], id: string) => list.find((x) => x.id === id)?.label ?? id;

  const change = (body: Record<string, string>) => run(async () => {
    await api(`/sales/customers/${customer.id}`, { method: 'PATCH', body });
    if (body.salespersonId) setInvite(null);
    await onChanged();
  });

  const makeLink = () => run(async () => {
    setInvite(await api<NewInvite>(`/sales/customers/${customer.id}/invitation`, { method: 'POST' }));
    await onChanged();
  });

  return (
    <li className="border-b border-line px-4 py-4 last:border-b-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">{customer.businessName}</h3>
          <p className="text-[13px] text-muted">
            {label(options.industries, customer.industry)} · {customer.area}, {label(options.countries, customer.country)}
          </p>
          <p className="mt-1 break-words">{customer.contactName}{customer.contactPhone && <> · <a href={`tel:${customer.contactPhone}`} className="link font-mono">{customer.contactPhone}</a></>}</p>
          {customer.notes && <p className="mt-1 whitespace-pre-line break-words text-muted">{customer.notes}</p>}
          {team.length > 0 && <p className="mt-1 text-[13px] text-muted">Handled by {customer.salespersonName ?? 'platform staff'}</p>}
          {!joined && customer.invitationExpiresAt && !invite && <p className="mt-1 text-[13px] text-muted">Link sent. It works until {formatDate(customer.invitationExpiresAt)}.</p>}
        </div>
        {joined ? (
          <span className="border-l-[3px] border-teal pl-2 text-[13px] font-medium text-ink">{CUSTOMER_STATUS_LABEL.joined}</span>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label={`Status of ${customer.businessName}`} value={customer.status} disabled={busy} onChange={(e) => void change({ status: e.target.value })} className="control w-40">
              {OPEN_STATUSES.map((s) => <option key={s} value={s}>{CUSTOMER_STATUS_LABEL[s]}</option>)}
            </select>
            <Button onClick={() => void makeLink()} busy={busy}>{customer.invitationExpiresAt ? 'New sign-up link' : 'Sign-up link'}</Button>
          </div>
        )}
      </div>
      {team.length > 0 && (
        <select aria-label={`Give ${customer.businessName} to`} value="" disabled={busy} onChange={(e) => void change({ salespersonId: e.target.value })} className="control mt-2 w-56">
          <option value="" disabled>Give to someone else…</option>
          {team.filter((p) => p.userId !== customer.salespersonId).map((p) => <option key={p.userId} value={p.userId}>{p.name}</option>)}
        </select>
      )}
      {invite && !joined && <div className="mt-3"><InviteLink invite={invite} who={customer.contactName} /></div>}
      {error && <div className="mt-3"><Notice tone="error">{error}</Notice></div>}
    </li>
  );
}

function Desk({ me }: { me: Me }) {
  const [area, setArea] = useState('');
  const loadOptions = useCallback(() => api<SalesOptions>('/sales/options'), []);
  const loadList = useCallback(() => api<Customer[]>('/sales/customers'), []);
  // Only platform staff may list the team, which they need to move a business between people.
  const loadTeam = useCallback(async () => (me.isOperator ? (await api<SalesTeam>('/platform/sales')).people : []), [me.isOperator]);
  const options = useLoad(loadOptions);
  const list = useLoad(loadList);
  const team = useLoad(loadTeam);
  const error = options.error ?? list.error ?? team.error;

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!options.data || !list.data || !team.data) return <Loading />;

  const areas = [...new Set(list.data.map((c) => c.area))].sort((a, b) => a.localeCompare(b));
  const shown = area ? list.data.filter((c) => c.area === area) : list.data;

  return (
    <div className="space-y-6">
      <section className="panel">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="font-display text-[15px] font-semibold">Businesses ({shown.length})</h2>
          {areas.length > 1 && (
            <select aria-label="Area" value={area} onChange={(e) => setArea(e.target.value)} className="control w-48">
              <option value="">All areas</option>
              {areas.map((a) => <option key={a}>{a}</option>)}
            </select>
          )}
        </div>
        {shown.length === 0 && <p className="p-4 text-muted">No businesses yet. Add the first one below.</p>}
        <ul>{shown.map((c) => <Business key={c.id} customer={c} options={options.data!} team={team.data!} onChanged={list.reload} />)}</ul>
      </section>
      <AddBusiness options={options.data} onAdded={list.reload} />
      <Demos options={options.data} />
    </div>
  );
}

function Sales() {
  const { isOperator, signOut } = useAuth();
  const load = useCallback(() => api<Me>('/me'), []);
  const { data, error } = useLoad(load);

  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <PageHeader
        title="Sales desk"
        note={data?.salesperson ? `${data.salesperson.name} · ${data.salesperson.areas.join(', ')}` : undefined}
        actions={
          <p className="flex items-center gap-5">
            {isOperator && <Link href="/platform/team" className="link">Sales team</Link>}
            <Link href="/?choose=1" className="link">Accounts</Link>
            <Button onClick={() => void signOut()}>Sign out</Button>
          </p>
        }
      />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (data.isOperator || data.salesperson ? <Desk me={data} /> : <Notice>This page is for the Baalvion sales team.</Notice>)}
    </main>
  );
}

export default function SalesPage() {
  return (
    <SignedIn>
      <Sales />
    </SignedIn>
  );
}
