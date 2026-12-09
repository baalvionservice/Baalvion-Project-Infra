'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Download } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supportApi, canDo } from '@/lib/api/support';
import type { SupportMe, SupportSite } from '@/lib/types/support.types';

const dur = (s: number) => (!s ? '—' : s < 90 ? `${s}s` : s < 5400 ? `${Math.round(s / 60)} min` : s < 172800 ? `${(s / 3600).toFixed(1)} h` : `${(s / 86400).toFixed(1)} d`);

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <Card><CardContent className="pt-5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
    </CardContent></Card>
  );
}

function Breakdown({ title, rows }: { title: string; rows: Array<{ key: string; count: number }> }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-1.5">
        {rows.length === 0 && <p className="text-xs text-muted-foreground">No data in this period.</p>}
        {rows.map((r) => (
          <div key={r.key} className="flex items-center gap-2 text-xs">
            <span className="w-24 shrink-0 capitalize">{r.key.replace('_', ' ')}</span>
            <div className="h-2 flex-1 rounded bg-muted"><div className="h-2 rounded bg-primary" style={{ width: `${(r.count / max) * 100}%` }} /></div>
            <span className="w-8 text-right tabular-nums">{r.count}</span>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export default function SupportReports({ me, sites }: { me: SupportMe; sites: SupportSite[] }) {
  const [siteId, setSiteId] = useState('all');
  const [days, setDays] = useState('30');
  const params = { siteId: siteId === 'all' ? undefined : siteId, from: new Date(Date.now() - Number(days) * 86_400_000).toISOString() };
  const { data, isLoading } = useQuery({ queryKey: ['support-report', params], queryFn: () => supportApi.reportSummary(params).then((r) => r.data.data) });
  const showAgents = canDo(me, 'agent.read');
  const { data: agentRows } = useQuery({ queryKey: ['support-report-agents', params], enabled: showAgents, queryFn: () => supportApi.reportAgents(params).then((r) => r.data.data) });

  const download = async () => {
    try {
      const blob = (await supportApi.reportCsv(params)).data;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = 'support-tickets.csv'; a.click();
      URL.revokeObjectURL(url);
    } catch { toast.error('Could not export the report'); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {sites.length > 1 && (
          <Select value={siteId} onValueChange={setSiteId}>
            <SelectTrigger className="h-8 w-52 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All my sites</SelectItem>
              {sites.map((s) => <SelectItem key={s.id} value={s.id} className="text-xs">{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <Select value={days} onValueChange={setDays}>
          <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>{['7', '30', '90', '365'].map((d) => <SelectItem key={d} value={d} className="text-xs">Last {d} days</SelectItem>)}</SelectContent>
        </Select>
        {canDo(me, 'report.export') && (
          <Button size="sm" variant="outline" className="ml-auto h-8 gap-1.5 text-xs" onClick={download}><Download className="h-3.5 w-3.5" /> Export CSV</Button>
        )}
      </div>

      {isLoading || !data ? <Skeleton className="h-40 w-full" /> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Received" value={data.totals.created} />
            <Stat label="Resolved" value={data.totals.resolved} />
            <Stat label="Still open" value={data.totals.open} />
            <Stat label="Escalated" value={data.totals.escalated} />
            <Stat label="Avg first response" value={dur(data.totals.avgFirstResponseSeconds)} />
            <Stat label="Avg resolution" value={dur(data.totals.avgResolutionSeconds)} />
            <Stat label="SLA missed" value={data.totals.slaBreached} />
            <Stat label={`Satisfaction (${data.csat.responses} ratings)`} value={data.csat.average === null ? '—' : `${data.csat.average} / 5`} />
          </div>
          <div className="grid gap-3 lg:grid-cols-3">
            <Breakdown title="By status" rows={data.byStatus} />
            <Breakdown title="By priority" rows={data.byPriority} />
            <Breakdown title="By topic" rows={data.byCategory} />
          </div>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">By site</CardTitle><CardDescription>Only the sites you have access to.</CardDescription></CardHeader>
            <CardContent>
              <table className="w-full text-xs">
                <thead><tr className="text-left text-muted-foreground"><th className="py-1">Site</th><th>Received</th><th>Open</th><th>SLA missed</th><th>First response</th><th>Satisfaction</th></tr></thead>
                <tbody>
                  {data.bySite.map((s) => (
                    <tr key={s.siteId ?? 'legacy'} className="border-t"><td className="py-1.5 font-medium">{s.siteName}</td><td>{s.created}</td><td>{s.open}</td><td>{s.slaBreached}</td><td>{dur(s.avgFirstResponseSeconds)}</td><td>{s.csat ?? '—'}</td></tr>
                  ))}
                  {data.bySite.length === 0 && <tr><td colSpan={6} className="py-3 text-muted-foreground">No tickets in this period.</td></tr>}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}

      {showAgents && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">By agent</CardTitle></CardHeader>
          <CardContent>
            <table className="w-full text-xs">
              <thead><tr className="text-left text-muted-foreground"><th className="py-1">Agent</th><th>Assigned</th><th>Resolved</th><th>Open</th><th>SLA missed</th><th>Avg resolution</th><th>Satisfaction</th></tr></thead>
              <tbody>
                {(agentRows ?? []).map((a) => (
                  <tr key={a.agentId} className="border-t"><td className="py-1.5 font-medium">{a.name || a.agentId.slice(0, 8)}</td><td>{a.assigned}</td><td>{a.resolved}</td><td>{a.open}</td><td>{a.slaBreached}</td><td>{dur(a.avgResolutionSeconds)}</td><td>{a.csat ?? '—'}</td></tr>
                ))}
                {(agentRows ?? []).length === 0 && <tr><td colSpan={7} className="py-3 text-muted-foreground">No assigned tickets in this period.</td></tr>}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
