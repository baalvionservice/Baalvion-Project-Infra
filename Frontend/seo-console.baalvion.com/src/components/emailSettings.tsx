'use client';

import { useCallback } from 'react';
import { Notice, Panel } from './ui';
import { api } from '@/lib/api';
import { useAction, useLoad } from '@/lib/useLoad';

interface Settings { alerts: boolean; monthly: boolean; sending: boolean }
const CHOICES = [
  ['alerts', 'Alerts', 'When an audit finds new serious problems, the score falls by 5 or more, or a scheduled audit fails.'],
  ['monthly', 'Monthly summary', 'Once a month for each website: score, what was fixed and what is still open.'],
] as const;

export function EmailSettings() {
  const { data, error, reload } = useLoad(useCallback(() => api<Settings>('/me/emails'), []));
  const action = useAction();
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return null;
  return (
    <Panel title="Your emails" note="These choices are yours, for this workspace.">
      <div className="space-y-3 p-5">
        {!data.sending && <Notice tone="warn">Email sending is not switched on yet. Your choices are saved.</Notice>}
        {action.error && <Notice tone="error">{action.error}</Notice>}
        {CHOICES.map(([key, label, hint]) => (
          <label key={key} className="flex items-start gap-3">
            <input type="checkbox" className="mt-1" checked={data[key]} disabled={action.busy}
              onChange={(e) => void action.run(async () => { await api('/me/emails', { method: 'PATCH', body: { [key]: e.target.checked } }); await reload(); })} />
            <span><span className="font-medium text-ink">{label}</span><span className="block text-muted">{hint}</span></span>
          </label>
        ))}
        <p className="text-[12.5px] text-muted">Reminders that a paid plan is ending are always sent to admins.</p>
      </div>
    </Panel>
  );
}
