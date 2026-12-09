'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { UserPlus, ShieldAlert } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import CreateDialog from '@/components/common/CreateDialog';
import { supportApi, canDo } from '@/lib/api/support';
import type { SupportMe, SupportSite } from '@/lib/types/support.types';

const messageOf = (e: unknown) =>
  (e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message
  ?? (e as { message?: string })?.message ?? 'Something went wrong';

const ROLE_HELP: Record<string, string> = {
  support_readonly: 'Can read tickets and history. Cannot reply or change anything.',
  support_agent: 'Replies, notes, status, escalation and closing, for the chosen sites.',
  support_lead: 'Everything an agent does, plus assigning tickets, macros, reports by agent and customer timelines.',
  support_manager: 'Everything a lead does, plus managing staff on their own sites and customer data export/erasure.',
};

function GrantDialog({ me, sites }: { me: SupportMe; sites: SupportSite[] }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('support_agent');
  const [all, setAll] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const roles = ['support_readonly', 'support_agent', 'support_lead', ...(me.platform ? ['support_manager'] : [])];
  const grant = useMutation({
    mutationFn: () => supportApi.grantAgent({ email: email.trim(), role, allSites: all, siteIds: all ? [] : picked }),
    onSuccess: () => { toast.success('Support access saved'); setOpen(false); setEmail(''); setPicked([]); setAll(false); void qc.invalidateQueries({ queryKey: ['support-agents'] }); },
    onError: (e) => toast.error(messageOf(e)),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline" className="gap-1.5 text-xs"><UserPlus className="h-3.5 w-3.5" /> Grant access</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Grant support access</DialogTitle>
          <DialogDescription>The person must already have a Baalvion account. Access takes effect on their next request.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="sg-email">Account email</Label><Input id="sg-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="space-y-1.5">
            <Label>Role</Label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{roles.map((r) => <SelectItem key={r} value={r} className="text-xs">{r.replace('support_', '')}</SelectItem>)}</SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{ROLE_HELP[role]}</p>
          </div>
          <div className="space-y-1.5">
            <Label>Sites</Label>
            {me.platform && (
              <label className="flex items-center gap-2 text-xs"><Checkbox checked={all} onCheckedChange={(v) => setAll(v === true)} /> All sites (including future ones)</label>
            )}
            {!all && (
              <div className="max-h-40 space-y-1 overflow-y-auto rounded border p-2">
                {sites.map((s) => (
                  <label key={s.id} className="flex items-center gap-2 text-xs">
                    <Checkbox checked={picked.includes(s.id)} onCheckedChange={(v) => setPicked((p) => (v === true ? [...p, s.id] : p.filter((x) => x !== s.id)))} />
                    {s.name} <span className="text-muted-foreground">{s.domain}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
        <DialogFooter><Button disabled={!email.trim() || (!all && picked.length === 0) || grant.isPending} onClick={() => grant.mutate()}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function SupportTeam({ me, sites }: { me: SupportMe; sites: SupportSite[] }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['support-agents'], queryFn: () => supportApi.listAgents().then((r) => r.data.data) });
  const status = useMutation({
    mutationFn: (v: { id: string; s: 'active' | 'suspended' }) => supportApi.setAgentStatus(v.id, v.s),
    onSuccess: () => { toast.success('Updated'); void qc.invalidateQueries({ queryKey: ['support-agents'] }); },
    onError: (e) => toast.error(messageOf(e)),
  });
  const name = (id: string) => sites.find((s) => s.id === id)?.name ?? id;
  const manage = canDo(me, 'agent.manage');

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm">Support team</CardTitle>
            {manage && <GrantDialog me={me} sites={sites} />}
          </div>
          <CardDescription>Who can work the desk, and which sites each person can see.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? <Skeleton className="h-24 w-full" /> : (
            <table className="w-full text-xs">
              <thead><tr className="text-left text-muted-foreground"><th className="py-1">Person</th><th>Role</th><th>Sites</th><th>Status</th><th /></tr></thead>
              <tbody>
                {(data ?? []).map((a) => (
                  <tr key={a.userId} className="border-t align-top">
                    <td className="py-1.5"><span className="font-medium">{a.displayName || a.email}</span><span className="block text-muted-foreground">{a.email}</span></td>
                    <td className="capitalize">{a.role.replace('support_', '')}</td>
                    <td>{a.allSites ? <Badge variant="secondary" className="text-[10px]">All sites</Badge> : a.siteIds.map(name).join(', ') || '—'}</td>
                    <td><Badge variant={a.status === 'active' ? 'outline' : 'destructive'} className="text-[10px]">{a.status}</Badge></td>
                    <td className="text-right">
                      {manage && a.userId !== me.userId && (
                        <Button size="sm" variant="ghost" className="h-6 text-xs" disabled={status.isPending}
                          onClick={() => status.mutate({ id: a.userId, s: a.status === 'active' ? 'suspended' : 'active' })}>
                          {a.status === 'active' ? 'Suspend' : 'Reactivate'}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
                {(data ?? []).length === 0 && <tr><td colSpan={5} className="py-3 text-muted-foreground">No support staff yet.</td></tr>}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {canDo(me, 'customer.privacy') && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm"><ShieldAlert className="h-4 w-4" /> Customer data requests</CardTitle>
            <CardDescription>
              For verified requests only. Both actions cover the sites you manage and are written to the permanent history. Check the request with your legal contact before erasing.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <CreateDialog
              trigger="Export a customer's data" triggerProps={{ size: 'sm', variant: 'outline', className: 'text-xs' }}
              title="Export customer data" description="Downloads the customer's tickets and the messages they can see. Internal notes are not included."
              submitLabel="Export" successMessage="Export downloaded"
              fields={[{ name: 'email', label: 'Customer email', required: true, maxLength: 254 }]}
              onSubmit={async (v) => {
                const out = (await supportApi.exportCustomer(v.email)).data.data;
                const url = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
                const a = document.createElement('a'); a.href = url; a.download = 'customer-export.json'; a.click(); URL.revokeObjectURL(url);
              }}
            />
            <CreateDialog
              trigger="Erase a customer's data" triggerProps={{ size: 'sm', variant: 'destructive', className: 'text-xs' }}
              title="Erase customer data" description="Permanent. Names, email addresses and message text on the customer's tickets are replaced. The action history is kept, without the customer's details."
              submitLabel="Erase permanently" successMessage="Customer data erased"
              fields={[
                { name: 'email', label: 'Customer email', required: true, maxLength: 254 },
                { name: 'reason', label: 'Request reference / reason', required: true, maxLength: 200, help: 'Recorded in the history. Minimum 5 characters.', validate: (v) => (v.length < 5 ? 'Please give a fuller reason' : null) },
              ]}
              onSubmit={async (v) => { const r = (await supportApi.eraseCustomer(v.email, v.reason)).data.data; toast.message(`${r.ticketsAnonymized} ticket(s) anonymized`); }}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
