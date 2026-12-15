'use client';

/** The disputes the signed-in account may see: its own company's, or all of them for platform staff. */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { disputeService } from '@/services/dispute-service';
import { DisputeCase } from '@/types/institutional';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export default function DisputesPage() {
  const [disputes, setDisputes] = useState<DisputeCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    disputeService.getDisputes().then(setDisputes).finally(() => setLoading(false));
  }, []);

  const term = search.trim().toLowerCase();
  const shown = disputes.filter((d) =>
    [d.title, d.id, d.tradeId, d.status].some((v) => String(v ?? '').toLowerCase().includes(term)),
  );

  return (
    <main className="w-full space-y-4 p-4 md:p-6">
      <h1 className="text-2xl font-bold">Disputes</h1>
      <Input aria-label="Search disputes" placeholder="Search by description, order or status" value={search} onChange={(e) => setSearch(e.target.value)} />
      <Card>
        <CardContent className="overflow-x-auto p-0">
          {loading ? (
            <div className="flex justify-center p-10"><Loader2 aria-label="Loading" className="animate-spin text-primary" /></div>
          ) : shown.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">{disputes.length === 0 ? 'There are no disputes.' : 'Nothing matches that search.'}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Dispute</TableHead>
                  <TableHead>Order</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Opened</TableHead>
                  <TableHead className="text-right">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="max-w-md truncate">{d.title}</TableCell>
                    <TableCell className="font-mono text-xs">{d.tradeId || 'Not linked'}</TableCell>
                    <TableCell><Badge variant="outline">{d.status}</Badge></TableCell>
                    <TableCell className="whitespace-nowrap">{new Date(d.createdAt as string).toLocaleDateString()}</TableCell>
                    <TableCell className="text-right">
                      <Button asChild size="sm" variant="outline"><Link href={`/governance/disputes/${d.id}`}>Open</Link></Button>
                    </TableCell>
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
