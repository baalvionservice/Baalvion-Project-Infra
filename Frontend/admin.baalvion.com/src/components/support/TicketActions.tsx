'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowUpRight, CheckCircle2, LinkIcon, UserCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import CreateDialog from '@/components/common/CreateDialog';
import { supportApi, canDo } from '@/lib/api/support';
import type { SupportMe, SupportTicket, TicketStatus, TicketPriority } from '@/lib/types/support.types';

const messageOf = (e: unknown) =>
  (e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message
  ?? (e as { message?: string })?.message ?? 'Something went wrong';

const NEXT_LEVEL: Record<number, string> = { 0: 'a team lead', 1: 'a manager', 2: 'a platform administrator' };

/** Every control is shown only if the desk would let this person use it; the server re-checks. */
export default function TicketActions({ ticket, me, onChanged }: { ticket: SupportTicket; me: SupportMe; onChanged: (t: SupportTicket) => void }) {
  const qc = useQueryClient();
  const done = (t: SupportTicket) => {
    onChanged(t);
    void qc.invalidateQueries({ queryKey: ['support-tickets'] });
    void qc.invalidateQueries({ queryKey: ['support-stats'] });
    void qc.invalidateQueries({ queryKey: ['ticket-activity', ticket.id] });
  };
  const update = useMutation({
    mutationFn: (patch: Parameters<typeof supportApi.updateTicket>[1]) => supportApi.updateTicket(ticket.id, patch).then((r) => r.data.data),
    onSuccess: done, onError: (e) => toast.error(messageOf(e)),
  });

  const canAssign = canDo(me, 'ticket.assign');
  const { data: team } = useQuery({
    queryKey: ['support-agents'], enabled: canAssign,
    queryFn: () => supportApi.listAgents().then((r) => r.data.data),
  });
  const assignable = (team ?? []).filter((a) =>
    a.status === 'active' && a.role !== 'support_readonly' && (a.allSites || (ticket.siteId ? a.siteIds.includes(ticket.siteId) : false)));

  const final = ticket.status === 'resolved' || ticket.status === 'closed';
  const canUpdate = canDo(me, 'ticket.update');
  const canEscalate = canDo(me, 'ticket.escalate') && !final && ticket.escalationLevel < 3;
  const canClose = canDo(me, 'ticket.close') && ticket.status !== 'closed';

  const canRevoke = canDo(me, 'ticket.revoke_access');
  const revoke = useMutation({
    mutationFn: () => supportApi.revokeCustomerAccess(ticket.id),
    onSuccess: () => {
      toast.success('Customer links revoked. The next email you send includes a fresh one.');
      void qc.invalidateQueries({ queryKey: ['ticket-activity', ticket.id] });
    },
    onError: (e) => toast.error(messageOf(e)),
  });

  if (!canUpdate && !canEscalate && !canClose && !canRevoke) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2">
      {canUpdate && (
        <>
          <Select value={ticket.priority} onValueChange={(v) => update.mutate({ priority: v as TicketPriority })}>
            <SelectTrigger className="h-7 w-28 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>{['low', 'medium', 'high', 'urgent'].map((p) => <SelectItem key={p} value={p} className="text-xs capitalize">{p}</SelectItem>)}</SelectContent>
          </Select>
          {ticket.status !== 'escalated' && (
            <Select value={ticket.status} onValueChange={(v) => update.mutate({ status: v as TicketStatus })}>
              <SelectTrigger className="h-7 w-28 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {['open', 'pending', 'resolved', 'closed'].map((s) => <SelectItem key={s} value={s} className="text-xs capitalize">{s}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          {ticket.assigneeId !== me.userId && (
            <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" disabled={update.isPending}
              onClick={() => update.mutate({ assigneeId: me.userId })}>
              <UserCheck className="h-3.5 w-3.5" /> Take it
            </Button>
          )}
        </>
      )}
      {canAssign && (
        <Select value={ticket.assigneeId ?? ''} onValueChange={(v) => update.mutate({ assigneeId: v })}>
          <SelectTrigger className="h-7 w-44 text-xs"><SelectValue placeholder={ticket.assigneeName ?? 'Assign to…'} /></SelectTrigger>
          <SelectContent>
            {assignable.length === 0 && <div className="px-2 py-1.5 text-xs text-muted-foreground">No agents on this site</div>}
            {assignable.map((a) => <SelectItem key={a.userId} value={a.userId} className="text-xs">{a.displayName || a.email}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
      {canEscalate && (
        <CreateDialog
          trigger={<><ArrowUpRight className="h-3.5 w-3.5" /> Escalate</>}
          triggerProps={{ size: 'sm', variant: 'outline', className: 'h-7 gap-1 text-xs' }}
          title="Escalate this ticket"
          description={`This hands the ticket to ${NEXT_LEVEL[ticket.escalationLevel] ?? 'the next level'}. The reason is recorded in the ticket history.`}
          submitLabel="Escalate" successMessage="Ticket escalated"
          fields={[{ name: 'reason', label: 'Why is this being escalated?', type: 'textarea', required: true, maxLength: 2000 }]}
          onSubmit={async (v) => done((await supportApi.escalateTicket(ticket.id, v.reason)).data.data)}
        />
      )}
      {canRevoke && (
        <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" disabled={revoke.isPending}
          title="Invalidate every access link already emailed to the customer for this ticket"
          onClick={() => { if (window.confirm('Revoke every link already sent to the customer for this ticket? They can still reply by email.')) revoke.mutate(); }}>
          <LinkIcon className="h-3.5 w-3.5" /> Revoke links
        </Button>
      )}
      {canClose && (
        <CreateDialog
          trigger={<><CheckCircle2 className="h-3.5 w-3.5" /> Close</>}
          triggerProps={{ size: 'sm', variant: 'outline', className: 'h-7 gap-1 text-xs' }}
          title="Close this ticket"
          description="The customer is asked to rate their experience."
          submitLabel="Close ticket" successMessage="Ticket closed"
          fields={[{ name: 'resolution', label: 'Resolution note (internal)', type: 'textarea', maxLength: 2000 }]}
          onSubmit={async (v) => done((await supportApi.closeTicket(ticket.id, v.resolution)).data.data)}
        />
      )}
    </div>
  );
}
