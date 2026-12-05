'use client';

import { useCallback } from 'react';
import { Loading } from '@/components/gate';
import { useMe } from '@/components/me';
import { Button, Empty, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { BASE_PATH } from '@/lib/session';
import { date } from '@/lib/text';
import type { Leads } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

export default function LeadsPage() {
  const { isAdmin, canWork } = useMe();
  const { data, error, reload } = useLoad(useCallback(() => api<Leads>('/leads'), []));
  const action = useAction();

  if (!canWork) return <Notice tone="warn">Viewers do not see enquiries.</Notice>;
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Loading />;
  const code = `<iframe src="${window.location.origin}${BASE_PATH}/embed/${data.form.widgetKey}" title="Free website check" style="width:100%;max-width:480px;height:430px;border:0"></iframe>`;

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void action.run(async () => {
      await api('/leads/form', { method: 'PATCH', body: { brandName: String(form.get('brandName') ?? '').trim(), brandColor: String(form.get('brandColor') ?? '').trim().toLowerCase() } });
      await reload();
    });
  }

  return (
    <>
      <PageHeader title="Enquiries" note="Put the free website check on your own site. People who use it and agree to be contacted appear here." />
      <div className="space-y-6">
        {action.error && <Notice tone="error">{action.error}</Notice>}
        <Panel title="Your form" note={data.form.leadsMonthly === null ? undefined : `Your plan takes ${data.form.leadsMonthly} enquiries a month.`}>
          <div className="space-y-4 p-5">
            {isAdmin && (
              <form onSubmit={save} className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]">
                <Field label="Name shown"><input name="brandName" maxLength={80} placeholder={data.form.name} defaultValue={data.form.brandName ?? ''} className="control" /></Field>
                <Field label="Button colour"><input name="brandColor" pattern="#[0-9a-fA-F]{6}" placeholder="#4f3fd6" defaultValue={data.form.brandColor ?? ''} className="control" /></Field>
                <Button type="submit" tone="primary" busy={action.busy}>Save</Button>
              </form>
            )}
            <Field label="Paste this into your website" hint="Choose a dark button colour so its white text stays readable."><textarea readOnly rows={3} value={code} onFocus={(e) => e.currentTarget.select()} className="control font-mono text-[12.5px]" /></Field>
            <a className="link" href={`${BASE_PATH}/embed/${data.form.widgetKey}`} target="_blank" rel="noreferrer">See the form</a>
          </div>
        </Panel>
        <div className="panel overflow-x-auto">
          {data.items.length === 0 ? <Empty>No enquiries yet.</Empty> : (
            <table className="sheet">
              <thead><tr><th>Date</th><th>Email</th><th>Website</th><th>Score</th><th>Report</th><th></th></tr></thead>
              <tbody>{data.items.map((l) => (
                <tr key={l.id}>
                  <td>{date(l.createdAt)}</td><td className="break-all">{l.email}</td><td className="break-all">{l.url}</td><td>{l.score}</td>
                  <td>{l.reportId ? <a className="link" href={`${BASE_PATH}/report/${l.reportId}`} target="_blank" rel="noreferrer">Open</a> : 'Expired'}</td>
                  <td>{isAdmin && <Button tone="danger" onClick={() => { if (window.confirm(`Delete the enquiry from ${l.email}?`)) void action.run(async () => { await api(`/leads/${l.id}`, { method: 'DELETE' }); await reload(); }); }}>Delete</Button>}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}
