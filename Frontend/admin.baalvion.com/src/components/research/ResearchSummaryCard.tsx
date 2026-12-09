'use client';

import { ExternalLink } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { RESEARCH_REVIEW_URL } from '@/lib/api/research';
import { useResearchSummary } from '@/lib/queries/research.queries';
import { useAuthStore } from '@/lib/store/authStore';

const FIGURES = [
  ['waiting', 'Waiting for you'],
  ['approved', 'Approved'],
  ['declined', 'Declined'],
] as const;

export default function ResearchSummaryCard() {
  const isSuperAdmin = useAuthStore((s) => !!s.user?.roles?.includes('super_admin'));
  const { data, isLoading, error, refetch, isFetching } = useResearchSummary();
  if (!isSuperAdmin) return null;
  const problem = (error as { message?: string } | null)?.message;

  return (
    <Card>
      <CardHeader className="pb-2 pt-4 px-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-sm font-medium">Baalvion Research applications</CardTitle>
            <p className="text-xs text-muted-foreground mt-0.5">research.baalvion.com</p>
          </div>
          {data && (
            <Badge variant="outline" className="text-[10px]">
              {data.gate_on ? 'Waiting list on' : 'Waiting list off: anyone can use it'}
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="px-4 pb-4 space-y-3">
        {isLoading && <Skeleton className="h-16 w-full" />}
        {problem && !data && (
          <div role="alert" className="text-sm text-destructive">
            The counts could not be read: {problem}{' '}
            <Button size="sm" variant="ghost" onClick={() => refetch()} disabled={isFetching}>Try again</Button>
          </div>
        )}
        {data && (
          <dl className="grid grid-cols-3 gap-2">
            {FIGURES.map(([key, label]) => (
              <div key={key} className="rounded-md border p-3">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="text-2xl font-semibold tabular-nums">{data.counts[key]}</dd>
              </div>
            ))}
          </dl>
        )}
        <Button asChild size="sm">
          <a href={RESEARCH_REVIEW_URL} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
            Review applications
          </a>
        </Button>
        <p className="text-xs text-muted-foreground">
          Opens the media admin panel, under Research platform, Applications. You may be asked to sign in there.
        </p>
      </CardContent>
    </Card>
  );
}
