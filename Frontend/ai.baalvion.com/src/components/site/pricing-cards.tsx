import { Check } from 'lucide-react';
import type { Plan } from '@/lib/types';
import { ButtonLink, cn } from '@/components/ui';
import { money } from '@/lib/format';

export function PricingCards({ plans, compact }: { plans: Plan[]; compact?: boolean }) {
  const list = plans.filter((p) => !compact || p.code !== 'enterprise');
  return (
    <div className={cn('grid gap-px border border-foreground bg-foreground', compact ? 'md:grid-cols-4' : 'md:grid-cols-2 xl:grid-cols-5')}>
      {list.map((p) => {
        const featured = p.code === 'pro';
        const enterprise = p.code === 'enterprise';
        return (
          <div key={p.code} className={cn('flex flex-col p-6', featured ? 'bg-foreground text-ground' : 'bg-surface')}>
            <div className="flex items-center justify-between">
              <h3 className="eyebrow !text-current">{p.name}</h3>
              {featured && <span className="bg-accent px-2 py-0.5 font-mono text-[0.65rem] font-medium uppercase tracking-wider text-ink">Recommended</span>}
            </div>
            <p className="mt-6">
              {enterprise ? <span className="font-display text-5xl font-semibold tracking-[-0.05em]">Custom</span> : (
                <><span className="font-display text-5xl font-semibold tabular-nums tracking-[-0.05em]">{money(p.priceMinor, p.currency)}</span>{p.interval === 'month' && <span className={cn('text-sm', featured ? 'text-ground/60' : 'text-muted')}> /mo</span>}</>
              )}
            </p>
            {!enterprise && <p className={cn('mt-2 font-mono text-xs uppercase tracking-wider', featured ? 'text-ground/60' : 'text-muted')}>{p.monthlyCredits.toLocaleString('en-IN')} credits / month</p>}
            <ul className="mt-6 flex-1 space-y-2.5">
              {p.features.map((f) => <li key={f} className={cn('flex gap-2 text-sm', featured ? 'text-ground/80' : 'text-muted')}><Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />{f}</li>)}
            </ul>
            <ButtonLink href={enterprise ? '/enterprise' : p.code === 'free' ? '/register' : `/dashboard/billing?plan=${p.code}`} variant={featured ? 'signal' : 'outline'} className="mt-8 w-full">
              {enterprise ? 'Talk to sales' : p.code === 'free' ? 'Start free' : `Get ${p.name}`}
            </ButtonLink>
          </div>
        );
      })}
    </div>
  );
}
