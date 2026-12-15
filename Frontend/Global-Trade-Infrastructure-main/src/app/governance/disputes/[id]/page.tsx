'use client';

/**
 * One dispute: what it is about, who is on each side, the evidence both have filed and the outcome.
 * Everything shown comes from the dispute record.
 */
import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ChevronLeft, Loader2 } from 'lucide-react';
import { disputeService } from '@/services/dispute-service';
import { DisputeCase } from '@/types/institutional';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';

const when = (value?: string) => (value ? new Date(value).toLocaleString() : '');

export default function DisputeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const [dispute, setDispute] = useState<DisputeCase | null>(null);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState('');
  const [resolution, setResolution] = useState('');
  const [busy, setBusy] = useState<'evidence' | 'resolve' | null>(null);

  const load = useCallback(async () => {
    try {
      setDispute(await disputeService.getDisputeById(id));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (kind: 'evidence' | 'resolve', action: () => Promise<unknown>, done: string) => {
    setBusy(kind);
    try {
      await action();
      toast({ title: done });
      await load();
      return true;
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'That did not work',
        description: error instanceof Error ? error.message : 'Please try again.',
      });
      return false;
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 aria-label="Loading" className="animate-spin text-primary" />
      </div>
    );
  }

  if (!dispute) {
    return <div className="p-8 text-center text-muted-foreground">This dispute was not found.</div>;
  }

  const closed = ['RESOLVED', 'CLOSED'].includes(String(dispute.status));
  const evidence: any[] = dispute.evidence || [];

  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 p-4 md:p-6">
      <Button variant="ghost" size="sm" className="-ml-3" onClick={() => router.push('/governance/disputes')}>
        <ChevronLeft aria-hidden className="mr-1 h-4 w-4" /> All disputes
      </Button>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold capitalize">{dispute.disputeType} dispute</h1>
          <Badge variant="outline">{dispute.status}</Badge>
        </div>
        <p className="text-muted-foreground">{dispute.reason || 'No description was given.'}</p>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Raised by</dt><dd className="font-mono">{dispute.initiatorId || 'Not recorded'}</dd></div>
          <div><dt className="text-muted-foreground">Against</dt><dd className="font-mono">{dispute.respondentId || 'Not recorded'}</dd></div>
          <div><dt className="text-muted-foreground">Order</dt><dd className="font-mono">{dispute.tradeId || 'Not linked'}</dd></div>
          <div><dt className="text-muted-foreground">Opened</dt><dd>{when(dispute.createdAt as string)}</dd></div>
        </dl>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Evidence ({evidence.length})</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {evidence.length === 0 && <p className="text-sm text-muted-foreground">Nothing has been filed yet.</p>}
          <ul className="space-y-3">
            {evidence.map((item, index) => (
              <li key={index} className="rounded-lg border p-3 text-sm">
                <p>{item.note || item.title || item.description || 'Filed without a description'}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {item.submitted_by_org || 'Unknown company'} {when(item.submitted_at)}
                </p>
              </li>
            ))}
          </ul>
          {!closed && (
            <form
              className="space-y-2 border-t pt-4"
              onSubmit={async (event) => {
                event.preventDefault();
                const ok = await run('evidence', () => disputeService.addEvidence(dispute.id, note.trim()), 'Evidence filed');
                if (ok) setNote('');
              }}
            >
              <Label htmlFor="evidence-note">Add a statement</Label>
              <Textarea id="evidence-note" value={note} onChange={(e) => setNote(e.target.value)} />
              <Button type="submit" disabled={!note.trim() || busy !== null}>
                {busy === 'evidence' ? 'Filing…' : 'File statement'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Outcome</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {closed ? (
            <p className="text-sm">{dispute.resolution || 'Closed without a written outcome.'}</p>
          ) : (
            <form
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                void run('resolve', () => disputeService.resolveCase(dispute.id, resolution.trim()), 'Dispute resolved');
              }}
            >
              <Label htmlFor="resolution">Decision</Label>
              <Textarea id="resolution" value={resolution} onChange={(e) => setResolution(e.target.value)} />
              <Button type="submit" disabled={!resolution.trim() || busy !== null}>
                {busy === 'resolve' ? 'Saving…' : 'Resolve dispute'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
