'use client';
import { useEffect, useRef, useState } from 'react';
import { api, blob, useData } from '@/lib/client';
import { day, rupees } from '@/lib/site';

export type Field = {
  name: string; label: string;
  type?: 'text' | 'email' | 'password' | 'url' | 'number' | 'money' | 'date' | 'textarea' | 'select' | 'check' | 'multi' | 'tel';
  options?: (string | [string, string])[]; required?: boolean; value?: unknown; hint?: string; autoComplete?: string;
};

function read(fields: Field[], form: FormData) {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const raw = String(form.get(f.name) ?? '').trim();
    if (f.type === 'check') out[f.name] = form.has(f.name);
    else if (f.type === 'multi') out[f.name] = form.getAll(f.name);
    else if (!raw) continue;
    else if (f.type === 'number') out[f.name] = Number(raw);
    else if (f.type === 'money') out[f.name] = Math.round(Number(raw) * 100); // rupees typed, paise sent
    else out[f.name] = f.type === 'password' ? String(form.get(f.name)) : raw;
  }
  return out;
}

export function Form({ fields, submit, onSubmit, done, children }: {
  fields: Field[]; submit: string; onSubmit: (values: any) => Promise<unknown>; done?: string; children?: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad?: boolean }>();
  return (
    <form className="form" onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      setBusy(true); setMessage(undefined);
      try {
        await onSubmit(read(fields, new FormData(form)));
        if (done) setMessage({ text: done });
      } catch (err) {
        setMessage({ text: (err as Error).message, bad: true });
      } finally { setBusy(false); }
    }}>
      {fields.map((f) => <Input key={f.name} f={f} />)}
      {children}
      {message && <p role="status" className={`note ${message.bad ? 'bad' : ''}`}>{message.text}</p>}
      <div><button className="btn primary" disabled={busy}>{busy ? 'Please wait…' : submit}</button></div>
    </form>
  );
}

const pair = (o: string | [string, string]) => (Array.isArray(o) ? o : [o, o]);

function Input({ f }: { f: Field }) {
  const common = { name: f.name, required: f.required };
  if (f.type === 'check') {
    return <label className="check"><input type="checkbox" {...common} defaultChecked={Boolean(f.value)} /><span>{f.label}</span></label>;
  }
  if (f.type === 'multi') {
    const chosen = (f.value as string[] | undefined) ?? [];
    return (
      <fieldset><legend>{f.label}</legend>
        {f.options!.map((o) => { const [v, l] = pair(o); return <label key={v}><input type="checkbox" name={f.name} value={v} defaultChecked={chosen.includes(v)} />{l}</label>; })}
      </fieldset>
    );
  }
  const value = f.value == null ? undefined : String(f.value);
  return (
    <label>
      {f.label}
      {f.type === 'textarea' ? <textarea rows={4} {...common} defaultValue={value} />
        : f.type === 'select' ? <select {...common} defaultValue={value}>{f.options!.map((o) => { const [v, l] = pair(o); return <option key={v} value={v}>{l}</option>; })}</select>
          : <input {...common} defaultValue={value} autoComplete={f.autoComplete}
            type={f.type === 'money' ? 'number' : f.type ?? 'text'} step={f.type === 'money' ? '0.01' : undefined} min={f.type === 'money' || f.type === 'number' ? 0 : undefined} />}
      {f.hint && <span className="muted small">{f.hint}</span>}
    </label>
  );
}

export type Column = [string, (row: any) => React.ReactNode];

export function Table({ rows, columns, empty }: { rows: any[]; columns: Column[]; empty: string }) {
  if (!rows.length) return <p className="note">{empty}</p>;
  return (
    <div className="scroll"><table>
      <thead><tr>{columns.map(([h]) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => <tr key={row.id ?? row.user_id ?? i}>{columns.map(([h, cell]) => <td key={h} data-label={h}>{cell(row)}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

/** Shows loading and error states around a fetched resource. */
export function Load({ q, children }: { q: { data?: any; error?: string; reload: () => void }; children: (data: any) => React.ReactNode }) {
  if (q.error) return <p className="note bad">{q.error} <button className="btn small" onClick={q.reload}>Try again</button></p>;
  if (q.data === undefined) return <p className="muted" role="status">Loading…</p>;
  return <>{children(q.data)}</>;
}

/** A button that runs a change, shows what went wrong, then refreshes. */
export function Act({ label, run, then, confirm, kind, disabled }: { label: string; run: () => Promise<unknown>; then?: () => void; confirm?: string; kind?: 'primary' | 'danger'; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <button className={`btn small ${kind ?? ''}`} style={{ marginRight: 4 }} disabled={busy || disabled} onClick={async () => {
      if (confirm && !window.confirm(confirm)) return;
      setBusy(true);
      try { await run(); then?.(); window.dispatchEvent(new Event('ctm:changed')); } catch (e) { window.alert((e as Error).message); } finally { setBusy(false); }
    }}>{label}</button>
  );
}

export function Notifications() {
  const q = useData<any[]>('/notifications');
  const unread = q.data?.filter((n) => !n.read_at).length ?? 0;
  if (!q.data?.length) return null;
  return (
    <details className="card" style={{ marginBottom: 16 }} onToggle={(e) => { if (e.currentTarget.open && unread) api('/notifications/read', {}).catch(() => {}); }}>
      <summary>Notifications{unread ? ` (${unread} new)` : ''}</summary>
      {q.data.slice(0, 15).map((n) => <p key={n.id}><strong>{n.title}</strong><br /><span className="muted">{n.body}</span></p>)}
    </details>
  );
}

const lines = (value?: string) => (value ?? '').split('\n').map((l) => l.trim()).filter(Boolean);

/** The look and shape of a version, in words. */
export const versionLook = (styles: [string, string][], v: any) => `${styles.find(([id]) => id === v.style)?.[1] ?? v.style} · ${v.shape}`;

/** Turns one video into many: every opening line, look, shape and starting point makes one version. */
export function VersionMaker({ videos, styles, max, credits, send, done, suggest }: {
  videos: any[]; send: (video: string, input: object) => Promise<unknown>; done: () => void;
  styles: [string, string][]; max: number;
  /** Credits one version costs. Left out for staff, who are not charged. */
  credits?: number;
  /** Present only when suggested lines are switched on. */
  suggest?: () => Promise<{ hooks: string[]; captions: string[] }>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<string>();
  const [total, setTotal] = useState(0);
  // Read from the form itself, so the number is right however the boxes were filled.
  const recount = () => {
    const form = new FormData(box.current!.querySelector('form')!);
    const starts = String(form.get('starts') ?? '').split(',').filter((s) => s.trim()).length || 1;
    setTotal(lines(String(form.get('hooks') ?? '')).length * form.getAll('styles').length * form.getAll('shapes').length * starts);
  };
  const fill = async () => {
    setState('Writing suggestions…');
    try {
      const got = await suggest!();
      // Written into the boxes so they can be read and changed before anything is made.
      for (const name of ['hooks', 'captions'] as const) box.current!.querySelector<HTMLTextAreaElement>(`textarea[name="${name}"]`)!.value = got[name].join('\n');
      setState('Suggested by AI. Read and correct them before making versions.');
      recount();
    } catch (e) { setState((e as Error).message); }
  };
  return (
    <div ref={box} onChange={recount}>
    {suggest && <p><button type="button" className="btn small" onClick={fill}>Suggest lines</button> <span role="status" className="muted small">{state}</span></p>}
    <Form submit="Make versions" done="Making the versions. They appear below." onSubmit={async (v) => {
      await send(v.video, { hooks: lines(v.hooks), captions: lines(v.captions), styles: v.styles, shapes: v.shapes, start_offsets: v.starts ? v.starts.split(',').map(Number) : [0] });
      done();
    }} fields={[
      { name: 'video', label: 'From video', type: 'select', options: videos.map((x: any) => [String(x.id), x.original_name] as [string, string]) },
      { name: 'hooks', label: 'Opening lines, one per line', type: 'textarea', required: true, hint: `Shown for the first seconds. One version is made for each line, look, shape and starting point, up to ${max} at a time.` },
      { name: 'captions', label: 'Captions, one per line (optional)', type: 'textarea' },
      { name: 'styles', label: 'Looks', type: 'multi', options: styles, value: ['classic'] },
      { name: 'shapes', label: 'Shapes', type: 'multi', options: [['9:16', 'Vertical'], ['1:1', 'Square'], ['16:9', 'Wide']], value: ['9:16'] },
      { name: 'starts', label: 'Starting points in seconds (optional)', hint: 'For example 0, 2, 5' },
    ]}>
      <p role="status" className={`note ${total > max ? 'bad' : ''}`}>
        {total === 0 ? 'Write at least one opening line.'
          : total > max ? `This would make ${total} versions. The most at one time is ${max}.`
            : `This makes ${total} version${total === 1 ? '' : 's'}${credits ? ` and uses ${total * credits} credit${total * credits === 1 ? '' : 's'}` : ''}.`}
      </p>
    </Form>
    </div>
  );
}

/** One tax invoice or credit note, laid out for printing or saving as PDF. */
function InvoiceSheet({ i }: { i: any }) {
  const rows: [string, number][] = [['Value before tax', i.taxable_paise], ...(i.igst_paise ? [['IGST', i.igst_paise]] : [['CGST', i.cgst_paise], ['SGST', i.sgst_paise]]) as [string, number][], ['Total', i.total_paise]];
  return (
    <section className="card invoice" style={{ marginTop: 16 }}>
      <h2 style={{ marginTop: 0 }}>{i.kind === 'invoice' ? 'Tax invoice' : 'Credit note'} {i.number}</h2>
      <p className="muted">Date: {day(i.created_at)} · GST {Number(i.gst_percent)}%{i.supplier.sac ? ` · SAC ${i.supplier.sac}` : ''}</p>
      <div className="grid">
        <div><strong>From</strong><br />{i.supplier.name}<br />{i.supplier.address}<br />GSTIN {i.supplier.gstin}</div>
        <div><strong>To</strong><br />{i.buyer.name}<br />{i.buyer.email}{i.buyer.gstin && <><br />GSTIN {i.buyer.gstin}</>}</div>
      </div>
      <p>{i.description}</p>
      <dl className="stats">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{rupees(value)}</dd></div>)}</dl>
    </section>
  );
}

export function Invoices({ rows }: { rows: any[] }) {
  const [open, setOpen] = useState<any>();
  return (
    <>
      <Table rows={rows} empty="No invoices yet. One is made when money is received." columns={[
        ['Number', (i) => i.number], ['Date', (i) => day(i.created_at)], ['Company', (i) => i.buyer.name], ['For', (i) => i.description],
        ['Total', (i) => (i.kind === 'invoice' ? rupees(i.total_paise) : `−${rupees(i.total_paise)}`)],
        ['', (i) => <button className="btn small" onClick={() => setOpen(i)}>View</button>],
      ]} />
      {open && <><InvoiceSheet i={open} /><p><button className="btn small" onClick={() => window.print()}>Print or save as PDF</button> <button className="btn small" onClick={() => setOpen(undefined)}>Close</button></p></>}
    </>
  );
}

/** Preview and download of a video that needs the signed-in person's token. */
export function VideoFile({ id, source = false }: { id: number; source?: boolean }) {
  const [url, setUrl] = useState<string>();
  const [error, setError] = useState<string>();
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  if (error) return <span className="note bad">{error}</span>;
  if (!url) return <button className="btn small" onClick={() => blob(`/${source ? 'videos' : 'versions'}/${id}/file`).then((b) => setUrl(URL.createObjectURL(b))).catch((e) => setError(e.message))}>Watch</button>;
  return (
    <>
      <video src={url} controls playsInline style={{ display: 'block', maxWidth: 220, maxHeight: 340, borderRadius: 10 }} />
      <a className="btn small" href={url} download={`video-${id}.mp4`}>Download</a>
    </>
  );
}
