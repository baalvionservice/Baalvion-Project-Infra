'use client';

import { ExportButton } from './ExportButton';
import { useEffect, useState } from 'react';
import { listAudit, when, type AuditEvent } from '@/lib/api';

export function AuditLog() {
  const [events, setEvents] = useState<AuditEvent[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    listAudit().then(setEvents, () => setError('Could not load the audit log.'));
  }, []);

  return (
    <>
      <div className="title"><h1>Audit log</h1><ExportButton kind="audit" /></div>
      <p className="muted">The latest 200 changes made by staff.</p>
      {error && <p role="alert" className="error">{error}</p>}
      {events?.length === 0 && <p className="muted">Nothing recorded yet.</p>}
      {events && events.length > 0 && (
        <div className="scroll">
          <table>
            <thead>
              <tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Result</th><th>Note</th></tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td>{when(e)}</td>
                  <td>{e.actor_role} (account {e.actor_id})</td>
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
