import { Check } from 'lucide-react';
import type { Plan } from '@/lib/types';
import { ButtonLink, cn } from '@/components/ui';
import { money } from '@/lib/format';

export function PricingCards({ plans, compact }: { plans: Plan[]; compact?: boolean }) {
  return (
    <div className={cn('grid gap-4', compact ? 'md:grid-cols-4' : 'md:grid-cols-2 xl:grid-cols-5')}>
      {plans.filter((p) => !compact || p.code !== 'enterprise').map((p) => {
        const featured = p.code === 'pro';
        const enterprise = p.code === 'enterprise';
        return (
          <div key={p.code} className={cn('card relative flex flex-col p-6', featured && 'border-accent/50 shadow-glow')}>
            {featured && <span className="absolute -top-3 left-6 rounded-full bg-accent px-3 py-0.5 text-xs font-medium text-on-accent">Recommended</span>}
            <h3 className="heading text-lg">{p.name}</h3>
            <p className="mt-3">
              {enterprise ? <span className="heading text-3xl">Custom</span> : (
                <><span className="heading text-3xl tabular-nums">{money(p.priceMinor, p.currency)}</span>{p.interval === 'month' && <span className="text-sm text-muted"> /month</span>}</>
              )}
            </p>
            {!enterprise && <p className="mt-1 text-sm text-muted tabular-nums">{p.monthlyCredits.toLocaleString('en-IN')} credits a month</p>}
            <ul className="mt-5 flex-1 space-y-2.5">
              {p.features.map((f) => <li key={f} className="flex gap-2 text-sm text-muted"><Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />{f}</li>)}
            </ul>
            <ButtonLink href={enterprise ? '/enterprise' : p.code === 'free' ? '/register' : `/dashboard/billing?plan=${p.code}`} variant={featured ? 'primary' : 'secondary'} className="mt-6 w-full">
              {enterprise ? 'Talk to us' : p.code === 'free' ? 'Start free' : `Choose ${p.name}`}
            </ButtonLink>
          </div>
        );
      })}
    </div>
  );
}
