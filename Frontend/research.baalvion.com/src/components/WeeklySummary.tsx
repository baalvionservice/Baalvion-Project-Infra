'use client';

import { useEffect, useState } from 'react';
import { authed } from '@/lib/auth';

interface Prefs { weekly_summary: boolean; email: string | null; last_sent_at: string | null }
interface Preview { available: boolean; subject?: string; text?: string }

// A preview of the weekly email built from the person's own stored numbers, and the switch for it. Off until they turn it on.
export function WeeklySummary() {
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    authed<Prefs>('/api/account/email-prefs').then(setPrefs, () => setPrefs(null));
    authed<Preview>('/api/account/weekly-preview').then(setPreview, () => setPreview({ available: false }));
  }, []);

  const save = async (on: boolean) => {
    setBusy(true); setError(null);
    try { setPrefs(await authed<Prefs>('/api/account/email-prefs', { method: 'PUT', body: JSON.stringify({ weekly_summary: on, consent: on ? true : undefined }) })); setAgree(false); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not save your choice. Please try again.'); }
    finally { setBusy(false); }
  };

  if (!prefs) return null;
  return (
    <section id="weekly" className="dcard ch-weekly" aria-label="Weekly summary email">
      <header><h2>Your weekly summary</h2></header>
      <p className="muted">A short email each week with how your connected channel did. It is off until you turn it on, and nothing is sent to you before that.</p>
      {preview?.available && preview.text
        ? <div><p className="note">This is what this week’s email would say, from your own numbers:</p><pre className="ch-mail" aria-label="Email preview">{preview.text}</pre></div>
        : <p className="note">Your preview appears here once your channel numbers have been read from YouTube.</p>}
      {prefs.weekly_summary ? (
        <p role="status">The weekly summary is <b>on</b>. It goes to {prefs.email}. <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={() => save(false)}>Turn it off</button></p>
      ) : (
        <div>
          <label className="check"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> Yes, email me the weekly summary at my sign-in address. It can include tips and news about Baalvion Research. I can stop it at any time.</label>
          <p><button type="button" className="btn btn-sm" disabled={!agree || busy} onClick={() => save(true)}>{busy ? 'Saving…' : 'Turn on the weekly summary'}</button></p>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
