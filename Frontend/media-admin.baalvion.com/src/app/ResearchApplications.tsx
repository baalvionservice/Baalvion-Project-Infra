'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { fetchData, fetchPage, sendData } from '@/lib/api';
import { askText, confirmAction, toast } from './ui/feedback';
import { Alert, Badge, Empty, Loading, RefreshButton, Segmented } from './ui/kit';

interface Social { platform: string; url: string; followers: number; avg_views?: number | null; source?: string; title?: string; owner_proved?: boolean }
interface Application {
  id: number; user_id: string; email: string | null; name: string; country: string | null; niche: string | null; about: string | null;
  socials: Social[]; total_followers: number; status: 'waiting' | 'approved' | 'declined'; staff_note: string | null; submitted_at: string;
}
interface Summary { gate_on: boolean; counts: Record<string, number> }

const NAMES: Record<string, string> = { youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', x: 'X', linkedin: 'LinkedIn', threads: 'Threads', snapchat: 'Snapchat', twitch: 'Twitch', telegram: 'Telegram', whatsapp: 'WhatsApp', pinterest: 'Pinterest', sharechat: 'ShareChat', other: 'Other' };
const number = (n: number) => n.toLocaleString('en-US');
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const checked = (s: Social) => (s.owner_proved ? 'Checked with YouTube, owner confirmed' : s.source === 'youtube' ? 'Checked with YouTube' : 'Self-reported, not checked');
// Only ever a real https link: the address came from the applicant.
const safeLink = (url: string) => (/^https:\/\//i.test(url) ? url : undefined);

export function ResearchApplications() {
  const [status, setStatus] = useState('waiting');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('-id');
  const [rows, setRows] = useState<Application[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: '25', sort });
      if (status) params.set('status', status);
      if (q.trim()) params.set('q', q.trim());
      const [list, counts] = await Promise.all([fetchPage<Application>(`research/access?${params}`), fetchData<Summary>('research/access-summary')]);
      setRows(list.rows); setTotal(list.total || list.rows.length); setSummary(counts);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load applications.'); }
  }, [status, page, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  async function run(fn: () => Promise<unknown>, done: string) {
    setError('');
    try { await fn(); toast(done); await load(); } catch (e) { setError(e instanceof Error ? e.message : 'That did not work.'); }
  }
  async function approve(a: Application) {
    if (!(await confirmAction(`Approve ${a.name}? They can use the research dashboard straight away.`, 'Approve'))) return;
    run(() => sendData('POST', `research/access/${a.id}/decide`, { decision: 'approve' }), 'Approved');
  }
  async function decline(a: Application) {
    const note = await askText(`Decline ${a.name}`, 'Reason (the applicant sees this)', { required: true, confirm: 'Decline' });
    if (!note) return;
    run(() => sendData('POST', `research/access/${a.id}/decide`, { decision: 'decline', note }), 'Declined');
  }
  async function flipGate() {
    if (!summary) return;
    const on = !summary.gate_on;
    const note = await askText(on ? 'Turn the waiting list on' : 'Open the research site to everyone', 'Why (for the audit log)', { required: true, confirm: on ? 'Turn on' : 'Open to everyone' });
    if (!note) return;
    run(() => sendData('POST', 'research/access-gate', { on, note }), on ? 'Waiting list on' : 'Open to everyone');
  }

  return (
    <>
      {summary && (
        <>
          <div className="figures section">
            <div><span>Waiting list</span><b>{summary.gate_on ? 'On' : 'Off: everyone gets in'}</b></div>
            {(['waiting', 'approved', 'declined'] as const).map((k) => <div key={k}><span>{k[0].toUpperCase() + k.slice(1)}</span><b>{number(summary.counts[k] ?? 0)}</b></div>)}
          </div>
          <p><button type="button" onClick={flipGate}>{summary.gate_on ? 'Open to everyone' : 'Turn the waiting list on'}</button></p>
        </>
      )}
      <form className="toolbar" onSubmit={(e: FormEvent) => { e.preventDefault(); if (page === 1) load(); else setPage(1); }}>
        <Segmented value={status} options={['waiting', 'approved', 'declined']} onChange={(v) => { setStatus(v); setPage(1); }} />
        <input aria-label="Search applications" placeholder="Name, email or subject" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} />
        <select aria-label="Order" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}>
          <option value="-id">Newest first</option><option value="-total_followers">Most followers</option><option value="name">Name</option>
        </select>
        <button className="primary">Search</button>
      </form>
      {error && <Alert>{error}</Alert>}
      {!rows ? (error ? null : <Loading />) : rows.length === 0 ? <Empty title="No applications here">New applications from research.baalvion.com appear in this list.</Empty> : (
        <div className="tablecard section"><table>
          <thead><tr><th>Applicant</th><th>Social profiles</th><th>Total followers</th><th>Status</th><th>Decision</th></tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <td><b>{a.name}</b><br />{a.email ?? 'No email on file'}<br /><span className="muted">{[a.country, a.niche].filter(Boolean).join(' · ')}</span>{a.about && <p className="muted" style={{ maxWidth: 260, overflowWrap: 'anywhere' }}>{a.about}</p>}<span className="muted" style={{ display: 'block' }}>Sent {day(a.submitted_at)}</span></td>
                <td>{a.socials.map((s) => (
                  <p key={s.url} style={{ margin: '0 0 8px' }}><a href={safeLink(s.url)} target="_blank" rel="noopener noreferrer nofollow">{NAMES[s.platform] ?? s.platform}{s.title ? `: ${s.title}` : ''}</a> · <b>{number(s.followers)}</b>{s.avg_views != null ? ` · ${number(s.avg_views)} views a post` : ''}<br /><span className="muted">{checked(s)}</span></p>
                ))}</td>
                <td><b>{number(a.total_followers)}</b></td>
                <td><Badge value={a.status} />{a.staff_note && <p className="muted" style={{ maxWidth: 200 }}>{a.staff_note}</p>}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {a.status !== 'approved' && <button type="button" className="primary" onClick={() => approve(a)}>Approve</button>}{' '}
                  {a.status !== 'declined' && <button type="button" onClick={() => decline(a)}>Decline</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      {total > 25 && <p><button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button> Page {page} of {Math.ceil(total / 25)} <button type="button" disabled={page * 25 >= total} onClick={() => setPage(page + 1)}>Next</button></p>}
      <p className="muted">Total followers adds YouTube figures read from YouTube to figures people typed for other platforms. The same person may follow someone on several platforms.</p>
      <RefreshButton onClick={load} />
    </>
  );
}
