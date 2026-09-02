'use client';

import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { AxiosError } from 'axios';
import { serviceClients, normalizeError } from '@/lib/api/client';
import PageHeader from '@/components/common/PageHeader';
import { useUIStore } from '@/lib/store/uiStore';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Play, Pause, Ban, ClipboardCheck, FlaskConical, AlertTriangle, ChevronDown } from 'lucide-react';

/**
 * Directory import monitoring and control.
 *
 * Built around one question an operator actually has: is this dataset safe to let into the
 * directory? So the screen leads with pre-flight and dry run — the two things that answer it
 * before millions of rows are written — and treats start/pause/resume as ordinary controls
 * rather than the main event.
 *
 * Progress numbers are read straight from the batch row. They are maintained by the worker as
 * it commits each chunk, so this page never scans import records to draw a bar.
 */

interface ImportBatch {
  id: string;
  source_provider: string | null;
  source_name: string;
  status: string;
  is_dry_run: boolean;
  total_records: number;
  processed_records: number;
  created_records: number;
  updated_records: number;
  unchanged_records: number;
  failed_records: number;
  review_records: number;
  license_rejected_records: number;
  quality_rejected_records: number;
  last_processed_offset: number;
  records_per_second: string | null;
  duration_ms: number | null;
  source_checksum: string | null;
  error_message: string | null;
  started_at: string | null;
  finished_at: string | null;
}

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-gray-100 text-gray-600',
  validating: 'bg-blue-100 text-blue-700',
  ready: 'bg-blue-100 text-blue-700',
  queued: 'bg-blue-100 text-blue-700',
  processing: 'bg-amber-100 text-amber-800',
  pausing: 'bg-amber-100 text-amber-800',
  paused: 'bg-amber-100 text-amber-800',
  completed: 'bg-emerald-100 text-emerald-700',
  completed_with_errors: 'bg-orange-100 text-orange-700',
  needs_review: 'bg-orange-100 text-orange-700',
  cancelled: 'bg-gray-100 text-gray-600',
  failed: 'bg-red-100 text-red-700',
};

// Statuses where the worker is mid-run, so the list should keep refreshing on its own.
const LIVE = new Set(['validating', 'queued', 'processing', 'pausing']);

export default function DirectoryImportsPage() {
  const { setBreadcrumbs } = useUIStore();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('all');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [panel, setPanel] = useState<{ kind: 'preflight' | 'dryrun'; data: unknown } | null>(null);

  useEffect(() => {
    setBreadcrumbs([
      { label: 'Imperialpedia', href: '/imperialpedia' },
      { label: 'Directory', href: '/imperialpedia/directory/claims' },
      { label: 'Imports' },
    ]);
  }, [setBreadcrumbs]);

  const { data, isLoading } = useQuery({
    queryKey: ['imperialpedia', 'directory', 'imports', { status }],
    queryFn: () =>
      serviceClients.imperialpedia
        .get('/admin/directory/imports', { params: { perPage: 50, ...(status !== 'all' ? { status } : {}) } })
        .then((r) => r.data?.data),
    // Only while something is actually running — an idle queue must not poll forever.
    refetchInterval: (query) => {
      const batches = (query.state.data as { batches?: ImportBatch[] } | undefined)?.batches ?? [];
      return batches.some((b) => LIVE.has(b.status)) ? 4000 : false;
    },
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['imperialpedia', 'directory', 'imports'] });

  const control = useMutation({
    mutationFn: ({ id, action }: { id: string; action: string }) =>
      serviceClients.imperialpedia.post(`/admin/directory/imports/${id}/${action}`).then((r) => r.data?.data),
    onSuccess: (result, variables) => {
      setActionError(null);
      if (variables.action === 'preflight') setPanel({ kind: 'preflight', data: result });
      else if (variables.action === 'dry-run') setPanel({ kind: 'dryrun', data: result });
      invalidate();
    },
    onError: (err) => setActionError(normalizeError(err as AxiosError).message),
  });

  const batches: ImportBatch[] = data?.batches ?? data?.imports ?? [];

  return (
    <div>
      <PageHeader
        title="Directory imports"
        description="Licensed dataset ingestion. Run pre-flight and a dry run before any large import — they cost seconds and catch the mistakes that would otherwise take millions of rows to surface."
        actions={
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              {['all', 'processing', 'paused', 'ready', 'completed', 'completed_with_errors', 'failed'].map((s) => (
                <SelectItem key={s} value={s}>{s.replace(/_/g, ' ')}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      {actionError && (
        <div className="mb-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {panel && <ResultPanel panel={panel} onClose={() => setPanel(null)} />}

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : batches.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">No imports with this status.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Source</TableHead>
                  <TableHead>Provider</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-56">Progress</TableHead>
                  <TableHead>Rate</TableHead>
                  <TableHead className="text-right">Controls</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {batches.map((batch) => {
                  const pct = batch.total_records > 0
                    ? Math.min(100, Math.round((batch.processed_records / batch.total_records) * 100))
                    : 0;
                  return (
                    <>
                      <TableRow key={batch.id}>
                        <TableCell>
                          <button
                            type="button"
                            className="flex items-center gap-1 text-left font-medium hover:underline"
                            onClick={() => setExpanded(expanded === batch.id ? null : batch.id)}
                          >
                            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded === batch.id ? '' : '-rotate-90'}`} />
                            {batch.source_name}
                          </button>
                          {batch.is_dry_run && <Badge className="ml-1 bg-blue-100 text-blue-700">dry run</Badge>}
                        </TableCell>
                        <TableCell className="font-mono text-xs">{batch.source_provider ?? '—'}</TableCell>
                        <TableCell><Badge className={STATUS_STYLES[batch.status]}>{batch.status.replace(/_/g, ' ')}</Badge></TableCell>
                        <TableCell>
                          <Progress value={pct} className="h-2" />
                          <span className="mt-1 block text-xs tabular-nums text-muted-foreground">
                            {batch.processed_records.toLocaleString()}
                            {batch.total_records > 0 ? ` / ${batch.total_records.toLocaleString()}` : ''}
                            {batch.status === 'paused' && ` · resumes at ${batch.last_processed_offset.toLocaleString()}`}
                          </span>
                        </TableCell>
                        <TableCell className="text-xs tabular-nums text-muted-foreground">
                          {batch.records_per_second ? `${Math.round(Number(batch.records_per_second))}/s` : '—'}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button size="sm" variant="ghost" title="Pre-flight (read-only)"
                              disabled={control.isPending}
                              onClick={() => control.mutate({ id: batch.id, action: 'preflight' })}>
                              <ClipboardCheck className="h-4 w-4" />
                            </Button>
                            <Button size="sm" variant="ghost" title="Dry run — writes nothing"
                              disabled={control.isPending}
                              onClick={() => control.mutate({ id: batch.id, action: 'dry-run' })}>
                              <FlaskConical className="h-4 w-4" />
                            </Button>
                            {batch.status === 'processing' && (
                              <Button size="sm" variant="ghost" title="Pause at the next chunk boundary"
                                onClick={() => control.mutate({ id: batch.id, action: 'pause' })}>
                                <Pause className="h-4 w-4" />
                              </Button>
                            )}
                            {batch.status === 'paused' && (
                              <Button size="sm" variant="ghost" title="Resume from the checkpoint"
                                onClick={() => control.mutate({ id: batch.id, action: 'resume' })}>
                                <Play className="h-4 w-4 text-emerald-600" />
                              </Button>
                            )}
                            {['processing', 'queued', 'paused', 'ready'].includes(batch.status) && (
                              <Button size="sm" variant="ghost" title="Cancel — committed work is kept"
                                onClick={() => control.mutate({ id: batch.id, action: 'cancel' })}>
                                <Ban className="h-4 w-4 text-red-600" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>

                      {expanded === batch.id && (
                        <TableRow key={`${batch.id}-detail`}>
                          <TableCell colSpan={6} className="bg-muted/40">
                            <BatchDetail batch={batch} />
                          </TableCell>
                        </TableRow>
                      )}
                    </>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * Outcome breakdown.
 *
 * `licence` and `quality` are shown as their own numbers rather than folded into failures.
 * A row that imported but cannot be published is not an error — it is a licence or a data
 * problem, and an operator who cannot tell them apart will chase the wrong one.
 */
function BatchDetail({ batch }: { batch: ImportBatch }) {
  const stats: Array<[string, number, string?]> = [
    ['Created', batch.created_records],
    ['Updated', batch.updated_records],
    ['Unchanged', batch.unchanged_records, 'Content hash matched — no work needed'],
    ['Needs review', batch.review_records, 'Geography or category could not be resolved safely'],
    ['Licence-blocked', batch.license_rejected_records, 'Imported and stored, but not publicly servable'],
    ['Below quality bar', batch.quality_rejected_records, 'Imported as drafts'],
    ['Failed', batch.failed_records],
  ];

  return (
    <div className="grid gap-6 py-4 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <h3 className="mb-2 text-sm font-semibold">Outcomes</h3>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
          {stats.map(([label, value, hint]) => (
            <div key={label} className="flex justify-between gap-2" title={hint}>
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="tabular-nums">{value.toLocaleString()}</dd>
            </div>
          ))}
        </dl>
        {batch.error_message && (
          <p className="mt-3 rounded-md border border-red-200 bg-red-50 p-2 text-xs text-red-800">{batch.error_message}</p>
        )}
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold">Run</h3>
        <dl className="space-y-1 text-sm">
          <Row label="Duration" value={batch.duration_ms ? `${(batch.duration_ms / 1000).toFixed(1)}s` : '—'} />
          <Row label="Rate" value={batch.records_per_second ? `${Math.round(Number(batch.records_per_second))}/s` : '—'} />
          <Row label="Checkpoint" value={batch.last_processed_offset.toLocaleString()} />
          {/* Identifies the exact bytes processed — a re-run on a different file is visible. */}
          <Row label="Source checksum" value={batch.source_checksum ? `${batch.source_checksum.slice(0, 12)}…` : '—'} />
        </dl>
      </div>
    </div>
  );
}

/** Pre-flight and dry-run results. The screen an operator reads before committing. */
function ResultPanel({ panel, onClose }: { panel: { kind: 'preflight' | 'dryrun'; data: unknown }; onClose: () => void }) {
  if (panel.kind === 'preflight') {
    const report = panel.data as {
      ok: boolean;
      checks: Array<{ id: string; severity: string; ok: boolean; message: string }>;
    };
    return (
      <Card className="mb-4">
        <CardContent className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">
              Pre-flight {report.ok ? '✓ passed' : '✗ blocked'}
            </h2>
            <Button size="sm" variant="ghost" onClick={onClose}>Close</Button>
          </div>
          <ul className="space-y-1 text-sm">
            {report.checks.map((c) => (
              <li key={c.id} className="flex items-start gap-2">
                <span className={c.ok ? 'text-emerald-600' : c.severity === 'blocking' ? 'text-red-600' : 'text-amber-600'}>
                  {c.ok ? '✓' : c.severity === 'blocking' ? '✗' : '!'}
                </span>
                <span className={c.ok ? 'text-muted-foreground' : ''}>{c.message}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    );
  }

  const result = panel.data as {
    sampled: number;
    samplingNote: string;
    summary: Record<string, number>;
    geographyMethods: Record<string, number>;
  };
  const s = result.summary;
  return (
    <Card className="mb-4">
      <CardContent className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Dry run — {result.sampled.toLocaleString()} records sampled</h2>
          <Button size="sm" variant="ghost" onClick={onClose}>Close</Button>
        </div>
        {/* Stated, not buried: the sample is the head of the file, so a file ordered by
            region gives a skewed geography picture. */}
        <p className="mb-3 text-xs text-muted-foreground">{result.samplingNote}</p>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
          <Row label="Valid" value={`${s.valid} (${s.validPct}%)`} />
          <Row label="Invalid" value={String(s.invalid)} />
          <Row label="Geography resolved" value={`${s.geographyResolved} (${s.geographyResolvedPct}%)`} />
          <Row label="Geography review" value={String(s.geographyReview)} />
          <Row label="Category mapped" value={`${s.categoryMapped} (${s.categoryMappedPct}%)`} />
          <Row label="Category review" value={String(s.categoryReview)} />
          <Row label="Duplicate candidates" value={String(s.duplicateCandidates)} />
          <Row label="Would link" value={String(s.wouldLink)} />
          <Row label="Licence-blocked" value={String(s.licenseBlocked)} />
          <Row label="Below quality bar" value={String(s.qualityRejected)} />
          <Row label="Publishable" value={`${s.publishable} (${s.publishablePct}%)`} />
          <Row label="Average quality" value={String(s.averageQuality)} />
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">
          Geography resolution: {Object.entries(result.geographyMethods).map(([k, v]) => `${k} ${v}`).join(' · ')}
        </p>
      </CardContent>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
