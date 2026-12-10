'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { authed } from '@/lib/auth';
import { money } from '@/lib/format';
import { useAuth } from './Auth';
import { VerifyNotice } from './VerifyNotice';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR'];
const STATUSES = ['lead', 'negotiating', 'agreed', 'delivered', 'invoiced', 'paid', 'lost'];
interface Deal { id: number; brand_name: string; title: string; status: string; currency: string; fee_minor: number | null; source: string; due_on: string | null; notes: string | null }
interface Invoice { id: number; number: string; client_name: string; client_address: string | null; currency: string; lines: { description: string; qty: number; unit_minor: number }[]; tax_label: string | null; tax_bps: number; subtotal_minor: number; tax_minor: number; total_minor: number; issue_on: string; due_on: string | null; status: string; notes: string | null; seller: { legal_name: string; address: string | null; tax_id: string | null; payment_instructions: string | null }; paid_minor: number; due_minor: number }
interface Payment { id: number; invoice_id: number | null; deal_id: number | null; amount_minor: number; currency: string; received_on: string; method: string | null; reference: string | null }
type ByCur = Record<string, number>;
interface Report {
  self_reported: { income_received: Record<string, { total_minor: number; by_month: ByCur }>; by_brand: Record<string, ByCur>; outstanding_invoices: ByCur; overdue_invoices: ByCur; pipeline_quoted_not_income: Record<string, ByCur>; deals_by_status: Record<string, number> };
  baalvion_recorded: { earnings: Record<string, { paid_minor: number; unpaid_minor: number }> }; notes: string[];
}
interface Kit { handle: string; published: boolean; display_name: string; tagline: string | null; bio: string | null; country: string | null; languages: string[]; categories: string[]; availability: string; links: { label: string; url: string }[]; past_work: { brand: string; note?: string; url?: string }[]; rates: { label: string; amount_minor: number; currency: string }[]; show_connections: number[] }
interface Enquiry { id: number; from_name: string; from_email: string; company: string | null; budget_note: string | null; message: string; status: string; at: string }
const day = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const amountOf = (minor: number | null) => (minor === null ? '' : (minor / 100).toFixed(2));
const sum = (m: ByCur) => Object.entries(m).map(([c, v]) => money(v, c)).join(' · ') || 'none';

function useCall() {
  const [error, setError] = useState('');
  const run = useCallback(async <T,>(path: string, body?: unknown, method: 'GET' | 'POST' = 'POST'): Promise<T | null> => {
    setError('');
    try { return await authed<T>(`/api/account${path}`, method === 'GET' ? undefined : { method, body: JSON.stringify(body ?? {}) }); }
    catch (e) { setError(e instanceof Error ? e.message : 'That did not work.'); return null; }
  }, []);
  return { error, setError, run };
}

function Deals({ onChange }: { onChange: () => void }) {
  const { error, run } = useCall(); const [items, setItems] = useState<Deal[]>([]); const [limit, setLimit] = useState(0);
  const [media, setMedia] = useState<{ linked: boolean; note?: string; items: { invite_id: number; brand: string; title: string; fee: string; currency: string; imported: boolean }[] } | null>(null);
  const load = useCallback(async () => {
    const r = await run<{ items: Deal[]; limit: number }>('/business/deals', undefined, 'GET'); if (r) { setItems(r.items); setLimit(r.limit); }
    setMedia(await run('/business/baalvion-collaborations', undefined, 'GET'));
  }, [run]);
  useEffect(() => { load(); }, [load]);
  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const f = new FormData(form); const s = (k: string) => String(f.get(k) ?? '').trim();
    if (await run('/business/deals', { brand_name: s('brand_name'), title: s('title'), currency: s('currency'), ...(s('fee') ? { fee: s('fee') } : {}), status: s('status') })) { form.reset(); load(); onChange(); }
  }
  return (
    <div>
      <p className="note" style={{ marginTop: 12 }}>Track every brand conversation. Fees here are what was quoted or agreed: they are not income until you record a payment. {items.length}/{limit} deals used.</p>
      {error && <p role="alert" className="alert bad" style={{ marginTop: 10 }}>{error}</p>}
      <form className="bv-fields" onSubmit={add} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
        <input className="input" name="brand_name" placeholder="Brand" required maxLength={160} aria-label="Brand" />
        <input className="input" name="title" placeholder="What is the deal" required maxLength={200} aria-label="Title" style={{ flex: '1 1 200px' }} />
        <select className="input" name="currency" aria-label="Currency">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
        <input className="input" name="fee" placeholder="Fee, e.g. 1500" inputMode="decimal" aria-label="Fee" style={{ width: 130 }} />
        <select className="input" name="status" aria-label="Status">{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        <button className="btn btn-primary">Add</button>
      </form>
      {items.length === 0 ? <p className="note" style={{ marginTop: 14 }}>No deals yet. Add one above, or turn an enquiry from your media kit into a lead.</p> : (
        <ul style={{ paddingLeft: 0, marginTop: 14 }}>{items.map((d) => (
          <li key={d.id} style={{ listStyle: 'none', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
            <span style={{ flex: '1 1 240px' }}><b>{d.brand_name}</b>: {d.title}<br /><small className="note">{money(d.fee_minor, d.currency)} {d.fee_minor === null ? '' : 'quoted'}{d.due_on ? ` · due ${day(d.due_on)}` : ''}{d.source !== 'manual' ? ` · from ${d.source.replace('_', ' ')}` : ''}</small></span>
            <select className="input" aria-label={`Status of ${d.title}`} value={d.status} onChange={async (e) => { if (await run(`/business/deals/${d.id}`, { status: e.target.value })) { load(); onChange(); } }}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
            <button className="btn btn-quiet" onClick={async () => { if (window.confirm('Delete this deal?') && (await run(`/business/deals/${d.id}/remove`))) load(); }}>Delete</button>
          </li>))}</ul>
      )}
      <h2 style={{ fontSize: 17, marginTop: 22 }}>From the Baalvion Media marketplace</h2>
      {media && !media.linked && <p className="note">{media.note} <a href="https://media.baalvion.com/marketplace">Open the marketplace</a>.</p>}
      {media?.linked && (media.items.length === 0 ? <p className="note">No accepted collaborations yet.</p> : <ul style={{ paddingLeft: 0 }}>{media.items.map((m) => (
        <li key={m.invite_id} style={{ listStyle: 'none', padding: '6px 0', borderBottom: '1px solid var(--line)' }}>{m.brand}: {m.title} ({m.fee} {m.currency}) {m.imported ? <small className="note">already in your deals</small> : <button className="btn" onClick={async () => { if (await run('/business/deals/import', { invite_id: m.invite_id })) { load(); onChange(); } }}>Add to my deals</button>}</li>))}</ul>)}
    </div>
  );
}

function InvoiceSheet({ inv, onClose }: { inv: Invoice; onClose: () => void }) {
  return (
    <section className="tile" style={{ marginTop: 16 }} aria-label={`Invoice ${inv.number}`}>
      <p className="no-print" style={{ display: 'flex', gap: 8 }}><button className="btn btn-primary" onClick={() => window.print()}>Print or save as PDF</button><button className="btn btn-quiet" onClick={onClose}>Close</button></p>
      <h2 style={{ fontSize: 24 }}>Invoice {inv.number} {inv.status !== 'sent' && inv.status !== 'paid' ? `(${inv.status})` : ''}</h2>
      <p style={{ marginTop: 8, whiteSpace: 'pre-line' }}><b>{inv.seller.legal_name}</b>{inv.seller.address ? `\n${inv.seller.address}` : ''}{inv.seller.tax_id ? `\nTax ID: ${inv.seller.tax_id}` : ''}</p>
      <p style={{ marginTop: 8, whiteSpace: 'pre-line' }}><b>Bill to:</b> {inv.client_name}{inv.client_address ? `\n${inv.client_address}` : ''}</p>
      <p style={{ marginTop: 8 }}>Issued {day(inv.issue_on)}{inv.due_on ? ` · Due ${day(inv.due_on)}` : ''}</p>
      <table style={{ width: '100%', marginTop: 12, borderCollapse: 'collapse' }}><thead><tr><th align="left">Description</th><th align="right">Qty</th><th align="right">Unit</th><th align="right">Amount</th></tr></thead>
        <tbody>{inv.lines.map((l, i) => <tr key={i}><td>{l.description}</td><td align="right">{l.qty}</td><td align="right">{money(l.unit_minor, inv.currency)}</td><td align="right">{money(l.qty * l.unit_minor, inv.currency)}</td></tr>)}</tbody></table>
      <p style={{ textAlign: 'right', marginTop: 10 }}>Subtotal {money(inv.subtotal_minor, inv.currency)}<br />{inv.tax_bps > 0 && <>{inv.tax_label || 'Tax'} ({inv.tax_bps / 100}%) {money(inv.tax_minor, inv.currency)}<br /></>}<b>Total {money(inv.total_minor, inv.currency)}</b>{inv.paid_minor > 0 && <><br />Recorded as paid {money(inv.paid_minor, inv.currency)} · Balance {money(inv.due_minor, inv.currency)}</>}</p>
      {inv.seller.payment_instructions && <p style={{ marginTop: 10, whiteSpace: 'pre-line' }}><b>How to pay:</b> {inv.seller.payment_instructions}</p>}
      {inv.notes && <p style={{ marginTop: 8 }}>{inv.notes}</p>}
      <p className="note no-print" style={{ marginTop: 10 }}>This is a document you produce yourself. Baalvion does not send it, collect payment, or check tax rules for your country.</p>
    </section>
  );
}

function Invoices({ onChange }: { onChange: () => void }) {
  const { error, run } = useCall(); const [items, setItems] = useState<Invoice[]>([]); const [deals, setDeals] = useState<Deal[]>([]); const [open, setOpen] = useState<Invoice | null>(null);
  const [profile, setProfile] = useState<{ legal_name: string | null } | null>(null); const [lines, setLines] = useState([{ description: '', qty: '1', unit: '' }]);
  const load = useCallback(async () => {
    setItems((await run<Invoice[]>('/business/invoices', undefined, 'GET')) ?? []); setDeals(((await run<{ items: Deal[] }>('/business/deals', undefined, 'GET'))?.items) ?? []);
    setProfile(await run('/business/profile', undefined, 'GET'));
  }, [run]);
  useEffect(() => { load(); }, [load]);
  async function saveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? '').trim();
    if (await run('/business/profile', { legal_name: s('legal_name'), address: s('address') || undefined, tax_id: s('tax_id') || undefined, payment_instructions: s('payment_instructions') || undefined, default_currency: s('default_currency') })) load();
  }
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const f = new FormData(form); const s = (k: string) => String(f.get(k) ?? '').trim();
    const deal = s('deal_id');
    const r = await run<Invoice>('/business/invoices', {
      ...(deal ? { deal_id: Number(deal) } : { client_name: s('client_name'), currency: s('currency') }), ...(s('client_address') ? { client_address: s('client_address') } : {}),
      lines: lines.map((l) => ({ description: l.description, qty: Number(l.qty) || 1, unit: l.unit })), tax_label: s('tax_label') || undefined, tax_percent: Number(s('tax_percent')) || 0, ...(s('due_on') ? { due_on: s('due_on') } : {}),
    });
    if (r) { form.reset(); setLines([{ description: '', qty: '1', unit: '' }]); setOpen(r); load(); onChange(); }
  }
  const setStatus = async (i: Invoice, status: string) => { if (await run(`/business/invoices/${i.id}/status`, { status })) { load(); onChange(); } };
  async function pay(i: Invoice) {
    const a = window.prompt(`Amount received for ${i.number} (balance ${money(i.due_minor, i.currency)})`, amountOf(i.due_minor)); if (!a) return;
    if (await run('/business/payments', { invoice_id: i.id, amount: a })) { load(); onChange(); }
  }
  return (
    <div>
      {error && <p role="alert" className="alert bad" style={{ marginTop: 10 }}>{error}</p>}
      {open && <InvoiceSheet inv={open} onClose={() => setOpen(null)} />}
      <details style={{ marginTop: 12 }} open={!profile?.legal_name}><summary><b>Your business details</b> (printed on invoices)</summary>
        <form onSubmit={saveProfile} style={{ display: 'grid', gap: 8, marginTop: 8 }}>
          <label>Name on invoices<input className="input" name="legal_name" defaultValue={profile?.legal_name ?? ''} required maxLength={160} /></label>
          <label>Address<textarea className="input" name="address" rows={2} maxLength={500} /></label>
          <label>Tax ID (if you have one)<input className="input" name="tax_id" maxLength={60} /></label>
          <label>How clients should pay you<textarea className="input" name="payment_instructions" rows={2} maxLength={600} /></label>
          <label>Usual currency<select className="input" name="default_currency">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
          <button className="btn">Save details</button></form></details>
      <form className="bv-fields" onSubmit={create} style={{ display: 'grid', gap: 8, marginTop: 14 }}>
        <h3 style={{ fontSize: 17 }}>New invoice</h3>
        <label>For a deal<select className="input" name="deal_id"><option value="">Not linked, I will type the client</option>{deals.filter((d) => d.status !== 'lost').map((d) => <option key={d.id} value={d.id}>{d.brand_name}: {d.title} ({d.currency})</option>)}</select></label>
        <label>Client name (if not linked)<input className="input" name="client_name" maxLength={160} /></label>
        <label>Currency (if not linked)<select className="input" name="currency">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        {lines.map((l, i) => (
          <div key={i} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input className="input" placeholder="Description" aria-label={`Line ${i + 1} description`} value={l.description} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} style={{ flex: '1 1 220px' }} required maxLength={200} />
            <input className="input" placeholder="Qty" aria-label={`Line ${i + 1} quantity`} value={l.qty} inputMode="numeric" onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} style={{ width: 70 }} />
            <input className="input" placeholder="Unit price" aria-label={`Line ${i + 1} unit price`} value={l.unit} inputMode="decimal" onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)))} style={{ width: 120 }} required />
            {lines.length > 1 && <button type="button" className="btn btn-quiet" onClick={() => setLines(lines.filter((_, j) => j !== i))}>Remove</button>}
          </div>))}
        <p><button type="button" className="btn" onClick={() => setLines([...lines, { description: '', qty: '1', unit: '' }])}>Add a line</button></p>
        <label>Tax name (optional)<input className="input" name="tax_label" maxLength={30} placeholder="GST, VAT…" /></label>
        <label>Tax rate, percent<input className="input" name="tax_percent" inputMode="decimal" defaultValue="0" /></label>
        <label>Due date<input className="input" type="date" name="due_on" /></label>
        <label>Client address (optional)<textarea className="input" name="client_address" rows={2} maxLength={500} /></label>
        <button className="btn btn-primary">Create draft invoice</button>
      </form>
      <ul style={{ paddingLeft: 0, marginTop: 16 }}>{items.map((i) => (
        <li key={i.id} style={{ listStyle: 'none', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
          <span style={{ flex: '1 1 220px' }}><b>{i.number}</b> · {i.client_name}<br /><small className="note">{money(i.total_minor, i.currency)} · {i.status}{i.status === 'sent' ? ` · balance ${money(i.due_minor, i.currency)}` : ''}</small></span>
          <button className="btn" onClick={() => setOpen(i)}>View</button>
          {i.status === 'draft' && <button className="btn" onClick={() => setStatus(i, 'sent')}>Mark as sent</button>}
          {i.status === 'sent' && <button className="btn" onClick={() => pay(i)}>Record payment</button>}
          {(i.status === 'draft' || (i.status === 'sent' && i.paid_minor === 0)) && <button className="btn btn-quiet" onClick={() => setStatus(i, 'void')}>Void</button>}
        </li>))}</ul>
    </div>
  );
}

function Payments({ onChange }: { onChange: () => void }) {
  const { error, run } = useCall(); const [items, setItems] = useState<Payment[]>([]);
  const load = useCallback(async () => setItems((await run<Payment[]>('/business/payments', undefined, 'GET')) ?? []), [run]);
  useEffect(() => { load(); }, [load]);
  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const f = new FormData(form); const s = (k: string) => String(f.get(k) ?? '').trim();
    if (await run('/business/payments', { amount: s('amount'), currency: s('currency'), received_on: s('received_on') || undefined, method: s('method') || undefined, reference: s('reference') || undefined })) { form.reset(); load(); onChange(); }
  }
  return (
    <div>
      <p className="note" style={{ marginTop: 12 }}>Money you actually received. These are your own records: Baalvion does not check them against a bank. To record a payment against an invoice, use &quot;Record payment&quot; on the Invoices tab.</p>
      {error && <p role="alert" className="alert bad" style={{ marginTop: 10 }}>{error}</p>}
      <form className="bv-fields" onSubmit={add} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
        <input className="input" name="amount" placeholder="Amount" required inputMode="decimal" aria-label="Amount" style={{ width: 120 }} />
        <select className="input" name="currency" aria-label="Currency">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
        <input className="input" type="date" name="received_on" aria-label="Date received" />
        <input className="input" name="method" placeholder="Method" maxLength={40} aria-label="Method" />
        <input className="input" name="reference" placeholder="Reference" maxLength={80} aria-label="Reference" />
        <button className="btn">Add a payment not linked to an invoice</button>
      </form>
      <ul style={{ paddingLeft: 0, marginTop: 14 }}>{items.map((p) => (
        <li key={p.id} style={{ listStyle: 'none', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
          <span style={{ flex: '1 1 220px' }}><b>{money(p.amount_minor, p.currency)}</b> · {day(p.received_on)}{p.method ? ` · ${p.method}` : ''}{p.reference ? ` · ${p.reference}` : ''}{p.invoice_id ? ' · against an invoice' : ''}</span>
          <button className="btn btn-quiet" onClick={async () => { if (window.confirm('Remove this payment record?') && (await run(`/business/payments/${p.id}/remove`))) { load(); onChange(); } }}>Remove</button>
        </li>))}</ul>
      {items.length === 0 && <p className="note" style={{ marginTop: 12 }}>No payments recorded.</p>}
    </div>
  );
}

function ReportTab({ refresh }: { refresh: number }) {
  const { error, run } = useCall(); const [r, setR] = useState<Report | null>(null);
  const [est, setEst] = useState<{ low_minor: number; high_minor: number; label: string; formula: string } | null>(null);
  useEffect(() => { run<Report>('/business/report', undefined, 'GET').then(setR); }, [run, refresh]);
  async function estimate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    setEst(await run('/business/estimate', { typical_views: Number(f.get('views')), cpm_low: Number(f.get('low')), cpm_high: Number(f.get('high')) }));
  }
  if (!r) return error ? <p role="alert" className="alert bad" style={{ marginTop: 12 }}>{error}</p> : <div className="skeleton" style={{ height: 100, marginTop: 12 }} />;
  const s = r.self_reported;
  return (
    <div>
      <h3 style={{ fontSize: 18, marginTop: 14 }}>Recorded by you, {r.self_reported && new Date().getFullYear()}</h3>
      <div className="tiles" style={{ marginTop: 8 }}>
        <div className="tile"><small>Income received</small><b style={{ fontSize: 18 }}>{sum(Object.fromEntries(Object.entries(s.income_received).map(([c, v]) => [c, v.total_minor])))}</b></div>
        <div className="tile"><small>Unpaid invoices</small><b style={{ fontSize: 18 }}>{sum(s.outstanding_invoices)}</b></div>
        <div className="tile"><small>Overdue</small><b style={{ fontSize: 18 }}>{sum(s.overdue_invoices)}</b></div>
      </div>
      {Object.entries(s.by_brand).map(([c, b]) => <p key={c} className="note">By brand in {c}: {Object.entries(b).map(([n, v]) => `${n} ${money(v, c)}`).join(', ')}</p>)}
      <h3 style={{ fontSize: 17, marginTop: 14 }}>Pipeline (quoted, not income)</h3>
      {Object.keys(s.pipeline_quoted_not_income).length ? Object.entries(s.pipeline_quoted_not_income).map(([c, m]) => <p key={c}>{c}: {Object.entries(m).map(([st, v]) => `${st} ${money(v, c)}`).join(', ')}</p>) : <p className="note">Nothing in the pipeline.</p>}
      <h3 style={{ fontSize: 17, marginTop: 14 }}>Paid through Baalvion Media (recorded by Baalvion)</h3>
      {Object.keys(r.baalvion_recorded.earnings).length ? Object.entries(r.baalvion_recorded.earnings).map(([c, v]) => <p key={c}>{c}: paid {money(v.paid_minor, c)}, not yet paid {money(v.unpaid_minor, c)}</p>) : <p className="note">None. This only fills in if you are a Baalvion Media network creator.</p>}
      <ul style={{ paddingLeft: 18, marginTop: 10 }}>{r.notes.map((n) => <li key={n} className="note">{n}</li>)}</ul>
      <h3 style={{ fontSize: 17, marginTop: 22 }}>What might a sponsored video be worth?</h3>
      <p className="note">Type your own numbers. This is arithmetic on what you enter, not a market rate or a quote.</p>
      <form className="bv-fields" onSubmit={estimate} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
        <input className="input" name="views" placeholder="Typical views per video" inputMode="numeric" required aria-label="Typical views" />
        <input className="input" name="low" placeholder="Low CPM" inputMode="decimal" required aria-label="Low CPM" style={{ width: 110 }} />
        <input className="input" name="high" placeholder="High CPM" inputMode="decimal" required aria-label="High CPM" style={{ width: 110 }} />
        <button className="btn">Work it out</button>
      </form>
      {est && <p role="status" className="alert" style={{ marginTop: 10, display: 'block' }}><b>Estimate: {money(est.low_minor, 'USD')} to {money(est.high_minor, 'USD')}</b> ({est.formula}). {est.label}</p>}
    </div>
  );
}

function KitTab() {
  const { error, run } = useCall(); const [kit, setKit] = useState<Kit | null>(null); const [conns, setConns] = useState<{ id: number; title: string }[]>([]); const [msg, setMsg] = useState('');
  const [inbox, setInbox] = useState<Enquiry[]>([]); const [note, setNote] = useState('');
  const load = useCallback(async () => {
    const r = await run<{ kit: Kit | null; connections: { id: number; title: string }[] }>('/kit', undefined, 'GET'); if (r) { setKit(r.kit); setConns(r.connections); }
    const e = await run<{ items: Enquiry[]; note: string }>('/kit/enquiries', undefined, 'GET'); if (e) { setInbox(e.items); setNote(e.note); }
  }, [run]);
  useEffect(() => { load(); }, [load]);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? '').trim(); const list = (k: string) => s(k).split(',').map((x) => x.trim()).filter(Boolean);
    const lines = (k: string) => s(k).split('\n').map((x) => x.trim()).filter(Boolean);
    setMsg('');
    const body = {
      handle: s('handle'), display_name: s('display_name'), tagline: s('tagline') || undefined, bio: s('bio') || undefined, country: s('country') || undefined, languages: list('languages'), categories: list('categories'), availability: s('availability'),
      links: lines('links').map((l) => { const [label, ...u] = l.split('|'); return { label: label.trim(), url: u.join('|').trim() }; }),
      past_work: lines('past_work').map((l) => { const [brand, note2] = l.split('|'); return { brand: brand.trim(), ...(note2 ? { note: note2.trim() } : {}) }; }),
      rates: lines('rates').map((l) => { const [label, amt, cur] = l.split('|'); return { label: (label || '').trim(), amount: (amt || '').trim(), currency: (cur || 'USD').trim().toUpperCase() }; }),
      show_connections: f.getAll('conn').map(Number),
    };
    if (await run('/kit', body)) { setMsg('Saved.'); load(); }
  }
  async function publish(published: boolean) { if (await run('/kit/publish', { published })) { setMsg(published ? 'Your media kit is public.' : 'Your media kit is hidden.'); load(); } }
  return (
    <div>
      <p className="note" style={{ marginTop: 12 }}>A public page you control. It shows only what you type, plus channel views if you tick a channel you connected. It never shows revenue, deals or your email. Brands reach you through a form, and you see their message here. Everything on it is described as written by you and not verified by Baalvion.</p>
      {error && <p role="alert" className="alert bad" style={{ marginTop: 10 }}>{error}</p>}
      {msg && <p role="status" className="alert" style={{ marginTop: 10 }}>{msg}</p>}
      <form className="bv-fields" onSubmit={save} style={{ display: 'grid', gap: 8, marginTop: 12 }} key={kit?.handle ?? 'new'}>
        <label>Page address (research.baalvion.com/kit/…)<input className="input" name="handle" defaultValue={kit?.handle ?? ''} required pattern="[a-z0-9-]{3,30}" /></label>
        <label>Name<input className="input" name="display_name" defaultValue={kit?.display_name ?? ''} required maxLength={80} /></label>
        <label>One-line description<input className="input" name="tagline" defaultValue={kit?.tagline ?? ''} maxLength={140} /></label>
        <label>About you<textarea className="input" name="bio" rows={4} defaultValue={kit?.bio ?? ''} maxLength={1500} /></label>
        <label>Country (2 letters)<input className="input" name="country" defaultValue={kit?.country ?? ''} maxLength={2} /></label>
        <label>Languages, comma separated (en, hi)<input className="input" name="languages" defaultValue={kit?.languages.join(', ') ?? ''} /></label>
        <label>Categories, comma separated<input className="input" name="categories" defaultValue={kit?.categories.join(', ') ?? ''} /></label>
        <label>Availability<select className="input" name="availability" defaultValue={kit?.availability ?? 'open'}><option value="open">Open</option><option value="limited">Limited</option><option value="closed">Closed (no enquiries)</option></select></label>
        <label>Links, one per line: Label | https://…<textarea className="input" name="links" rows={2} defaultValue={kit?.links.map((l) => `${l.label} | ${l.url}`).join('\n') ?? ''} /></label>
        <label>Past work you have done, one per line: Brand | what you did<textarea className="input" name="past_work" rows={3} defaultValue={kit?.past_work.map((w) => `${w.brand} | ${w.note ?? ''}`).join('\n') ?? ''} /></label>
        <label>Starting rates, one per line: Label | amount | currency<textarea className="input" name="rates" rows={2} defaultValue={kit?.rates.map((r) => `${r.label} | ${amountOf(r.amount_minor)} | ${r.currency}`).join('\n') ?? ''} /></label>
        {conns.length > 0 && <fieldset style={{ border: 0, padding: 0 }}><legend>Show 28-day views for these connected channels</legend>{conns.map((c) => <label key={c.id} style={{ display: 'flex', gap: 8 }}><input type="checkbox" name="conn" value={c.id} defaultChecked={kit?.show_connections.includes(c.id)} /> {c.title}</label>)}</fieldset>}
        <button className="btn btn-primary">Save media kit</button>
      </form>
      {kit && <p style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {kit.published ? <><Link className="btn" href={`/kit/${kit.handle}`} target="_blank">View public page</Link><button className="btn" onClick={() => publish(false)}>Hide it</button></> : <button className="btn btn-primary" onClick={() => publish(true)}>Publish my media kit</button>}
        <span className="note">{kit.published ? 'Public: anyone with the link can see it. It is not listed in search engines.' : 'Hidden: only you can see it.'}</span></p>}
      <h3 style={{ fontSize: 18, marginTop: 24 }}>Enquiries</h3>
      {note && <p className="note">{note}</p>}
      {inbox.length === 0 ? <p className="note" style={{ marginTop: 8 }}>No messages yet.</p> : inbox.map((m) => (
        <div key={m.id} className="tile" style={{ marginTop: 10 }}>
          <small>{day(m.at)} · {m.status}</small><b style={{ fontSize: 16 }}>{m.from_name}{m.company ? `, ${m.company}` : ''} ({m.from_email})</b>
          {m.budget_note && <p className="note">Budget: {m.budget_note}</p>}<p style={{ marginTop: 6, whiteSpace: 'pre-line' }}>{m.message}</p>
          <p style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn" onClick={async () => { if (await run(`/kit/enquiries/${m.id}/deal`)) { setMsg('Added to your deals as a lead.'); load(); } }}>Make a lead</button>
            <button className="btn" onClick={async () => { await run(`/kit/enquiries/${m.id}/status`, { status: 'replied' }); load(); }}>Mark replied</button>
            <button className="btn btn-quiet" onClick={async () => { await run(`/kit/enquiries/${m.id}/status`, { status: 'spam' }); load(); }}>Spam</button>
            <button className="btn btn-quiet" onClick={async () => { if (window.confirm('Delete this message?')) { await run(`/kit/enquiries/${m.id}/remove`); load(); } }}>Delete</button></p>
        </div>))}
    </div>
  );
}

const TABS = [['deals', 'Deals'], ['invoices', 'Invoices'], ['payments', 'Payments'], ['report', 'Report'], ['kit', 'Media kit']] as const;

export function Business() {
  const router = useRouter();
  const { status } = useAuth();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('deals'); const [bump, setBump] = useState(0);
  useEffect(() => { if (status === 'out') router.replace('/login?next=%2Fbusiness'); }, [status, router]);
  if (status !== 'in') return <div className="wrap page-top" style={{ minHeight: '60vh' }}><div className="skeleton" style={{ height: 120, marginTop: 40 }} /></div>;
  const changed = () => setBump((n) => n + 1);
  return (
    <div className="wrap page-top" style={{ paddingBottom: 96, minHeight: '65vh', maxWidth: 900 }}>
      <span className="kicker">Business</span>
      <h1 style={{ fontSize: 'clamp(30px, 4.5vw, 46px)', marginTop: 10, letterSpacing: '-0.04em' }}>Turn your audience into a business</h1>
      <p className="note" style={{ marginTop: 8 }}>Track brand deals, invoice, record what you are paid, and share a media kit. These are your own records. Baalvion does not find sponsors for you here, handle payments, or verify anyone. Verified brands and paid briefs are on the <a href="https://media.baalvion.com/marketplace">Baalvion Media marketplace</a>.</p>
      <VerifyNotice />
      <div role="tablist" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 18 }}>
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'btn btn-primary' : 'btn'} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      <div role="tabpanel">
        {tab === 'deals' && <Deals onChange={changed} />}
        {tab === 'invoices' && <Invoices onChange={changed} />}
        {tab === 'payments' && <Payments onChange={changed} />}
        {tab === 'report' && <ReportTab refresh={bump} />}
        {tab === 'kit' && <KitTab />}
      </div>
    </div>
  );
}
