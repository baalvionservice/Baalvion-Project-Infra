'use client';

import { ExportButton } from './ExportButton';
import { useEffect, useState } from 'react';
import { listAudit, when, type AuditEvent } from '@/lib/api';
import { Alert, Empty, label, Loading, PageHeader, SearchField } from './ui/kit';

export function AuditLog() {
  const [events, setEvents] = useState<AuditEvent[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  const shown = events?.filter((e) =>
    !term || [e.actor_role, e.actor_id, e.action, e.target_type, e.target_id, e.note, JSON.stringify(e.after)].join(' ').toLowerCase().includes(term),
  );

  useEffect(() => {
    listAudit().then(setEvents, () => setError('Could not load the audit log.'));
  }, []);

  return (
    <>
      <PageHeader title="Audit log" description="The latest 200 changes made by staff.">
        <ExportButton kind="audit" />
      </PageHeader>
      <div className="toolbar">
        <SearchField value={search} onChange={setSearch} placeholder="Filter these entries" />
      </div>
      {error && <Alert>{error}</Alert>}
      {!events && !error && <Loading />}
      {events?.length === 0 && <Empty icon="activity" title="Nothing recorded yet" />}
      {events && events.length > 0 && shown?.length === 0 && <Empty icon="search" title="No entry matches" />}
      {shown && shown.length > 0 && (
        <div className="tablecard">
          <table>
            <thead>
              <tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Result</th><th>Note</th></tr>
            </thead>
            <tbody>
              {shown.map((e) => (
                <tr key={e.id}>
                  <td>{when(e)}</td>
                  <td>{label(e.actor_role)} (account {e.actor_id})</td>
                  <td>{e.action}</td>
                  <td>{e.target_type} {e.target_id}</td>
                  <td>{e.after ? Object.entries(e.after).map(([k, v]) => `${k}: ${v}`).join(', ') : ''}</td>
                  <td>{e.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
