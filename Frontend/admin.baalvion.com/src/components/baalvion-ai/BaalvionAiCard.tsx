'use client';

import Link from 'next/link';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useBaalvionAiOverview } from '@/lib/queries/baalvion-ai.queries';
import { formatMinor } from '@/lib/utils/money';
import { BaalvionAiUnavailable } from './states';

/** Compact Baalvion AI summary for the console home. Links to the full section. */
export function BaalvionAiCard() {
  const { data, error, isLoading } = useBaalvionAiOverview();
  return (
    <Card>
      <CardHeader className="pb-2 pt-4 px-4">
        <CardTitle className="text-sm font-medium flex items-center justify-between">
          <span className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-orange-500" />Baalvion AI</span>
          <Link href="/baalvion-ai" className="flex items-center gap-1 text-xs font-normal text-muted-foreground hover:text-foreground">Open <ArrowUpRight className="h-3 w-3" /></Link>
        </CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-4">
        {isLoading ? <Skeleton className="h-14 w-full" /> : error ? <BaalvionAiUnavailable error={error} compact /> : data && (
          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div><p className="text-muted-foreground">Net revenue, 30 d</p><p className="mt-0.5 text-base font-semibold tabular-nums">{formatMinor({ amount: String(data.revenue.net30dMinor), currency: data.revenue.currency, exponent: 2 })}</p></div>
            <div><p className="text-muted-foreground">Active subscriptions</p><p className="mt-0.5 text-base font-semibold tabular-nums">{data.subscriptions.active.toLocaleString('en-IN')}</p></div>
            <div><p className="text-muted-foreground">Users</p><p className="mt-0.5 text-base font-semibold tabular-nums">{data.users.total.toLocaleString('en-IN')}</p></div>
            <div><p className="text-muted-foreground">Generations, 24 h</p><p className="mt-0.5 text-base font-semibold tabular-nums">{data.jobs.last24h.toLocaleString('en-IN')}{data.jobs.failed24h > 0 && <span className="ml-1 text-xs font-normal text-destructive">{data.jobs.failed24h} failed</span>}</p></div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
