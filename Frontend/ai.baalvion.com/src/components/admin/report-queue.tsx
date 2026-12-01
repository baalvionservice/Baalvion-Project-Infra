'use client';

import { api } from '@/lib/api/client';
import { useAdmin } from '@/components/admin/use-admin';
import { FilePreview } from '@/components/content/file-preview';
import { relativeTime } from '@/lib/format';
import { Button, ErrorState, LoadingState, useToast } from '@/components/ui';

interface Report { id: string; targetType: string; targetId: string; reason: string; reporterId: string; createdAt: string; contentType: string | null; url: string | null }

export function ReportQueue() {
  const toast = useToast();
  const { data, error, reload } = useAdmin<Report[]>('/moderation/reports');

  async function resolve(r: Report, action: 'remove' | 'dismiss') {
    const reason = prompt(action === 'remove' ? 'Why is this being removed? The file is deleted and cannot be uploaded again. (logged)' : 'Why is this report being dismissed? (logged)');
    if (!reason) return;
    const res = await api.post(`/admin/moderation/reports/${r.id}/resolve`, { action, reason });
    if (!res.ok) return toast('error', res.error.message);
    void reload();
  }

  return (
    <section className="mb-8">
      <h2 className="heading mb-3 text-lg">Reported content</h2>
      {error ? <ErrorState message={error} /> : !data ? <LoadingState rows={2} /> : data.length === 0 ? <p className="text-sm text-muted">No open reports.</p> : (
        <ul className="divide-y divide-line border-y border-line">
          {data.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-4 py-3 text-sm">
              <div className="h-24 w-24 shrink-0 overflow-hidden border border-line">{r.url ? <FilePreview file={{ kind: r.contentType?.split('/')[0] ?? 'image', url: r.url }} controls /> : null}</div>
              <div className="min-w-0 flex-1"><p>{r.reason}</p><p className="text-xs text-muted">{r.targetType} · reported {relativeTime(r.createdAt)} by {r.reporterId.slice(0, 8)}</p></div>
              <Button size="sm" variant="danger" onClick={() => resolve(r, 'remove')}>Remove content</Button>
              <Button size="sm" variant="ghost" onClick={() => resolve(r, 'dismiss')}>Dismiss</Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
