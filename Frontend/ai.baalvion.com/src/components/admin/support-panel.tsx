'use client';

import { api } from '@/lib/api/client';
import { useAdmin } from '@/components/admin/use-admin';
import { relativeTime } from '@/lib/format';
import { Button, ErrorState, LoadingState, Textarea, useToast } from '@/components/ui';

interface Note { id: string; authorId: string; body: string; at: string }
interface Timeline { workspaces: { id: string; name: string; kind: string; role: string }[]; events: { at: string; kind: string; summary: string; ref: string }[] }

export function SupportPanel({ userId }: { userId: string }) {
  const toast = useToast();
  const notes = useAdmin<Note[]>(`/users/${userId}/notes`);
  const timeline = useAdmin<Timeline>(`/users/${userId}/timeline`);

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const r = await api.post(`/admin/users/${userId}/notes`, { body: String(new FormData(form).get('body')) });
    if (!r.ok) return toast('error', r.error.message);
    form.reset();
    void notes.reload();
  }

  if (notes.error ?? timeline.error) return <ErrorState message={(notes.error ?? timeline.error)!} />;
  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-2">
      <section className="card p-5">
        <h2 className="heading text-base">Support notes</h2>
        <form onSubmit={add} className="mt-3 space-y-2">
          <Textarea name="body" aria-label="New note" required minLength={2} maxLength={2000} rows={3} placeholder="What the customer asked and what was done" />
          <Button type="submit" size="sm" variant="secondary">Add note</Button>
        </form>
        <ul className="mt-4 divide-y divide-line text-sm">
          {notes.data?.map((n) => <li key={n.id} className="py-2"><p className="whitespace-pre-wrap">{n.body}</p><p className="text-xs text-muted">{relativeTime(n.at)} · {n.authorId.slice(0, 8)}</p></li>)}
        </ul>
      </section>
      <section className="card p-5">
        <h2 className="heading text-base">Timeline</h2>
        {!timeline.data ? <LoadingState rows={3} /> : (
          <>
            <p className="mt-1 text-xs text-muted">{timeline.data.workspaces.map((w) => `${w.kind === 'personal' ? 'Personal' : w.name} (${w.role})`).join(', ') || 'No workspaces'}</p>
            <ul className="mt-3 max-h-96 space-y-1.5 overflow-y-auto text-sm">
              {timeline.data.events.map((e, i) => <li key={`${e.ref}-${i}`} className="flex gap-3"><span className="w-20 shrink-0 text-xs text-muted">{relativeTime(e.at)}</span><span className="min-w-0 break-words"><span className="eyebrow mr-1.5">{e.kind}</span>{e.summary}</span></li>)}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
