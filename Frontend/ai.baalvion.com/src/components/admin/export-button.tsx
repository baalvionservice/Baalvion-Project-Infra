'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { download } from '@/lib/download';
import { Button, Dialog, Field, Input, useToast } from '@/components/ui';

const day = (d: Date) => d.toISOString().slice(0, 10);

/** CSV export with a date range; the server caps a single export at one year and audits it. */
export function ExportButton({ kind, label }: { kind: 'payments' | 'jobs' | 'users'; label: string }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [from, setFrom] = useState(day(new Date(Date.now() - 30 * 86_400_000)));
  const [to, setTo] = useState(day(new Date()));

  async function run() {
    setBusy(true);
    // `to` is inclusive for the person choosing it, so send the start of the next day.
    const end = new Date(`${to}T00:00:00Z`);
    end.setUTCDate(end.getUTCDate() + 1);
    const r = await download(`/admin/exports/${kind}.csv?from=${encodeURIComponent(`${from}T00:00:00Z`)}&to=${encodeURIComponent(end.toISOString())}`, `${kind}.csv`);
    setBusy(false);
    if (!r.ok) return toast('error', r.message);
    setOpen(false);
  }

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}><Download className="h-4 w-4" /> {label}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={label}>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="From" htmlFor={`${kind}-from`}><Input id={`${kind}-from`} type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="To (inclusive)" htmlFor={`${kind}-to`}><Input id={`${kind}-to`} type="date" value={to} min={from} max={day(new Date())} onChange={(e) => setTo(e.target.value)} /></Field>
          </div>
          <p className="text-xs text-muted">Up to one year per export. Every export is recorded in the audit log.</p>
          <Button onClick={run} loading={busy}>Download CSV</Button>
        </div>
      </Dialog>
    </>
  );
}
