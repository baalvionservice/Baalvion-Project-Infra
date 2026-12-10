'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { authed } from '@/lib/auth';
import { useAuth } from './Auth';
import { VerifyNotice } from './VerifyNotice';

type Classification = 'verified' | 'potential' | 'recommendation' | 'unknown';
interface Finding {
  category: string; severity: 'info' | 'low' | 'medium' | 'high'; classification: Classification; title: string; evidence: string[];
  explanation: string; action: string; confidence: 'low' | 'medium' | 'high'; policy: { name: string; url: string | null } | null;
}
interface Report {
  id: number; project: string | null; title: string; attention: string; created_at: string; policy_version: string; counts: Record<string, number>;
  findings?: Finding[]; disclaimer?: string; not_checked?: string[]; checks_left?: number;
  policy?: { version: string; staff_reviewed: boolean; reviewed_at: string | null; note: string | null };
}
interface Right { id: number; project: string; kind: string; title: string; source: string | null; license: string | null; license_url: string | null; proof: string | null; expires_on: string | null }
interface PolicyEvent { id: number; kind: string; happened_on: string; video: string | null; status: string; notes: string | null }
interface Log { source_note: string; open_count: number; items: PolicyEvent[]; recurring_concerns: { category: string; times: number; in_last_checks: number }[]; guidance: Record<string, string> }

const LABEL: Record<Classification, string> = { verified: 'Verified', potential: 'Potential risk', recommendation: 'Recommendation', unknown: 'Unknown' };
const MEANING: Record<Classification, string> = {
  verified: 'A documented fact we could check exactly.', potential: 'A possible concern that needs your review.',
  recommendation: 'A suggestion to improve the video, not a concern.', unknown: 'We could not tell from what you gave us.',
};
const ATTENTION: Record<string, string> = {
  nothing_flagged: 'Nothing flagged by these checks', minor_notes: 'A few small notes', review_suggested: 'Review suggested before publishing', review_needed: 'Review needed before publishing',
};
const DECLARATIONS: [string, string][] = [
  ['script_by_ai', 'The script was written with AI'], ['human_edited', 'I edited and rewrote it myself'], ['adds_commentary', 'It adds my own commentary, analysis or story'],
  ['uses_music', 'It uses music'], ['uses_images', 'It uses images I did not make'], ['uses_footage', 'It uses video clips'],
  ['uses_third_party_footage', 'Some footage is by other people'], ['transformed', 'I changed that footage in a meaningful way'], ['uses_voice_of_others', 'It uses someone else\'s voice'],
];
const DISCLOSURE: [string, string][] = [
  ['real_person_likeness', 'Makes a real person seem to say or do something they did not'], ['real_event_altered', 'Alters footage of a real event or place'],
  ['realistic_scene_fabricated', 'Shows a realistic scene that did not happen'], ['synthetic_voice_realistic', 'Uses an AI voice that could pass for a real person'], ['uses_ai_assistance', 'Used AI for ideas, scripts, captions or clearly stylised visuals only'],
];
const EVENT_KINDS: [string, string][] = [
  ['copyright_claim', 'Copyright claim'], ['copyright_strike', 'Copyright strike'], ['guidelines_warning', 'Guidelines warning'], ['guidelines_strike', 'Guidelines strike'],
  ['age_restriction', 'Age restriction'], ['limited_ads', 'Limited ads'], ['demonetized', 'Demonetised'], ['other', 'Other'],
];
const date = (s: string) => new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

function Checks({ list, set }: { list: [string, string][]; set: (o: Record<string, boolean>) => void }) {
  const [on, setOn] = useState<Record<string, boolean>>({});
  return (
    <>
      {list.map(([k, label]) => (
        <label key={k} style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>
          <input type="checkbox" checked={Boolean(on[k])} onChange={(e) => { const n = { ...on, [k]: e.target.checked }; setOn(n); set(n); }} /> {label}
        </label>
      ))}
    </>
  );
}

function FindingCard({ f }: { f: Finding }) {
  return (
    <li className="tile" style={{ listStyle: 'none', marginTop: 12 }}>
      <small>{LABEL[f.classification]} · {f.severity === 'info' ? 'for information' : `${f.severity} severity`} · {f.confidence} confidence</small>
      <b style={{ fontSize: 17 }}>{f.title}</b>
      {f.evidence.length > 0 && <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>{f.evidence.map((e, i) => <li key={i}>{e}</li>)}</ul>}
      <p style={{ marginTop: 8 }}>{f.explanation}</p>
      <p style={{ marginTop: 6 }}><b style={{ display: 'inline', fontSize: 15 }}>What to do: </b>{f.action}</p>
      {f.policy && <p className="note" style={{ marginTop: 6 }}>Policy: {f.policy.url ? <a href={f.policy.url} target="_blank" rel="noopener noreferrer">{f.policy.name}</a> : f.policy.name}</p>}
    </li>
  );
}

function ReportView({ r }: { r: Report }) {
  return (
    <section aria-label="Risk report" style={{ marginTop: 24 }}>
      <h2 style={{ fontSize: 22 }}>{ATTENTION[r.attention] ?? r.attention}</h2>
      <p className="note" style={{ marginTop: 6 }}>
        {r.disclaimer}
        {r.policy && <> Policy references version {r.policy.version}{r.policy.staff_reviewed ? `, confirmed by our team on ${r.policy.reviewed_at}` : ''}. {r.policy.note}</>}
      </p>
      <p className="note" style={{ marginTop: 8 }}>{(Object.keys(LABEL) as Classification[]).map((c) => `${LABEL[c]}: ${MEANING[c]}`).join('  ')}</p>
      <ul style={{ padding: 0 }}>{r.findings?.map((f, i) => <FindingCard key={i} f={f} />)}</ul>
      {r.not_checked && (
        <>
          <h3 style={{ fontSize: 17, marginTop: 20 }}>What this check did not look at</h3>
          <ul style={{ paddingLeft: 18 }}>{r.not_checked.map((n) => <li key={n}>{n}</li>)}</ul>
        </>
      )}
    </section>
  );
}

function CheckTab({ onDone }: { onDone: () => void }) {
  const [decl, setDecl] = useState<Record<string, boolean>>({});
  const [dis, setDis] = useState<Record<string, boolean>>({});
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? '');
    setBusy(true); setError('');
    try {
      const body = {
        title: s('title').trim(), project: s('project').trim() || undefined, description: s('description'), script: s('script'), thumbnail_text: s('thumb'),
        tags: s('tags').split(',').map((t) => t.trim()).filter(Boolean), declarations: decl, disclosure: dis,
      };
      setReport(await authed<Report>('/api/account/risk/check', { method: 'POST', body: JSON.stringify(body) })); onDone();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not run the check.'); }
    finally { setBusy(false); }
  }
  return (
    <div>
      <p className="note" style={{ marginTop: 12 }}>Paste what you plan to publish. The check reads the text only. We keep a short fingerprint of your script (to spot repeats across your own videos), not the script itself.</p>
      <form className="bv-fields" onSubmit={submit} style={{ display: 'grid', gap: 12, marginTop: 14 }}>
        <label>Video title<input className="input" name="title" maxLength={300} required /></label>
        <label>Project name (optional)<input className="input" name="project" maxLength={120} /></label>
        <label>Description<textarea className="input" name="description" rows={4} maxLength={12000} /></label>
        <label>Script or transcript<textarea className="input" name="script" rows={8} maxLength={60000} /></label>
        <label>Tags, separated by commas<input className="input" name="tags" /></label>
        <label>Text on the thumbnail<input className="input" name="thumb" maxLength={300} /></label>
        <fieldset style={{ border: 0, padding: 0 }}><legend><b>About this video</b></legend><Checks list={DECLARATIONS} set={setDecl} /></fieldset>
        <fieldset style={{ border: 0, padding: 0 }}><legend><b>Altered or synthetic content</b></legend><Checks list={DISCLOSURE} set={setDis} /></fieldset>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Checking…' : 'Check before publishing'}</button>
      </form>
      {error && <p role="alert" className="alert bad" style={{ marginTop: 14 }}>{error}</p>}
      {report && <>{typeof report.checks_left === 'number' && <p className="note" style={{ marginTop: 14 }}>{report.checks_left} checks left this month.</p>}<ReportView r={report} /></>}
    </div>
  );
}

function ReportsTab({ refresh }: { refresh: number }) {
  const [items, setItems] = useState<Report[] | null>(null); const [open, setOpen] = useState<Report | null>(null); const [error, setError] = useState('');
  const load = useCallback(() => authed<Report[]>('/api/account/risk/reports').then(setItems).catch((e) => setError(e instanceof Error ? e.message : 'Could not load reports.')), []);
  useEffect(() => { load(); }, [load, refresh]);
  async function show(id: number) { try { setOpen(await authed<Report>(`/api/account/risk/reports/${id}`)); } catch (e) { setError(e instanceof Error ? e.message : 'Could not open it.'); } }
  async function remove(id: number) {
    if (!window.confirm('Delete this report?')) return;
    await authed(`/api/account/risk/reports/${id}/remove`, { method: 'POST', body: '{}' }).catch(() => undefined); setOpen(null); load();
  }
  if (error) return <p role="alert" className="alert bad" style={{ marginTop: 14 }}>{error}</p>;
  if (!items) return <div className="skeleton" style={{ height: 100, marginTop: 14 }} />;
  if (!items.length) return <p className="note" style={{ marginTop: 14 }}>No checks yet. Run one from the Check tab and it will be kept here.</p>;
  return (
    <div>
      <ul style={{ paddingLeft: 0, marginTop: 14 }}>
        {items.map((r) => (
          <li key={r.id} style={{ listStyle: 'none', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
            <span style={{ flex: '1 1 260px' }}><b>{r.title}</b><br /><small className="note">{date(r.created_at)} · {ATTENTION[r.attention] ?? r.attention}</small></span>
            <button className="btn" onClick={() => show(r.id)}>Open</button>
            <button className="btn btn-quiet" onClick={() => remove(r.id)}>Delete</button>
          </li>
        ))}
      </ul>
      {open && <ReportView r={open} />}
    </div>
  );
}

function RightsTab() {
  const [items, setItems] = useState<Right[] | null>(null); const [error, setError] = useState('');
  const load = useCallback(() => authed<Right[]>('/api/account/rights').then(setItems).catch((e) => setError(e instanceof Error ? e.message : 'Could not load.')), []);
  useEffect(() => { load(); }, [load]);
  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError('');
    const form = e.currentTarget; const f = new FormData(form); const s = (k: string) => String(f.get(k) ?? '').trim() || undefined;
    try {
      await authed('/api/account/rights', { method: 'POST', body: JSON.stringify({ kind: s('kind'), title: s('title'), project: s('project'), source: s('source'), license: s('license'), license_url: s('license_url'), expires_on: s('expires_on'), proof: s('proof') }) });
      form.reset(); load();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save.'); }
  }
  async function remove(id: number) { if (window.confirm('Delete this record?')) { await authed(`/api/account/rights/${id}/remove`, { method: 'POST', body: '{}' }).catch(() => undefined); load(); } }
  return (
    <div>
      <p className="note" style={{ marginTop: 12 }}>Keep a record of where each piece of music, footage or image came from and the licence you hold. It is your evidence if a claim ever arrives. We store what you type; we cannot confirm a licence is valid.</p>
      <form className="bv-fields" onSubmit={add} style={{ display: 'grid', gap: 10, marginTop: 14 }}>
        <label>Type<select className="input" name="kind" defaultValue="music"><option value="music">Music</option><option value="image">Image</option><option value="footage">Footage</option><option value="voice">Voice</option><option value="font">Font</option><option value="other">Other</option></select></label>
        <label>Name of the item<input className="input" name="title" required maxLength={200} /></label>
        <label>Project (optional)<input className="input" name="project" maxLength={120} /></label>
        <label>Where it came from<input className="input" name="source" maxLength={200} /></label>
        <label>Licence<input className="input" name="license" maxLength={120} /></label>
        <label>Licence link<input className="input" name="license_url" type="url" maxLength={400} /></label>
        <label>Licence ends on (if it does)<input className="input" name="expires_on" type="date" /></label>
        <label>Proof (receipt number, email, file location)<textarea className="input" name="proof" rows={2} maxLength={1000} /></label>
        <button className="btn">Add record</button>
      </form>
      {error && <p role="alert" className="alert bad" style={{ marginTop: 14 }}>{error}</p>}
      {!items ? <div className="skeleton" style={{ height: 80, marginTop: 14 }} /> : items.length === 0 ? <p className="note" style={{ marginTop: 14 }}>No records yet.</p> : (
        <ul style={{ paddingLeft: 0, marginTop: 14 }}>
          {items.map((r) => (
            <li key={r.id} style={{ listStyle: 'none', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
              <span style={{ flex: '1 1 260px' }}><b>{r.title}</b> <small className="note">({r.kind}{r.project ? `, ${r.project}` : ''})</small><br />
                <small className="note">{[r.source, r.license, r.expires_on ? `ends ${r.expires_on}` : null].filter(Boolean).join(' · ')}</small></span>
              <button className="btn btn-quiet" onClick={() => remove(r.id)}>Delete</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function LogTab() {
  const [log, setLog] = useState<Log | null>(null); const [error, setError] = useState('');
  const load = useCallback(() => authed<Log>('/api/account/policy-log').then(setLog).catch((e) => setError(e instanceof Error ? e.message : 'Could not load.')), []);
  useEffect(() => { load(); }, [load]);
  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError('');
    const form = e.currentTarget; const f = new FormData(form); const s = (k: string) => String(f.get(k) ?? '').trim() || undefined;
    try { await authed('/api/account/policy-log', { method: 'POST', body: JSON.stringify({ kind: s('kind'), happened_on: s('happened_on'), video: s('video'), notes: s('notes') }) }); form.reset(); load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not save.'); }
  }
  async function setStatus(id: number, status: string) { await authed(`/api/account/policy-log/${id}/status`, { method: 'POST', body: JSON.stringify({ status }) }).catch(() => undefined); load(); }
  async function remove(id: number) { if (window.confirm('Delete this entry?')) { await authed(`/api/account/policy-log/${id}/remove`, { method: 'POST', body: '{}' }).catch(() => undefined); load(); } }
  return (
    <div>
      <p className="note" style={{ marginTop: 12 }}>{log?.source_note ?? 'This log is what you tell us. YouTube does not let other apps read your strikes or claims, so check YouTube Studio for your real status.'}</p>
      {log && log.recurring_concerns.length > 0 && (
        <p className="alert warn" style={{ marginTop: 14 }}>Concerns that keep coming up in your recent checks: {log.recurring_concerns.map((c) => `${c.category.replace(/_/g, ' ')} (${c.times} of ${c.in_last_checks})`).join(', ')}.</p>
      )}
      <form className="bv-fields" onSubmit={add} style={{ display: 'grid', gap: 10, marginTop: 14 }}>
        <label>What happened<select className="input" name="kind">{EVENT_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label>Date<input className="input" name="happened_on" type="date" required /></label>
        <label>Video (optional)<input className="input" name="video" maxLength={200} /></label>
        <label>Notes<textarea className="input" name="notes" rows={2} maxLength={1000} /></label>
        <button className="btn">Add to log</button>
      </form>
      {error && <p role="alert" className="alert bad" style={{ marginTop: 14 }}>{error}</p>}
      {log?.items.map((i) => (
        <div key={i.id} className="tile" style={{ marginTop: 12 }}>
          <small>{date(i.happened_on)} · {i.status}</small>
          <b style={{ fontSize: 17 }}>{EVENT_KINDS.find(([k]) => k === i.kind)?.[1] ?? i.kind}{i.video ? `: ${i.video}` : ''}</b>
          {i.notes && <p style={{ marginTop: 6 }}>{i.notes}</p>}
          {log.guidance[i.kind] && <p className="note" style={{ marginTop: 6 }}>{log.guidance[i.kind]}</p>}
          <p style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {i.status !== 'appealed' && <button className="btn" onClick={() => setStatus(i.id, 'appealed')}>Mark appealed</button>}
            {i.status !== 'resolved' && <button className="btn" onClick={() => setStatus(i.id, 'resolved')}>Mark resolved</button>}
            <button className="btn btn-quiet" onClick={() => remove(i.id)}>Delete</button>
          </p>
        </div>
      ))}
    </div>
  );
}

const TABS = [['check', 'Check a video'], ['reports', 'My reports'], ['rights', 'Rights records'], ['log', 'Policy log']] as const;

export function Protect() {
  const router = useRouter();
  const { status } = useAuth();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('check');
  const [bump, setBump] = useState(0);
  useEffect(() => { if (status === 'out') router.replace('/login?next=%2Fprotect'); }, [status, router]);
  if (status !== 'in') return <div className="wrap page-top" style={{ minHeight: '60vh' }}><div className="skeleton" style={{ height: 120, marginTop: 40 }} /></div>;
  return (
    <div className="wrap page-top" style={{ paddingBottom: 96, minHeight: '65vh', maxWidth: 860 }}>
      <span className="kicker">Protect</span>
      <h1 style={{ fontSize: 'clamp(30px, 4.5vw, 46px)', marginTop: 10, letterSpacing: '-0.04em' }}>Check a video before you publish</h1>
      <p className="note" style={{ marginTop: 8 }}>Spot problems with titles, originality, rights and disclosure while they are cheap to fix. It points to YouTube&apos;s own policies and never promises how YouTube will decide.</p>
      <VerifyNotice />
      <div role="tablist" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 20 }}>
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'btn btn-primary' : 'btn'} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      <div role="tabpanel">
        {tab === 'check' && <CheckTab onDone={() => setBump((n) => n + 1)} />}
        {tab === 'reports' && <ReportsTab refresh={bump} />}
        {tab === 'rights' && <RightsTab />}
        {tab === 'log' && <LogTab />}
      </div>
    </div>
  );
}
