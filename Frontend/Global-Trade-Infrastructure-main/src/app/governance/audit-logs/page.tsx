'use client';

/** The audit trail trade-service writes: who did what, to which record, and when. */
import { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { toList } from '@/lib/api-list';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface AuditRow {
  id: string;
  action: string;
  actorId?: string;
  resourceType?: string;
  resourceId?: string;
  createdAt?: string;
}

export default function AuditLogPage() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const res = await apiClient.get<AuditRow[]>('/audit', { limit: 100 });
    setError(res.success ? '' : res.error?.message || 'The audit trail could not be loaded.');
    setRows(res.success ? toList<AuditRow>(res) : []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const term = search.trim().toLowerCase();
  const shown = rows.filter((r) =>
    [r.action, r.actorId, r.resourceType, r.resourceId].some((v) => String(v ?? '').toLowerCase().includes(term)),
  );

  return (
    <main className="w-full space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Audit trail</h1>
          <p className="text-sm text-muted-foreground">The latest 100 recorded actions.</p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw aria-hidden className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>
      <Input aria-label="Search the audit trail" placeholder="Search by action, person or record" value={search} onChange={(e) => setSearch(e.target.value)} />
      <Card>
        <CardContent className="overflow-x-auto p-0">
          {loading ? (
            <div className="flex justify-center p-10"><Loader2 aria-label="Loading" className="animate-spin text-primary" /></div>
          ) : error ? (
            <p role="alert" className="p-6 text-sm text-destructive">{error}</p>
          ) : shown.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">{rows.length === 0 ? 'Nothing has been recorded yet.' : 'Nothing matches that search.'}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Person</TableHead>
                  <TableHead>Record</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap">{r.createdAt ? new Date(r.createdAt).toLocaleString() : ''}</TableCell>
                    <TableCell>{r.action}</TableCell>
                    <TableCell className="font-mono text-xs">{r.actorId || 'System'}</TableCell>
                    <TableCell className="font-mono text-xs">{[r.resourceType, r.resourceId].filter(Boolean).join(' / ')}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
