import Link from 'next/link';
import { AudioLines, Box, Clapperboard, ImageIcon } from 'lucide-react';
import type { Model } from '@/lib/types';
import { Badge } from '@/components/ui';
import { unitLabel } from '@/lib/format';

const ICON = { image: ImageIcon, video: Clapperboard, audio: AudioLines, '3d': Box };
const TIER: Record<Model['tier'], { label: string; tone: 'accent' | 'iris' | 'neutral' | 'ok' }> = {
  fast: { label: 'Fast', tone: 'ok' }, quality: { label: 'Quality', tone: 'accent' }, premium: { label: 'Premium', tone: 'iris' }, tool: { label: 'Tool', tone: 'neutral' },
};

export function ModelCard({ model }: { model: Model }) {
  const Icon = ICON[model.category];
  const tier = TIER[model.tier];
  return (
    <Link href={`/create/${model.category}?model=${model.id}`} className="card group flex flex-col p-5 transition-colors hover:border-line-strong">
      <div className="flex items-start justify-between gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-surface-2 text-accent"><Icon className="h-5 w-5" aria-hidden /></div>
        <Badge tone={tier.tone}>{tier.label}</Badge>
      </div>
      <h3 className="heading mt-4 text-base">{model.name}</h3>
      <p className="mt-1.5 flex-1 text-sm text-muted">{model.description}</p>
      <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs">
        <span className="text-muted">
          {model.pricing?.creditsPerUnit ? <><span className="font-medium text-foreground tabular-nums">{model.pricing.creditsPerUnit}</span> {model.pricing.creditsPerUnit === 1 ? 'credit' : 'credits'} {unitLabel[model.pricing.unit]}</> : 'Price on request'}
        </span>
        {!model.available && <span className="text-warn">{model.unavailableReason === 'provider_not_configured' ? 'Connecting soon' : 'Unavailable'}</span>}
      </div>
    </Link>
  );
}
