'use client';

import { useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { api } from '@/lib/api/client';
import { download } from '@/lib/download';
import { useIdentity } from '@/lib/auth/identity';
import { Button, Dialog, ErrorState, Field, Input, useToast } from '@/components/ui';

const PHRASE = 'DELETE MY DATA';

export function YourData() {
  const toast = useToast();
  const { signOut } = useIdentity();
  const [exporting, setExporting] = useState(false);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function exportData() {
    setExporting(true);
    const r = await download('/me/export', 'baalvion-ai-data.json');
    setExporting(false);
    toast(r.ok ? 'ok' : 'error', r.ok ? 'Your data has been downloaded. File links inside last 24 hours.' : r.message);
  }

  async function erase() {
    setBusy(true);
    setError(null);
    const r = await api.post('/me/erase', { confirm: typed });
    setBusy(false);
    if (!r.ok) return setError(r.error.message);
    setOpen(false);
    await signOut();
    // A full page load: signing out makes the dashboard send people to sign in, which would win
    // over a soft navigation and leave them with no word that the deletion worked.
    window.location.assign('/?erased=1');
  }

  return (
    <>
      <section className="card p-6">
        <h2 className="heading text-base">Download your data</h2>
        <p className="mt-2 text-sm text-muted">A copy of everything Baalvion AI holds about you: generations, files, credits, payments and settings, as one JSON file with download links for your files.</p>
        <Button variant="secondary" className="mt-4" onClick={exportData} loading={exporting}><Download className="h-4 w-4" /> Download my data</Button>
      </section>
      <section className="card border-danger/40 p-6">
        <h2 className="heading text-base">Delete your Baalvion AI data</h2>
        <p className="mt-2 text-sm text-muted">Permanently deletes your generations, uploads, projects, prompts, API keys and billing details, and forfeits unused credits. Payment records are kept, unlinked from you, because the law requires us to keep accounting records. So that free monthly credits and promo codes cannot be claimed twice, we also keep a scrambled one-way fingerprint of your sign-in until they lapse. Your Baalvion sign-in is not deleted; it is shared with other Baalvion products.</p>
        <Button variant="danger" className="mt-4" onClick={() => { setTyped(''); setError(null); setOpen(true); }}><Trash2 className="h-4 w-4" /> Delete my data</Button>
      </section>
      <Dialog open={open} onClose={() => setOpen(false)} title="Delete your Baalvion AI data">
        <div className="space-y-4">
          <p className="text-sm text-muted">This cannot be undone. Download your data first if you want a copy. If you have a subscription, cancel it before deleting.</p>
          <Field label={`Type ${PHRASE} to confirm`} htmlFor="erase-phrase">
            <Input id="erase-phrase" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </Field>
          {error && <ErrorState title="Not deleted" message={error} />}
          <div className="flex gap-2">
            <Button variant="danger" disabled={typed !== PHRASE} loading={busy} onClick={erase}>Delete permanently</Button>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
