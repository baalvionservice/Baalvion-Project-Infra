'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { Model } from '@/lib/types';
import { cn } from '@/components/ui';
import { ModelCard, TASK_LABEL } from './model-card';

const CATS = [['all', 'All'], ['image', 'Image'], ['video', 'Video'], ['audio', 'Audio'], ['3d', '3D']] as const;

export function ModelsBrowser({ models }: { models: Model[] }) {
  const [cat, setCat] = useState<string>('all');
  const [task, setTask] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const tasks = useMemo(() => [...new Set(models.filter((m) => cat === 'all' || m.category === cat).map((m) => m.task))], [models, cat]);
  const shown = models.filter((m) => (cat === 'all' || m.category === cat) && (!task || m.task === task)
    && (!q || `${m.name} ${m.description} ${TASK_LABEL[m.task] ?? ''}`.toLowerCase().includes(q.toLowerCase())));

  return (
    <>
      <div className="sticky top-16 z-10 -mx-5 border-y border-foreground bg-ground px-5 py-3 sm:-mx-8 sm:px-8">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="flex border border-foreground" role="tablist">
            {CATS.map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={cat === id} onClick={() => { setCat(id); setTask(null); }}
                className={cn('focus-ring border-r border-foreground px-4 py-2 text-sm font-semibold last:border-r-0', cat === id ? 'bg-foreground text-ground' : 'hover:bg-surface-2')}>{label}</button>
            ))}
          </div>
          <div className="flex flex-1 flex-wrap gap-1.5">
            {tasks.map((t) => (
              <button key={t} type="button" onClick={() => setTask(task === t ? null : t)} aria-pressed={task === t}
                className={cn('tag focus-ring', task === t ? 'bg-accent text-ink' : 'bg-foreground/[0.06] hover:bg-foreground/10')}>{TASK_LABEL[t] ?? t}</button>
            ))}
          </div>
          <label className="flex h-10 items-center gap-2 border border-foreground bg-surface px-3 lg:w-72">
            <Search className="h-4 w-4 text-muted" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search models" className="h-full flex-1 bg-transparent text-sm outline-none" aria-label="Search models" />
          </label>
        </div>
      </div>
      <p className="mt-6 font-mono text-xs uppercase tracking-wider text-muted">{shown.length} {shown.length === 1 ? 'model' : 'models'}</p>
      {shown.length === 0 ? <p className="py-24 text-center text-muted">No models match that search.</p> : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{shown.map((m) => <ModelCard key={m.id} model={m} />)}</div>
      )}
    </>
  );
}
