'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import CreateDialog from '@/components/common/CreateDialog';
import { supportApi, canDo } from '@/lib/api/support';
import type { SupportMe, SupportSite } from '@/lib/types/support.types';

const messageOf = (e: unknown) =>
  (e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message
  ?? (e as { message?: string })?.message ?? 'Something went wrong';

/**
 * Each site registered in @baalvion/sites appears here. A site takes customer tickets only
 * after a platform admin switches it on and (for email) sets its support address.
 */
export default function SupportSites({ me, sites }: { me: SupportMe; sites: SupportSite[] }) {
  const qc = useQueryClient();
  const edit = canDo(me, 'site.manage');
  const refresh = () => qc.invalidateQueries({ queryKey: ['support-sites'] });
  const toggle = useMutation({
    mutationFn: (v: { id: string; enabled: boolean }) => supportApi.updateSite(v.id, { enabled: v.enabled }),
    onSuccess: () => { toast.success('Saved'); void refresh(); }, onError: (e) => toast.error(messageOf(e)),
  });
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Sites</CardTitle>
        <CardDescription>Add a new website to the site registry and it appears here, switched off. See docs/support/SETUP_NEW_SITE.md.</CardDescription>
      </CardHeader>
      <CardContent>
        <table className="w-full text-xs">
          <thead><tr className="text-left text-muted-foreground"><th className="py-1">Site</th><th>Support address</th><th>First-response target</th><th>Accepting tickets</th><th /></tr></thead>
          <tbody>
            {sites.map((s) => (
              <tr key={s.id} className="border-t align-middle">
                <td className="py-1.5"><span className="font-medium">{s.name}</span><span className="block text-muted-foreground">{s.domain ?? '—'}</span></td>
                <td>{s.supportEmail ?? <Badge variant="outline" className="text-[10px]">not set</Badge>}</td>
                <td>{s.slaHours ? Object.entries(s.slaHours).map(([p, h]) => `${p} ${h}h`).join(', ') : <span className="text-muted-foreground">none set</span>}</td>
                <td><Switch checked={s.enabled} disabled={!edit || toggle.isPending} onCheckedChange={(v) => toggle.mutate({ id: s.id, enabled: v })} aria-label={`Accept tickets for ${s.name}`} /></td>
                <td className="text-right">
                  {edit && (
                    <CreateDialog
                      trigger="Configure" triggerProps={{ size: 'sm', variant: 'ghost', className: 'h-6 text-xs' }}
                      title={`Configure ${s.name}`} description="Leave a field empty to clear it. Hours are for the first reply, per priority, e.g. urgent=4 high=8."
                      submitLabel="Save" successMessage="Saved"
                      fields={[
                        { name: 'supportEmail', label: 'Support email address', placeholder: 'the address customers write to', maxLength: 254, help: 'Inbound mail to this address is routed to this site.' },
                        { name: 'sla', label: 'First-response targets (hours)', placeholder: 'urgent=4 high=8 medium=24 low=48', maxLength: 120, help: 'Optional. No target is applied unless you set one.' },
                      ]}
                      onSubmit={async (v) => {
                        const slaHours = v.sla ? Object.fromEntries(v.sla.split(/\s+/).map((kv) => kv.split('=')).map(([k, h]) => [k, Number(h)])) : null;
                        await supportApi.updateSite(s.id, { supportEmail: v.supportEmail || null, slaHours });
                        await refresh();
                      }}
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
