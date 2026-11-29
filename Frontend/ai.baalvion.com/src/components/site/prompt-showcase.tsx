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
    <div className="w-full max-w-2xl border border-paper/25 bg-ink/80 backdrop-blur">
      <div className="flex border-b border-paper/15" role="tablist" aria-label="What to create">
        {MODES.map((m) => (
          <button key={m.id} type="button" role="tab" aria-selected={mode.id === m.id} onClick={() => setMode(m)}
            className={cn('focus-ring flex flex-1 items-center justify-center gap-2 border-r border-paper/15 px-3 py-3 text-sm font-medium last:border-r-0 transition-colors',
              mode.id === m.id ? 'bg-paper text-ink' : 'text-paper/70 hover:bg-paper/10 hover:text-paper')}>
            <m.icon className="h-4 w-4" aria-hidden /> {m.label}
          </button>
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); go(); }} className="flex flex-col sm:flex-row">
        <label htmlFor="hero-prompt" className="sr-only">Describe what you want to create</label>
        <textarea id="hero-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={2} placeholder={mode.placeholder} disabled={mode.id === '3d'}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); } }}
          className="focus-ring min-h-[5.5rem] flex-1 resize-none bg-transparent px-4 py-3.5 text-[0.95rem] text-paper placeholder:text-paper/40 disabled:opacity-60" />
        <button type="submit" className="focus-ring flex items-center justify-center gap-2 bg-accent px-6 py-4 text-sm font-semibold text-ink hover:bg-accent-strong sm:py-0">
          {mode.id === '3d' ? 'Open 3D' : 'Generate'} <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
      </form>
    </div>
  );
}
