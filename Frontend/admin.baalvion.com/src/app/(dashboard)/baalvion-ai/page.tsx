'use client';

import { useEffect } from 'react';
import { CheckCircle2, ExternalLink, XCircle } from 'lucide-react';
import PageHeader from '@/components/common/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useUIStore } from '@/lib/store/uiStore';
import { useBaalvionAiHealth, useBaalvionAiOverview } from '@/lib/queries/baalvion-ai.queries';
import { BAALVION_AI_ADMIN_URL } from '@/lib/api/baalvion-ai';
import { formatMinor } from '@/lib/utils/money';
import { BaalvionAiUnavailable } from '@/components/baalvion-ai/states';

// Provider spend is billed in USD and revenue arrives in INR; they are shown side by side and
// never netted, because doing so would need an exchange rate this page does not have.
const usd = (micros: number) => `USD ${(micros / 1e6).toFixed(micros < 1e6 ? 4 : 2)}`;

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

function Check({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className="flex items-center gap-2 text-sm">
      {ok ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <XCircle className="h-4 w-4 text-destructive" />}
      {label}
    </li>
  );
}

export default function BaalvionAiPage() {
  const { setBreadcrumbs } = useUIStore();
  const overview = useBaalvionAiOverview();
  const health = useBaalvionAiHealth();
  useEffect(() => { setBreadcrumbs([{ label: 'Baalvion AI' }]); }, [setBreadcrumbs]);

  const o = overview.data;
  const h = health.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Baalvion AI"
        description="ai.baalvion.com: generative images, video, audio and 3D. Day-to-day operations run in Baalvion AI's own admin."
        actions={<Button asChild><a href={BAALVION_AI_ADMIN_URL} target="_blank" rel="noreferrer">Open Baalvion AI admin <ExternalLink className="ml-2 h-3.5 w-3.5" /></a></Button>}
      />

      {overview.error ? <Card><CardContent className="p-4"><BaalvionAiUnavailable error={overview.error} /></CardContent></Card> : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {overview.isLoading || !o ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24" />) : (
            <>
              <Stat label="Net revenue, 30 days" value={formatMinor({ amount: String(o.revenue.net30dMinor), currency: o.revenue.currency, exponent: 2 })} hint={`${formatMinor({ amount: String(o.revenue.netAllMinor), currency: o.revenue.currency, exponent: 2 })} all time, after refunds`} />
              <Stat label="Provider spend, 30 days" value={usd(o.providerCost.usdMicros30d)} hint="From published model prices on finished generations" />
              <Stat label="Users" value={o.users.total.toLocaleString('en-IN')} hint={`${o.users.new7d} new this week · ${o.subscriptions.active} active subscriptions`} />
              <Stat label="Generations, 24 hours" value={o.jobs.last24h.toLocaleString('en-IN')} hint={`${o.jobs.active} running · ${o.jobs.failed24h} failed`} />
            </>
          )}
        </div>
      )}

      {!health.error && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">System health</CardTitle></CardHeader>
          <CardContent>
            {health.isLoading || !h ? <Skeleton className="h-32 w-full" /> : (
              <ul className="grid gap-2 sm:grid-cols-2">
                <Check ok={h.database} label="Database reachable" />
                {h.accountBlocked && h.accountBlocked.count > 0 && <Check ok={false} label={`fal refused ${h.accountBlocked.count} generations in the last hour: top up or check the key`} />}
                {h.falBalance && (
                  <Check
                    ok={Boolean(h.falBalance.configured && !h.falBalance.error && !h.falBalance.low)}
                    label={!h.falBalance.configured ? 'fal balance unknown (billing key not set)' : h.falBalance.error ? 'Could not read the fal balance' : `fal balance ${h.falBalance.currency} ${h.falBalance.amount}${h.falBalance.low ? ' (low, top up soon)' : ''}`}
                  />
                )}
                {h.providers.map((p) => <Check key={p.name} ok={p.configured} label={`Model provider ${p.name} ${p.configured ? 'configured' : 'not configured'}`} />)}
                <Check ok={h.payments.razorpay} label={h.payments.razorpay ? 'Razorpay keys set' : 'Razorpay keys missing'} />
                <Check ok={h.payments.webhooks} label={h.payments.webhooks ? 'Razorpay webhook secret set' : 'Razorpay webhook secret missing'} />
                <Check ok={h.storage === 's3'} label={`Storage: ${h.storage}`} />
                <Check ok={h.paymentSpine.enabled && !h.paymentSpine.pending} label={!h.paymentSpine.enabled ? 'Payment reporting to this console is off' : h.paymentSpine.pending ? `${h.paymentSpine.pending} payments not yet reported here` : 'All payments reported here'} />
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      <p className="text-xs text-muted-foreground">
        Baalvion AI payments also appear in Payments → All properties as site <span className="font-mono">ai</span>. Staff access is granted in People, business &ldquo;Baalvion AI&rdquo;.
      </p>
    </div>
  );
}
