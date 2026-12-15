'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { helpFor } from '@/content/toolHelp';
import { authed } from '@/lib/auth';

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    // Keyboard users: Escape closes, Tab and Shift+Tab stay inside the dialog, and focus goes back to what opened it.
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab' || !ref.current) return;
      const items = [...ref.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null);
      if (!items.length) return;
      const first = items[0]; const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !ref.current.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !ref.current.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', keys);
    ref.current?.querySelector<HTMLElement>('input, textarea, button')?.focus();
    return () => { document.removeEventListener('keydown', keys); opener?.focus?.(); };
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <header><h2>{title}</h2><button className="modal-x" onClick={onClose} aria-label="Close">×</button></header>
        {children}
      </div>
    </div>
  );
}

interface ShareLink { id: number; label: string; expires_at: string; views: number }

export function ShareDialog({ onClose }: { onClose: () => void }) {
  const [links, setLinks] = useState<ShareLink[] | null>(null);
  const [label, setLabel] = useState('');
  const [days, setDays] = useState(30);
  const [fresh, setFresh] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState('');
  const load = () => authed<{ items: ShareLink[] }>('/api/account/share').then((r) => setLinks(r.items), () => setProblem('Could not load your links.'));
  useEffect(() => { load(); }, []);
  const create = async () => {
    setProblem('');
    try {
      const r = await authed<{ path: string }>('/api/account/share', { method: 'POST', body: JSON.stringify({ label: label || undefined, days }) });
      setFresh(`${window.location.origin}${r.path}`); setCopied(false); setLabel(''); load();
    } catch (e) { setProblem(e instanceof Error ? e.message : 'Could not create the link.'); }
  };
  const remove = async (id: number) => { try { await authed(`/api/account/share/${id}/remove`, { method: 'POST', body: '{}' }); load(); } catch { setProblem('Could not remove that link.'); } };
  return (
    <Modal title="Share your dashboard" onClose={onClose}>
      <p className="muted">Anyone with the link can see a read-only view of your keyword scores and channel numbers. They cannot see your email, plan, deals, money or usage, and they cannot change anything. Links expire and you can remove one at any time.</p>
      <div className="modal-row">
        <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} placeholder="Who is it for? (optional)" aria-label="Label" />
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Expires after"><option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option></select>
        <button className="btn btn-primary" onClick={create}>Create link</button>
      </div>
      {fresh && (
        <div className="modal-note"><b>Copy it now. We only show it once.</b>
          <div className="modal-row"><input readOnly value={fresh} aria-label="Share link" onFocus={(e) => e.currentTarget.select()} /><button className="btn" onClick={() => navigator.clipboard.writeText(fresh).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy'}</button></div>
        </div>
      )}
      {problem && <p role="alert" className="alert bad">{problem}</p>}
      <h3>Active links</h3>
      {!links ? <div className="skeleton" style={{ height: 50 }} /> : links.length === 0 ? <p className="note">No active links.</p> : (
        <ul className="rows">{links.map((l) => (
          <li key={l.id}><span>{l.label}</span><small>expires {new Date(l.expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · {l.views} view{l.views === 1 ? '' : 's'}</small><button className="btn btn-sm" onClick={() => remove(l.id)}>Remove</button></li>
        ))}</ul>
      )}
    </Modal>
  );
}

export function FeedbackDialog({ onClose, page }: { onClose: () => void; page: string }) {
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [problem, setProblem] = useState('');
  const send = async () => {
    setState('sending'); setProblem('');
    try { await authed('/api/account/feedback', { method: 'POST', body: JSON.stringify({ message: text, page }) }); setState('sent'); }
    catch (e) { setProblem(e instanceof Error ? e.message : 'Could not send. Please try again.'); setState('idle'); }
  };
  return (
    <Modal title="Send feedback" onClose={onClose}>
      {state === 'sent' ? <><p>Thank you. Our team reads every message.</p><button className="btn btn-primary" onClick={onClose}>Close</button></> : (
        <>
          <p className="muted">What is missing, confusing or broken? We read this directly.</p>
          <textarea rows={5} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Tell us what you think" aria-label="Your feedback" />
          {problem && <p role="alert" className="alert bad">{problem}</p>}
          <div className="modal-row end"><span className="muted">{text.length}/1000</span><button className="btn btn-primary" disabled={text.trim().length < 3 || state === 'sending'} onClick={send}>Send</button></div>
        </>
      )}
    </Modal>
  );
}

/** The ? button: what this page does, what you get and do not get, and a one-step way to tell us something is wrong. */
export function PageHelpDialog({ path, title, onClose }: { path: string; title: string; onClose: () => void }) {
  const h = helpFor(path);
  const [tab, setTab] = useState<'about' | 'report'>('about');
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [problem, setProblem] = useState('');
  const send = async () => {
    setState('sending'); setProblem('');
    // The page and the screen size travel with the message so the team can find and fix it without asking you.
    const where = `${window.innerWidth}x${window.innerHeight} · ${navigator.userAgent.slice(0, 110)}`;
    const message = `[Problem] ${text.trim().slice(0, 700)}\n— ${path} · ${where}`.slice(0, 1000);
    try { await authed('/api/account/feedback', { method: 'POST', body: JSON.stringify({ message, page: path }) }); setState('sent'); }
    catch (e) { setProblem(e instanceof Error ? e.message : 'Could not send. Please try again.'); setState('idle'); }
  };
  return (
    <Modal title={title} onClose={onClose}>
      <div className="seg" role="group" aria-label="Help sections" style={{ marginBottom: 14 }}>
        <button aria-pressed={tab === 'about'} onClick={() => setTab('about')}>About this page</button>
        <button aria-pressed={tab === 'report'} onClick={() => setTab('report')}>Report a problem</button>
      </div>
      {tab === 'about' && (
        <>
          {h ? (
            <div className="phelp">
              <h3>How to use it</h3><ol>{h.how.map((x) => <li key={x}>{x}</li>)}</ol>
              <h3>What you get</h3><ul>{h.get.map((x) => <li key={x}>{x}</li>)}</ul>
              <h3>What you will not get</h3><ul>{h.not.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          ) : <p className="muted">There is no guide for this page yet. Use Report a problem if something is unclear.</p>}
          <p className="muted" style={{ marginTop: 14 }}>Something wrong here? <button className="btn btn-sm" onClick={() => setTab('report')}>Report it</button> <a href="/help">All help articles</a></p>
        </>
      )}
      {tab === 'report' && (state === 'sent' ? <><p>Thank you. Your report is with our team, with this page attached.</p><button className="btn btn-primary" onClick={onClose}>Close</button></> : (
        <>
          <p className="muted">Tell us what went wrong in a sentence or two. We attach the page and your screen size for you. We never ask for your password.</p>
          <textarea rows={5} maxLength={700} value={text} onChange={(e) => setText(e.target.value)} placeholder="For example: the list stays empty after I press Search" aria-label="What went wrong" />
          {problem && <p role="alert" className="alert bad">{problem}</p>}
          <div className="modal-row end"><span className="muted">{text.length}/700</span><button className="btn btn-primary" disabled={text.trim().length < 3 || state === 'sending'} onClick={send}>Send to our team</button></div>
        </>
      ))}
    </Modal>
  );
}
