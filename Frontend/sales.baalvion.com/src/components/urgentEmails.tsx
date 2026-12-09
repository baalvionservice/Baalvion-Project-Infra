'use client';

import { useCallback, useState } from 'react';
import { Button, Field, Notice, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import type { AlertSettings } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

const SLOTS = [0, 1, 2];

export function UrgentEmails() {
  const { base } = useWorkspace();
  const load = useCallback(() => api<AlertSettings>(`${base}/alerts`), [base]);
  const { data, error, reload } = useLoad(load);
  const action = useAction();
  const [saved, setSaved] = useState(false);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const emails = new FormData(event.currentTarget).getAll('email').map((v) => String(v).trim()).filter(Boolean);
    setSaved(false);
    void action.run(async () => {
      await api(`${base}/alerts`, { method: 'PUT', body: { emails } });
      await reload();
      setSaved(true);
    });
  }

  return (
    <Panel title="Urgent message emails">
      {error && <div className="p-4"><Notice tone="error">{error}</Notice></div>}
      {data && (
        <form onSubmit={submit} className="p-4">
          <p className="mb-4 max-w-2xl">
            When your assistant takes an urgent message, such as a patient in pain or a complaint, these addresses get an email.
            If the message is still waiting after {data.remindAfterMinutes} minutes, they get one reminder.
            The email does not include the caller’s name, number or message.
          </p>
          {!data.sending && (
            <div className="mb-4">
              <Notice tone="warn">
                {data.isDemo
                  ? 'This is a sample account, so it sends no email.'
                  : 'Baalvion has not switched email sending on yet, so nothing is sent. You can save your addresses now.'}
              </Notice>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-3">
            {SLOTS.map((i) => (
              <Field key={i} label={`Email ${i + 1}`}>
                <input name="email" type="email" maxLength={254} defaultValue={data.emails[i] ?? ''} className="control" />
              </Field>
            ))}
          </div>
          <Button type="submit" tone="primary" busy={action.busy} className="mt-4">Save addresses</Button>
          {action.error && <div className="mt-3"><Notice tone="error">{action.error}</Notice></div>}
          {saved && <div className="mt-3"><Notice>Saved.</Notice></div>}
        </form>
      )}
    </Panel>
  );
}
