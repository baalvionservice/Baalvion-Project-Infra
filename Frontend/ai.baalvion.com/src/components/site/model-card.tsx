import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { Model } from '@/lib/types';
import { unitLabel } from '@/lib/format';
import { CategoryArt } from '@/components/art/category-art';

export const TASK_LABEL: Record<string, string> = {
  text_to_image: 'Text to image', image_to_image: 'Image to image', inpaint: 'Inpaint', upscale: 'Upscale', remove_background: 'Background removal',
  text_to_video: 'Text to video', image_to_video: 'Image to video', text_to_speech: 'Text to speech', transcribe: 'Transcription', sound_effect: 'Sound effects',
  image_to_3d: 'Image to 3D', text_generation: 'Writing',
};

const TAG_TONE: Record<Model['category'], string> = {
  image: 'bg-accent-soft text-accent-strong', video: 'bg-iris/15 text-iris', audio: 'bg-ok/15 text-ok', '3d': 'bg-foreground/10 text-foreground', text: 'bg-foreground/10 text-foreground',
};

export function ModelCard({ model, size = 'md', providerLabel }: { model: Model; size?: 'md' | 'lg'; providerLabel?: string }) {
  return (
    <Link href={`/models/${model.id}`} className="focus-ring group flex flex-col border border-foreground/15 bg-surface transition-colors hover:border-foreground">
      <div className="relative overflow-hidden">
        <CategoryArt kind={model.category} seed={model.id} className={`w-full transition-transform duration-500 group-hover:scale-[1.03] ${size === 'lg' ? 'aspect-[4/3]' : 'aspect-[16/10]'}`} />
        {!model.available && (
          <span className="absolute left-3 top-3 bg-ground px-2 py-1 font-mono text-[0.65rem] uppercase tracking-wider">Not yet available</span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-xl font-semibold leading-tight tracking-[-0.04em]">{model.name}</h3>
          <span className={`tag shrink-0 ${TAG_TONE[model.category]}`}>{TASK_LABEL[model.task] ?? model.task}</span>
        </div>
        <p className="mt-1 font-mono text-[0.68rem] uppercase tracking-wider text-muted">{providerLabel ?? model.provider.name}</p>
        <p className="mt-2 line-clamp-2 flex-1 text-sm text-muted">{model.description}</p>
        <div className="mt-4 flex items-center justify-between font-mono text-[0.72rem] uppercase tracking-wider text-muted">
          <span>{model.pricing?.creditsPerUnit ? <><span className="text-foreground">{model.pricing.creditsPerUnit} cr</span> {unitLabel[model.pricing.unit]}</> : 'Price on request'}</span>
          <ArrowUpRight className="h-4 w-4 text-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </div>
      </div>
    </Link>
  );
}
