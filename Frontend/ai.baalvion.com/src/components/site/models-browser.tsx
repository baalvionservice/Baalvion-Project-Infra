'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { Model } from '@/lib/types';
import { Button, Dialog, cn } from '@/components/ui';
import { PRICE_BASIS } from '@/lib/models';
import { unitLabel } from '@/lib/format';
import { ModelCard, TASK_LABEL } from './model-card';

const CATS = [['all', 'All'], ['image', 'Image'], ['video', 'Video'], ['audio', 'Audio'], ['3d', '3D']] as const;
const MAX_COMPARE = 3;

const allowed = (m: Model) => m.params.filter((p) => !p.advanced && p.type !== 'media').map((p) => p.label).join(', ') || '—';

function Compare({ models, onClose }: { models: Model[]; onClose: () => void }) {
  const rows: [string, (m: Model) => React.ReactNode][] = [
    ['Provider', (m) => m.provider.name],
    ['Task', (m) => TASK_LABEL[m.task] ?? m.task],
    ['Estimated cost', (m) => (m.pricing?.creditsPerUnit ? `${m.pricing.creditsPerUnit} cr ${unitLabel[m.pricing.unit]}` : 'Not priced')],
    ['Price source', (m) => PRICE_BASIS[m.priceBasis]],
    ['Takes', (m) => (m.params.some((p) => p.type === 'media') ? m.params.filter((p) => p.type === 'media').map((p) => p.label).join(', ') : 'Text only')],
    ['Settings', allowed],
    ['Commercial use', (m) => ({ permitted: 'Listed by provider', restricted: 'Restricted', unverified: 'Not yet confirmed' })[m.commercialUse]],
    ['Status', (m) => (m.available ? 'Available' : 'Not yet available')],
  ];
  return (
    <Dialog open onClose={onClose} title="Compare models" wide>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr><th className="py-2 pr-3" />{models.map((m) => <th key={m.id} className="px-3 py-2 font-display text-base">{m.name}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map(([label, value]) => (
              <tr key={label}><th className="whitespace-nowrap py-2 pr-3 align-top font-mono text-[0.7rem] uppercase tracking-wider text-muted">{label}</th>{models.map((m) => <td key={m.id} className="px-3 py-2 align-top">{value(m)}</td>)}</tr>
            ))}
            <tr><td />{models.map((m) => <td key={m.id} className="px-3 pt-3"><Link href={`/create/${m.category}?model=${m.id}`} className="text-sm font-semibold underline underline-offset-4">Open in studio</Link></td>)}</tr>
          </tbody>
        </table>
      </div>
    </Dialog>
  );
}

export function ModelsBrowser({ models }: { models: Model[] }) {
  const [cat, setCat] = useState<string>('all');
  const [task, setTask] = useState<string | null>(null);
  const [provider, setProvider] = useState('');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const providers = useMemo(() => [...new Map(models.map((m) => [m.provider.id, m.provider.name])).entries()], [models]);
  const tasks = useMemo(() => [...new Set(models.filter((m) => cat === 'all' || m.category === cat).map((m) => m.task))], [models, cat]);
  const shown = models.filter((m) => (cat === 'all' || m.category === cat) && (!task || m.task === task) && (!provider || m.provider.id === provider)
    && (!q || `${m.name} ${m.provider.name} ${m.description} ${TASK_LABEL[m.task] ?? ''}`.toLowerCase().includes(q.toLowerCase())));
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < MAX_COMPARE ? [...s, id] : s));
  const chosen = selected.map((id) => models.find((m) => m.id === id)!).filter(Boolean);

  return (
    <>
      <div className="sticky top-16 z-10 -mx-5 border-y border-foreground bg-ground px-5 py-3 sm:-mx-8 sm:px-8">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <div className="flex shrink-0 overflow-x-auto border border-foreground" role="tablist">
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
          <select value={provider} onChange={(e) => setProvider(e.target.value)} aria-label="Filter by provider" className="focus-ring h-10 border border-foreground bg-surface px-3 text-sm">
            <option value="">All providers</option>
            {providers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          <label className="flex h-10 items-center gap-2 border border-foreground bg-surface px-3 xl:w-64">
            <Search className="h-4 w-4 text-muted" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search models" className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none" aria-label="Search models" />
          </label>
        </div>
      </div>
      <p className="mt-6 font-mono text-xs uppercase tracking-wider text-muted">{shown.length} {shown.length === 1 ? 'listing' : 'listings'} · prices are estimates unless marked verified</p>
      {shown.length === 0 ? <p className="py-24 text-center text-muted">No models match.</p> : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((m) => (
            <div key={m.id} className="flex flex-col">
              <ModelCard model={m} />
              <label className="flex cursor-pointer items-center gap-2 border border-t-0 border-foreground/15 px-4 py-2 font-mono text-[0.68rem] uppercase tracking-wider text-muted">
                <input type="checkbox" checked={selected.includes(m.id)} disabled={!selected.includes(m.id) && selected.length >= MAX_COMPARE} onChange={() => toggle(m.id)} className="accent-[hsl(var(--accent))]" /> Compare
              </label>
            </div>
          ))}
        </div>
      )}
      {chosen.length > 0 && (
        <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4">
          <div className="flex flex-wrap items-center gap-3 border border-foreground bg-surface px-4 py-3 shadow-pop">
            <span className="text-sm">{chosen.length} selected</span>
            <Button size="sm" disabled={chosen.length < 2} onClick={() => setComparing(true)}>Compare</Button>
            <button type="button" onClick={() => setSelected([])} className="focus-ring p-1 text-muted hover:text-foreground" aria-label="Clear selection"><X className="h-4 w-4" /></button>
          </div>
        </div>
      )}
      {comparing && <Compare models={chosen} onClose={() => setComparing(false)} />}
    </>
  );
}
