/**
 * @file peek.tsx
 * @description Product-preview primitives (window frame, row, badge). Kept free of
 * 'use client' so server pages can pass Lucide icons into them directly.
 */
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Mac-style window chrome used to frame every department peek. */
export function BrowserFrame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-[28px] border border-white/10 bg-slate-900/60 shadow-3xl backdrop-blur-xl overflow-hidden">
      <div className="flex items-center justify-between px-6 py-4 border-b border-white/5 bg-white/5">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-red-500/50" />
          <span className="h-3 w-3 rounded-full bg-yellow-500/50" />
          <span className="h-3 w-3 rounded-full bg-green-500/50" />
        </div>
        <span className="text-[9px] font-black uppercase tracking-[0.3em] text-slate-500">{label}</span>
      </div>
      <div className="p-6 space-y-4">{children}</div>
    </div>
  );
}

/** Small labelled row used inside peeks. */
export function PeekRow({ icon: Icon, label, value, valueClass }: { icon?: LucideIcon; label: string; value: string; valueClass?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-slate-950 border border-white/5">
      <div className="flex items-center gap-3 min-w-0">
        {Icon && <Icon className="h-4 w-4 text-slate-500 shrink-0" />}
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 truncate">{label}</span>
      </div>
      <span className={cn('text-sm font-black tabular-nums text-white shrink-0', valueClass)}>{value}</span>
    </div>
  );
}

/** Status pill used inside peeks. */
export function PeekBadge({ children, tone = 'emerald' }: { children: ReactNode; tone?: 'emerald' | 'amber' | 'sky' | 'slate' }) {
  const tones: Record<string, string> = {
    emerald: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    amber: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    sky: 'bg-sky-500/10 text-sky-400 border-sky-500/20',
    slate: 'bg-white/5 text-slate-400 border-white/10',
  };
  return (
    <span className={cn('inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[9px] font-black uppercase tracking-widest', tones[tone])}>
      {children}
    </span>
  );
}
