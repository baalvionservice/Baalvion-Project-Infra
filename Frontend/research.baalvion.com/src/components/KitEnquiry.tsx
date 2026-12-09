'use client';

import { useState, type FormEvent } from 'react';
import { sendKitEnquiry } from '@/lib/api';

export function KitEnquiry({ handle }: { handle: string }) {
  const [state, setState] = useState<{ kind: 'idle' | 'busy' | 'sent' | 'error'; text?: string }>({ kind: 'idle' });
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? '').trim();
    setState({ kind: 'busy' });
    try {
      const body: Record<string, string> = { name: s('name'), email: s('email'), message: s('message'), website: s('website') };
      if (s('company')) body.company = s('company');
      if (s('budget_note')) body.budget_note = s('budget_note');
      const r = await sendKitEnquiry(handle, body);
      setState({ kind: 'sent', text: r.note });
    } catch (err) { setState({ kind: 'error', text: err instanceof Error ? err.message : 'Could not send.' }); }
  }
  if (state.kind === 'sent') return <p role="status" className="alert" style={{ marginTop: 12 }}>{state.text}</p>;
  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 10, marginTop: 12 }}>
      <label>Your name<input className="input" name="name" required maxLength={100} autoComplete="name" /></label>
      <label>Your email (the creator will reply here)<input className="input" name="email" type="email" required maxLength={254} autoComplete="email" /></label>
      <label>Company or brand (optional)<input className="input" name="company" maxLength={120} autoComplete="organization" /></label>
      <label>Budget (optional)<input className="input" name="budget_note" maxLength={120} /></label>
      <label>What would you like to do together?<textarea className="input" name="message" rows={5} required minLength={20} maxLength={2000} /></label>
      {/* Hidden from people; automated form-fillers tend to fill it in, and then the message is refused. */}
      <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px' }}><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <button className="btn btn-primary" disabled={state.kind === 'busy'}>{state.kind === 'busy' ? 'Sending…' : 'Send message'}</button>
      {state.kind === 'error' && <p role="alert" className="alert bad">{state.text}</p>}
      <p className="note">Your email is shared only with this creator. Baalvion does not check who senders are, and does not guarantee a reply.</p>
    </form>
  );
}
