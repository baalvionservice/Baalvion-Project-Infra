'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { authed } from '@/lib/auth';
import { AddToChrome } from './AddToChrome';
import { useAuth } from './Auth';
import { VerifyNotice } from './VerifyNotice';

interface Device { id: number; label: string; connected_at: string; last_used_at: string | null; expires_at: string }
interface Code { code: string; expires_at: string; minutes: number }

const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Connect the browser extension to this account with a short single-use code, and remove browsers you no longer use. */
export function ExtensionConnect() {
  const router = useRouter();
  const { status } = useAuth();
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [code, setCode] = useState<Code | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => { authed<Device[]>('/api/account/extension/devices').then(setDevices, (e) => setError(e instanceof Error ? e.message : 'Could not load your browsers.')); }, []);
  useEffect(() => {
    if (status === 'out') { router.replace('/login?next=%2Fextension'); return; }
    if (status === 'in') load();
  }, [status, router, load]);

  async function getCode() {
    setBusy(true); setError('');
    try { setCode(await authed<Code>('/api/account/extension/pair', { method: 'POST', body: '{}' })); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not make a code.'); }
    finally { setBusy(false); }
  }
  async function remove(d: Device) {
    if (!window.confirm(`Disconnect “${d.label}”? It will stop saving keywords to your account.`)) return;
    try { await authed(`/api/account/extension/devices/${d.id}/remove`, { method: 'POST', body: '{}' }); load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not remove it.'); }
  }

  if (status !== 'in') return <div className="wrap page-top" style={{ minHeight: '60vh' }}><div className="skeleton" style={{ height: 120, marginTop: 40 }} /></div>;
  return (
    <div className="wrap page-top" style={{ paddingBottom: 96, minHeight: '65vh', maxWidth: 760 }}>
      <span className="kicker">Browser extension</span>
      <h1 style={{ fontSize: 'clamp(30px, 4.5vw, 46px)', marginTop: 10, letterSpacing: '-0.04em' }}>Connect your browser</h1>
      <p className="lede" style={{ marginTop: 10 }}>Connect the Baalvion Research extension to save keywords straight to your account and see your best openings while you work on YouTube.</p>
      <VerifyNotice />
      {error && <p role="alert" className="alert bad" style={{ marginTop: 18 }}>{error}</p>}

      <ol style={{ marginTop: 22, paddingLeft: 20, display: 'grid', gap: 8 }}>
        <li><AddToChrome className="" label="Install the extension from the Chrome Web Store" />, then open its panel on YouTube or YouTube Studio.</li>
        <li>Choose <b>Connect account</b> in the panel.</li>
        <li>Press the button below, then type the code into the panel. It works once, for {code?.minutes ?? 10} minutes.</li>
      </ol>
      <p style={{ marginTop: 14 }}><button className="btn btn-primary" disabled={busy} onClick={getCode}>{busy ? 'Making a code…' : 'Get a connection code'}</button></p>
      {code && (
        <div className="card" role="status" style={{ marginTop: 14 }}>
          <small className="muted">Your code (expires at {new Date(code.expires_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })})</small>
          <p style={{ fontSize: 34, fontWeight: 700, letterSpacing: '0.12em', margin: '6px 0' }} aria-label={`Code ${code.code.replace('-', ' ')}`}>{code.code}</p>
          <p className="note">Never share this code. Baalvion will never ask you for it.</p>
        </div>
      )}

      <h2 style={{ fontSize: 22, marginTop: 36 }}>Connected browsers</h2>
      {!devices && !error && <div className="skeleton" style={{ height: 70 }} />}
      {devices && devices.length === 0 && <p className="note">No browser is connected yet.</p>}
      {devices && devices.map((d) => (
        <div key={d.id} className="card" style={{ marginTop: 10, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <b>{d.label}</b>
            <div className="note">Connected {day(d.connected_at)} · {d.last_used_at ? `last used ${day(d.last_used_at)}` : 'not used yet'} · access ends {day(d.expires_at)}</div>
          </div>
          <button className="btn btn-quiet" onClick={() => remove(d)}>Disconnect</button>
        </div>
      ))}
      <p className="note" style={{ marginTop: 22 }}>A connected browser can only save keywords to your account, read your saved keywords and plan, and ask for suggestions from them. It cannot see your channel analytics, files, projects or billing, and you can disconnect it at any time. Up to 5 browsers can be connected.</p>
    </div>
  );
}
