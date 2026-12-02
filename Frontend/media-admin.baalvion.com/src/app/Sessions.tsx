'use client';

import { useCallback, useEffect, useState } from 'react';
import { currentSessionId, endOtherSessions, endSession, listSessions, type Session } from '@/lib/api';
import { confirmAction, toast } from './ui/feedback';
import { Alert, Loading } from './ui/kit';

/** "Chrome on Windows" from the browser's long self-description. */
function device(agent: string | null) {
  if (!agent) return 'Unknown device';
  const browser = [['Edg/', 'Edge'], ['OPR/', 'Opera'], ['Firefox/', 'Firefox'], ['Chrome/', 'Chrome'], ['Safari/', 'Safari']].find(([mark]) => agent.includes(mark))?.[1];
  const system = [['Android', 'Android'], ['iPhone', 'iPhone'], ['iPad', 'iPad'], ['Windows', 'Windows'], ['Mac OS', 'Mac'], ['Linux', 'Linux']].find(([mark]) => agent.includes(mark))?.[1];
  return browser ? `${browser}${system ? ` on ${system}` : ''}` : agent.slice(0, 60);
}

const when = (value: string | null) => (value ? new Date(value).toLocaleString() : '—');

export function Sessions() {
  const [rows, setRows] = useState<Session[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const mine = currentSessionId();

  const load = useCallback(() => listSessions().then(
    (data) => { setRows(data); setError(''); },
    (err) => setError(`Could not load your sessions. ${err instanceof Error ? err.message : ''}`),
  ), []);
  useEffect(() => { load(); }, [load]);

  async function end(question: string, work: () => Promise<unknown>, done: string) {
    if (!(await confirmAction(question, 'Sign out'))) return;
    setBusy(true);
    try {
      await work();
      toast(done);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign it out');
    } finally {
      setBusy(false);
    }
  }

  const others = rows?.filter((r) => r.id !== mine).length ?? 0;

  return (
    <section className="section">
      <div className="sectionhead">
        <h2>Where you are signed in</h2>
        {others > 0 && (
          <button disabled={busy} className="danger" onClick={() => end('Sign out everywhere except this browser?', endOtherSessions, 'Other sessions signed out')}>
            Sign out all others
          </button>
        )}
      </div>
      <p className="muted">A signed-out session cannot renew itself. It can keep working for up to 15 minutes. If you do not recognise one, change your password too.</p>
      {error && <Alert>{error}</Alert>}
      {!rows && !error && <Loading />}
      {rows && (
        <div className="tablecard">
          <table>
            <thead><tr><th>Device</th><th>Network address</th><th>Signed in</th><th>Last used</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td title={r.userAgent ?? undefined}>{device(r.userAgent)}</td>
                  <td>{r.ipAddress ?? '—'}</td>
                  <td>{when(r.createdAt)}</td>
                  <td>{when(r.lastSeenAt)}</td>
                  <td>
                    {r.id === mine
                      ? <span className="badge good">This browser</span>
                      : <button className="link" disabled={busy} onClick={() => end(`Sign out ${device(r.userAgent)}?`, () => endSession(r.id), 'Session signed out')}>Sign out</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
