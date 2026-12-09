'use client';

import { useAdmin } from '@/components/admin/use-admin';
import { date } from '@/lib/format';
import { Badge, Button, ErrorState, LoadingState } from '@/components/ui';

interface Check { key: string; label: string; state: 'ok' | 'missing' | 'problem' | 'optional'; detail: string }
interface Setup {
  mode: 'test' | 'live' | null; checks: Check[]; reminder: string;
  webhook: { url: string; events: string[]; lastReceivedAt: string | null; unprocessed: number };
}

const TONE = { ok: 'ok', missing: 'warn', problem: 'danger', optional: 'neutral' } as const;
const WORD = { ok: 'Ready', missing: 'To do', problem: 'Problem', optional: 'Optional' } as const;

// Everything between pasting the keys and taking a first payment, checked against Razorpay itself.
export function PaymentSetup() {
  const { data, error, reload } = useAdmin<Setup>('/payments/setup');
  if (error) return <div className="mb-8"><ErrorState message={error} /></div>;
  if (!data) return <div className="mb-8"><LoadingState rows={2} /></div>;
  const left = data.checks.filter((c) => c.state === 'missing' || c.state === 'problem').length;
  return (
    <section className="card mb-8 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="heading text-lg">Payment setup</h2>
        {data.mode && <Badge tone={data.mode === 'live' ? 'accent' : 'iris'}>{data.mode} mode</Badge>}
        <Badge tone={left ? 'warn' : 'ok'}>{left ? `${left} to do` : 'Ready'}</Badge>
        <Button variant="secondary" size="sm" className="ml-auto" onClick={() => void reload()}>Check again</Button>
      </div>
      <ul className="mt-4 divide-y divide-line border-y border-line text-sm">
        {data.checks.map((c) => (
          <li key={c.key} className="flex flex-wrap items-baseline gap-3 py-2.5">
            <span className="w-20 shrink-0"><Badge tone={TONE[c.state]}>{WORD[c.state]}</Badge></span>
            <span className="w-40 shrink-0 font-medium">{c.label}</span>
            <span className="min-w-0 flex-1 basis-48 text-muted">{c.detail}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 space-y-2 text-sm">
        <p><span className="font-medium">Webhook address for Razorpay:</span> <code className="break-all font-mono text-xs">{data.webhook.url}</code></p>
        <p className="text-muted">Last notification received: {data.webhook.lastReceivedAt ? date(data.webhook.lastReceivedAt) : 'none yet'}{data.webhook.unprocessed > 0 && ` · ${data.webhook.unprocessed} not processed`}</p>
        <details>
          <summary className="focus-ring cursor-pointer text-muted underline">Events to tick ({data.webhook.events.length})</summary>
          <p className="mt-2 break-words font-mono text-xs text-muted">{data.webhook.events.join(', ')}</p>
        </details>
        <p className="text-muted">{data.reminder}</p>
      </div>
    </section>
  );
}
