'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, CheckCircle2, Clock, KeyRound, ShieldAlert, ShieldCheck, ExternalLink } from 'lucide-react';
import PageHeader from '@/components/common/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { integrationsApi, type KeyHistoryEvent, type KeyInventoryItem } from '@/lib/api/cms-integrations';
import { useUIStore } from '@/lib/store/uiStore';

const FLAG_LABEL: Record<KeyInventoryItem['flags'][number], string> = {
  disabled: 'Switched off',
  incomplete: 'Missing a field',
  never_tested: 'Never tested',
  last_test_failed: 'Last test failed',
  old: 'Not changed in 6 months',
};
const FLAG_STYLE: Record<KeyInventoryItem['flags'][number], string> = {
  disabled: 'bg-muted text-muted-foreground',
  incomplete: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
  never_tested: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
  last_test_failed: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
  old: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
};
const CATEGORY_LABEL: Record<string, string> = { payment: 'Payments', ai: 'AI', analytics: 'Analytics', api: 'APIs', auth: 'Sign-in', other: 'Other' };

const ACTION_LABEL: Record<KeyHistoryEvent['action'], string> = { created: 'Added', rotated: 'Key replaced', updated: 'Settings changed', enabled: 'Switched on', disabled: 'Switched off', tested: 'Tested', removed: 'Removed' };
const whenTime = (iso: string) => new Date(iso).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : 'Never');

function Stat({ icon: Icon, label, value, tone }: { icon: typeof KeyRound; label: string; value: number; tone?: 'warn' | 'bad' }) {
  const color = tone === 'bad' ? 'text-red-600' : tone === 'warn' ? 'text-amber-600' : 'text-muted-foreground';
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <Icon className={`h-5 w-5 shrink-0 ${color}`} aria-hidden />
        <div>
          <div className="text-2xl font-semibold leading-none tabular-nums">{value}</div>
          <div className="mt-1 text-xs text-muted-foreground">{label}</div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function KeyInventoryPage() {
  const { setBreadcrumbs } = useUIStore();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('all');
  const [view, setView] = useState<'all' | 'attention'>('all');

  useEffect(() => {
    setBreadcrumbs([{ label: 'CMS', href: '/cms' }, { label: 'Keys & APIs' }]);
  }, [setBreadcrumbs]);

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['cms', 'integrations', 'inventory'],
    queryFn: () => integrationsApi.inventory().then((r) => r.data.data),
    retry: false,
  });

  const history = useQuery({
    queryKey: ['cms', 'integrations', 'history'],
    queryFn: () => integrationsApi.history(50).then((r) => r.data.data ?? []),
    retry: false,
  });

  const testAll = useMutation({
    mutationFn: () => integrationsApi.testAll().then((r) => r.data.data),
    onSuccess: (r) => {
      if (r) toast[r.failed ? 'warning' : 'success'](`${r.tested} keys checked: ${r.passed} passed${r.failed ? `, ${r.failed} failed` : ''}.`);
      qc.invalidateQueries({ queryKey: ['cms', 'integrations'] });
    },
    onError: () => toast.error('The check could not run. Try again in a moment.'),
  });

  const items = data?.items ?? [];
  const categories = useMemo(() => Array.from(new Set(items.map((i) => i.category))).sort(), [items]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items.filter((i) =>
      (category === 'all' || i.category === category)
      && (view === 'all' || i.flags.some((f) => f !== 'disabled'))
      && (!needle || [i.website, i.slug, i.domain ?? '', i.provider, i.label].some((s) => s.toLowerCase().includes(needle))));
  }, [items, q, category, view]);

  const status = (error as { response?: { status?: number } } | null)?.response?.status;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Keys & APIs"
        description="Every API key and payment key across all websites, in one place. This page never shows a key itself. Open a website to add, rotate or test one."
        actions={(
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => testAll.mutate()} disabled={testAll.isPending || !data}>{testAll.isPending ? 'Checking every key…' : 'Test all keys'}</Button>
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>{isFetching ? 'Refreshing…' : 'Refresh'}</Button>
          </div>
        )}
      />

      {status === 403 && (
        <Card>
          <CardContent className="flex items-start gap-3 p-4 text-sm">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden />
            <p>This overview covers every website, so it is limited to platform staff. You can still manage keys for the websites you were given from each website&apos;s own page.</p>
          </CardContent>
        </Card>
      )}
      {error && status !== 403 && (
        <Card>
          <CardContent className="flex items-start gap-3 p-4 text-sm">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden />
            <p>The key list could not be loaded. Try again in a moment.</p>
          </CardContent>
        </Card>
      )}

      {isLoading && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[0, 1, 2, 3].map((n) => <Skeleton key={n} className="h-20" />)}</div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat icon={KeyRound} label={`Keys across ${data.totals.websites} websites`} value={data.totals.keys} />
            <Stat icon={data.totals.needAttention ? AlertTriangle : CheckCircle2} label="Need attention" value={data.totals.needAttention} tone={data.totals.needAttention ? 'warn' : undefined} />
            <Stat icon={Clock} label="Never tested" value={data.totals.neverTested} tone={data.totals.neverTested ? 'warn' : undefined} />
            <Stat icon={ShieldAlert} label="Last test failed" value={data.totals.failedTest} tone={data.totals.failedTest ? 'bad' : undefined} />
          </div>

          <Card>
            <CardHeader className="gap-3">
              <div>
                <CardTitle className="text-sm">All keys</CardTitle>
                <CardDescription className="text-xs">Updated {new Date(data.generatedAt).toLocaleString()}. Keys are stored encrypted and are only read by the services that need them.</CardDescription>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search website, provider or label" aria-label="Search keys" className="sm:max-w-xs" />
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger className="sm:w-44" aria-label="Category"><SelectValue placeholder="Category" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All categories</SelectItem>
                    {categories.map((c) => <SelectItem key={c} value={c}>{CATEGORY_LABEL[c] ?? c}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={view} onValueChange={(v) => setView(v as 'all' | 'attention')}>
                  <SelectTrigger className="sm:w-44" aria-label="Show"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Show everything</SelectItem>
                    <SelectItem value="attention">Only needing attention</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              {shown.length === 0 ? (
                <p className="p-6 text-sm text-muted-foreground">{items.length === 0 ? 'No keys have been added to any website yet.' : 'Nothing matches those filters.'}</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Website</TableHead>
                      <TableHead>Key</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Last tested</TableHead>
                      <TableHead>Changed</TableHead>
                      <TableHead className="text-right"><span className="sr-only">Open</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shown.map((i) => (
                      <TableRow key={i.id}>
                        <TableCell>
                          <div className="font-medium">{i.website}</div>
                          <div className="text-xs text-muted-foreground">{i.domain ?? i.slug}</div>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">{i.label}</div>
                          <div className="text-xs text-muted-foreground">{i.provider} · {i.fieldsSet} field{i.fieldsSet === 1 ? '' : 's'} set{i.fieldsMissing.length ? `, missing ${i.fieldsMissing.join(', ')}` : ''}</div>
                        </TableCell>
                        <TableCell>{CATEGORY_LABEL[i.category] ?? i.category}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {i.flags.length === 0
                              ? <Badge variant="outline" className="gap-1 text-green-700 dark:text-green-400"><ShieldCheck className="h-3 w-3" aria-hidden />Healthy</Badge>
                              : i.flags.map((f) => <span key={f} className={`rounded-full px-2 py-0.5 text-xs font-medium ${FLAG_STYLE[f]}`}>{FLAG_LABEL[f]}</span>)}
                          </div>
                          {i.lastTestOk === false && i.lastTestMessage && <div className="mt-1 max-w-xs text-xs text-muted-foreground">{i.lastTestMessage}</div>}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm">{when(i.lastTestedAt)}<span className="block text-xs text-muted-foreground">{i.lastTestedAt ? (i.liveChecked ? 'checked with the provider' : 'presence check only') : ''}</span></TableCell>
                        <TableCell className="whitespace-nowrap text-sm">{when(i.updatedAt)}{i.ageDays != null && i.ageDays > 0 ? <span className="block text-xs text-muted-foreground">{i.ageDays} days ago</span> : null}</TableCell>
                        <TableCell className="text-right">
                          <Button asChild variant="ghost" size="sm">
                            <Link href={`/cms/websites/${i.slug}/integrations`} aria-label={`Open keys for ${i.website}`}>Manage <ExternalLink className="ml-1 h-3 w-3" aria-hidden /></Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Recent changes</CardTitle>
              <CardDescription className="text-xs">Who added, replaced, switched or removed a key. Only names are recorded, never the key.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {history.isLoading ? (
                <div className="space-y-2 p-4"><Skeleton className="h-5" /><Skeleton className="h-5" /></div>
              ) : (history.data ?? []).length === 0 ? (
                <p className="p-6 text-sm text-muted-foreground">No changes recorded yet. New changes appear here from now on.</p>
              ) : (
                <ul className="divide-y">
                  {(history.data ?? []).map((e) => (
                    <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm">
                      <span>
                        <span className="font-medium">{ACTION_LABEL[e.action] ?? e.action}</span>{' '}
                        {e.provider} <span className="text-muted-foreground">on {e.websiteSlug}</span>
                        {e.fields.length > 0 && <span className="block text-xs text-muted-foreground">{e.fields.join(', ')}</span>}
                        {e.detail && <span className="block text-xs text-muted-foreground">{e.detail}</span>}
                      </span>
                      <span className="whitespace-nowrap text-xs text-muted-foreground">{e.actorId != null ? `user ${e.actorId} · ` : 'system · '}{whenTime(e.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
