'use client';

import { useState } from 'react';
import { Flag } from 'lucide-react';
import { api } from '@/lib/api/client';
import { Button, Dialog, Field, Textarea, cn, useToast } from '@/components/ui';

// Sends a result or a shared file to the staff review queue.
export function ReportButton({ targetType, targetId, className, text }: { targetType: 'output' | 'upload'; targetId: string; className?: string; text?: boolean }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const reason = String(new FormData(e.currentTarget).get('reason')).trim();
    setBusy(true);
    const r = await api.post('/reports', { targetType, targetId, reason });
    setBusy(false);
    if (!r.ok) return toast('error', r.error.message);
    setOpen(false);
    toast('ok', 'Thank you. Our team will look at it.');
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn('focus-ring rounded-md p-2 text-muted hover:bg-surface-2 hover:text-foreground', className)} aria-label="Report" title="Report">
        <Flag className="h-4 w-4" />{text && <span className="ml-1 text-sm">Report</span>}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Report this content">
        {open && (
          <form onSubmit={send} className="space-y-3">
            <Field label="What is wrong with it?" htmlFor={`report-${targetId}`} hint="For example: unsafe, abusive, or uses someone's likeness without permission.">
              <Textarea id={`report-${targetId}`} name="reason" required minLength={3} maxLength={500} rows={4} />
            </Field>
            <Button type="submit" loading={busy}>Send report</Button>
          </form>
        )}
      </Dialog>
    </>
  );
}
