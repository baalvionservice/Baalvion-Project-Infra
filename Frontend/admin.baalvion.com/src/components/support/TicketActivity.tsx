'use client';

import { useQuery } from '@tanstack/react-query';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDateTime } from '@/lib/utils/format';
import { supportApi } from '@/lib/api/support';

const LABEL: Record<string, string> = {
  'ticket.created': 'Ticket created', 'ticket.viewed': 'Viewed', 'ticket.assigned': 'Assigned', 'ticket.unassigned': 'Unassigned',
  'ticket.escalated': 'Escalated', 'ticket.closed': 'Closed', 'status.changed': 'Status changed', 'priority.changed': 'Priority changed',
  'reply.sent': 'Reply sent to customer', 'note.added': 'Internal note added', 'message.received': 'Customer message received',
  'feedback.received': 'Customer feedback received', 'sla.breached': 'SLA missed', 'customer.erased': 'Customer data erased',
  'tags.changed': 'Tags changed', 'email.routed': 'Created from email',
};

function detail(d: Record<string, unknown>): string {
  const bits: string[] = [];
  if (d.from !== undefined && d.to !== undefined) bits.push(`${String(d.from ?? '—')} → ${String(d.to ?? '—')}`);
  if (d.level) bits.push(`level ${String(d.level)}${d.toRole ? ` (${String(d.toRole)})` : ''}${d.auto ? ', automatic' : ''}`);
  if (d.rating) bits.push(`${String(d.rating)}/5`);
  if (d.channel) bits.push(String(d.channel));
  return bits.join(' · ');
}

/** Who did what to this ticket, and when. Append-only on the server — nothing here can be edited. */
export default function TicketActivity({ ticketId }: { ticketId: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['ticket-activity', ticketId],
    queryFn: () => supportApi.listActivity(ticketId).then((r) => r.data.data),
  });
  if (isLoading) return <div className="space-y-2 p-4">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-8 w-full" />)}</div>;
  if (isError) return <p className="p-4 text-xs text-muted-foreground">You do not have access to this ticket&apos;s history.</p>;
  return (
    <ol className="space-y-2 px-4 py-3">
      {(data ?? []).map((a) => (
        <li key={a.id} className="flex gap-3 text-xs">
          <span className="w-36 shrink-0 text-muted-foreground">{formatDateTime(a.createdAt)}</span>
          <span className="flex-1">
            <span className="font-medium">{LABEL[a.action] ?? a.action}</span>
            {detail(a.details) && <span className="text-muted-foreground"> — {detail(a.details)}</span>}
            <span className="block text-muted-foreground">
              {a.actorType === 'staff' ? (a.actorLabel ?? a.actorId ?? 'Staff') : a.actorType === 'system' ? 'System' : a.actorType === 'email' ? 'Inbound email' : 'Customer'}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
