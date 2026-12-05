'use client';

import { useCallback, useState } from 'react';
import { Loading } from '@/components/gate';
import { useMe } from '@/components/me';
import { Button, Empty, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { BASE_PATH } from '@/lib/session';
import { date } from '@/lib/text';
import type { ApiKeys } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

const ENDPOINTS = [['/sites', 'Your websites with their latest result'], ['/sites/{id}', 'One website'], ['/sites/{id}/report', 'The client report as data'], ['/issues?status=open&page=1', 'Issues, 50 a page; also siteId and severity']] as const;

export default function ApiAccessPage() {
  const { isAdmin } = useMe();
  const { data, error, reload } = useLoad(useCallback(() => api<ApiKeys>('/api-keys'), []));
  const action = useAction();
  const [token, setToken] = useState('');
  if (!isAdmin) return <Notice tone="warn">Only admins manage API keys.</Notice>;
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Loading />;
  const base = `${window.location.origin}${BASE_PATH}/api/v1`;

  function make(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const name = String(new FormData(element).get('name') ?? '').trim();
    void action.run(async () => {
      setToken((await api<{ token: string }>('/api-keys', { method: 'POST', body: { name } })).token);
      element.reset();
      await reload();
    });
  }

  return (
    <>
      <PageHeader title="API access" note="Let your own software read your results. Keys can read, never change anything." />
      <div className="space-y-6">
        {action.error && <Notice tone="error">{action.error}</Notice>}
        {!data.included && <Notice tone="warn">API access comes with a paid plan.</Notice>}
        {data.included && (
          <Panel title="New key">
            <form onSubmit={make} className="flex flex-wrap items-end gap-4 p-5">
              <Field label="What will use it?"><input name="name" required minLength={2} maxLength={60} className="control" /></Field>
              <Button type="submit" tone="primary" busy={action.busy}>Create key</Button>
            </form>
            {token && <div className="border-t border-line p-5"><Field label="Copy this now. It is not shown again, and anyone who has it can read your results."><input readOnly aria-label="New API key" value={token} onFocus={(e) => e.target.select()} className="control font-mono text-[12.5px]" /></Field></div>}
          </Panel>
        )}
        <Panel title="Your keys">
          {data.items.length === 0 ? <Empty>No keys.</Empty> : (
            <div className="overflow-x-auto"><table className="sheet">
              <thead><tr><th>Name</th><th>Starts with</th><th>Made</th><th>Last used</th><th></th></tr></thead>
              <tbody>{data.items.map((k) => (
                <tr key={k.id}><td className="name">{k.name}</td><td className="font-mono">{k.starts}…</td><td>{date(k.createdAt)}</td><td>{date(k.lastUsedAt)}</td>
                  <td><Button tone="danger" onClick={() => { if (window.confirm(`Remove the key "${k.name}"? Whatever uses it stops working.`)) void action.run(async () => { await api(`/api-keys/${k.id}`, { method: 'DELETE' }); setToken(''); await reload(); }); }}>Remove</Button></td></tr>
              ))}</tbody>
            </table></div>
          )}
        </Panel>
        <Panel title="How to use it">
          <div className="space-y-3 p-5">
            <p>Send the key with each request. Up to 60 requests a minute for each key.</p>
            <pre className="overflow-x-auto rounded-md bg-sand p-3 text-[12.5px]">{`curl -H "Authorization: Bearer YOUR_KEY" ${base}/sites`}</pre>
            <ul className="space-y-1">{ENDPOINTS.map(([path, what]) => <li key={path}><code>GET {path}</code> <span className="text-muted">{what}</span></li>)}</ul>
          </div>
        </Panel>
      </div>
    </>
  );
}
