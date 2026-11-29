'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, AudioLines, Box, Clapperboard, ImageIcon } from 'lucide-react';
import { cn } from '@/components/ui';

const MODES = [
  { id: 'image', label: 'Image', icon: ImageIcon, placeholder: 'A glass greenhouse on a cliff above the Arabian Sea at golden hour, 35mm film', model: 'flux-dev' },
  { id: 'video', label: 'Video', icon: Clapperboard, placeholder: 'Slow dolly shot through a monsoon-soaked Mumbai street market at night, neon reflections', model: 'hailuo-02-t2v' },
  { id: 'audio', label: 'Voice', icon: AudioLines, placeholder: 'Welcome to the future of creative work. Everything you imagine, made real in minutes.', model: 'kokoro-en' },
  { id: '3d', label: '3D', icon: Box, placeholder: 'Start from an image of an object to get a GLB mesh', model: 'hunyuan3d-v2' },
] as const;

const IDEAS = ['Product shot of a ceramic coffee cup on travertine', 'Isometric illustration of a solar-powered village', 'Portrait of an astronaut in a marigold field, editorial lighting'];

export function PromptShowcase() {
  const router = useRouter();
  const [mode, setMode] = useState<(typeof MODES)[number]>(MODES[0]);
  const [prompt, setPrompt] = useState('');

  const go = () => {
    const p = new URLSearchParams({ model: mode.model });
    if (prompt.trim() && mode.id !== '3d') p.set('prompt', prompt.trim());
    router.push(`/create/${mode.id}?${p.toString()}`);
  };

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="rounded-[1.4rem] border border-line bg-surface/80 p-2 shadow-glow backdrop-blur">
        <div className="flex gap-1 p-1" role="tablist" aria-label="What to create">
          {MODES.map((m) => (
            <button key={m.id} type="button" role="tab" aria-selected={mode.id === m.id} onClick={() => setMode(m)}
              className={cn('focus-ring flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm transition-colors', mode.id === m.id ? 'bg-foreground text-ground' : 'text-muted hover:text-foreground')}>
              <m.icon className="h-3.5 w-3.5" aria-hidden /> {m.label}
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); go(); }} className="flex flex-col gap-2 p-2 sm:flex-row sm:items-end">
          <label htmlFor="hero-prompt" className="sr-only">Describe what you want to create</label>
          <textarea id="hero-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={2} placeholder={mode.placeholder}
            disabled={mode.id === '3d'}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); } }}
            className="focus-ring min-h-[3.5rem] flex-1 resize-none rounded-xl bg-transparent px-3 py-2 text-base placeholder:text-muted/70 disabled:opacity-60" />
          <button type="submit" className="focus-ring inline-flex h-11 items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-medium text-on-accent hover:bg-accent-strong">
            {mode.id === '3d' ? 'Open 3D studio' : 'Generate'} <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        </form>
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {IDEAS.map((idea) => (
          <button key={idea} type="button" onClick={() => { setMode(MODES[0]); setPrompt(idea); }} className="focus-ring rounded-full border border-line px-3 py-1 text-xs text-muted hover:border-line-strong hover:text-foreground">{idea}</button>
        ))}
      </div>
    </div>
  );
}
