'use client';

import { SaveToLibrary } from './save-to-library';
import { ModelViewer } from './model-viewer';
import { ReportButton } from './report-button';
import { useState } from 'react';
import { Box, Download, FolderPlus, Heart, Loader2, RotateCcw, Trash2, Wand2, XCircle } from 'lucide-react';
import type { Job, Output } from '@/lib/types';
import { ACTIVE_STATUSES } from '@/lib/types';
import { api } from '@/lib/api/client';
import { credits, relativeTime } from '@/lib/format';
import { Badge, useToast, cn } from '@/components/ui';

const STATUS: Record<Job['status'], { label: string; tone: 'neutral' | 'accent' | 'ok' | 'danger' | 'warn' }> = {
  queued: { label: 'Queued', tone: 'neutral' }, submitted: { label: 'Waiting for the model', tone: 'neutral' }, running: { label: 'Generating', tone: 'accent' },
  succeeded: { label: 'Done', tone: 'ok' }, failed: { label: 'Failed, refunded', tone: 'danger' }, canceled: { label: 'Cancelled, refunded', tone: 'warn' },
};

function Elapsed({ job }: { job: Job }) {
  const secs = Math.max(0, Math.round((Date.now() - new Date(job.createdAt).getTime()) / 1000));
  const typical = job.typicalSeconds;
  return <span className="tabular-nums">{secs < 60 ? `${secs}s` : `${Math.floor(secs / 60)}m ${secs % 60}s`}{typical ? ` · usually ~${Math.round(typical / 60)} min` : ''}</span>;
}

function Preview({ o, aspect }: { o: Output; aspect?: string }) {
  if (o.kind === 'image' && o.url) return <img src={o.url} alt="" width={o.width ?? undefined} height={o.height ?? undefined} loading="lazy" className="h-full w-full object-cover" />;
  if (o.kind === 'video' && o.url) return <video src={o.url} controls playsInline preload="metadata" className="h-full w-full bg-black object-contain" />;
  if (o.kind === 'audio' && o.url) return <div className="flex h-full items-center p-4"><audio src={o.url} controls preload="metadata" className="w-full" /></div>;
  if (o.kind === 'model3d' && o.url) return <ModelViewer src={o.url} />;
  if (o.kind === 'model3d') return <div className="grid h-full place-items-center gap-2 text-sm text-muted"><Box className="h-10 w-10 text-accent" /><span>GLB mesh ready to download</span></div>;
  if (o.kind === 'text') return <div className="h-full overflow-y-auto whitespace-pre-wrap p-4 text-sm leading-relaxed">{o.text}</div>;
  return <div className={cn('grid h-full place-items-center text-sm text-muted', aspect)}>No preview</div>;
}

export function JobCard({ job, favorites, onFavorite, onProject, onReuse, onRegenerate, onDeleted, onCancel }: {
  job: Job;
  favorites: Set<string>;
  onFavorite: (id: string, on: boolean) => void;
  onProject: (outputId: string) => void;
  onReuse?: (o: Output) => void;
  onRegenerate: (job: Job) => void;
  onDeleted: (outputId: string) => void;
  onCancel: (job: Job) => void;
}) {
  const toast = useToast();
  const [deleting, setDeleting] = useState<string | null>(null);
  const s = STATUS[job.status];
  const active = ACTIVE_STATUSES.includes(job.status);
  const prompt = typeof job.params.prompt === 'string' ? job.params.prompt : null;

  async function del(o: Output) {
    if (!confirm('Delete this result? It will be removed from your history.')) return;
    setDeleting(o.id);
    const r = await api.delete(`/outputs/${o.id}`);
    setDeleting(null);
    if (!r.ok) return toast('error', r.error.message);
    onDeleted(o.id);
  }

  return (
    <article className="card overflow-hidden">
      <header className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3 text-xs">
        <Badge tone={s.tone}>{active && <Loader2 className="h-3 w-3 animate-spin" />}{s.label}</Badge>
        <span className="font-medium text-foreground">{job.model.name}</span>
        <span className="text-muted">{job.provider.name}</span>
        <span className="text-muted">· {relativeTime(job.createdAt)}</span>
        <span className="ml-auto text-muted tabular-nums">{job.chargedCredits !== null ? credits(job.chargedCredits) : `${credits(job.estimatedCredits)} reserved`}</span>
      </header>
      {prompt && <p className="line-clamp-2 px-4 pt-3 text-sm text-muted">{prompt}</p>}

      {active && (
        <div className="p-4">
          <div className="skeleton grid aspect-video place-items-center rounded-[3px]">
            <div className="text-center text-xs text-muted"><p>{s.label}…</p><p className="mt-1"><Elapsed job={job} /></p></div>
          </div>
          {job.status !== 'running' && <button type="button" onClick={() => onCancel(job)} className="focus-ring mt-2 text-xs text-muted underline-offset-4 hover:text-foreground hover:underline">Cancel and refund</button>}
        </div>
      )}

      {job.status === 'failed' && (
        <div className="m-4 flex gap-2 rounded-[3px] border border-danger/30 bg-danger/10 p-3 text-sm">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden />
          <p><span className="text-foreground">{job.error?.message ?? 'The generation failed.'}</span> <span className="text-muted">Your {credits(job.estimatedCredits)} were returned.</span></p>
        </div>
      )}

      {job.outputs.length > 0 && (
        <div className={cn('grid gap-2 p-4', job.outputs.length > 1 && 'sm:grid-cols-2')}>
          {job.outputs.map((o) => {
            const fav = favorites.has(o.id);
            const tall = o.kind === 'image' || o.kind === 'video' || o.kind === 'model3d';
            return (
              <div key={o.id} className="group relative overflow-hidden rounded-[3px] border border-line bg-surface-2">
                <div className={cn(tall ? 'aspect-square sm:aspect-[4/3]' : o.kind === 'text' ? 'max-h-72 min-h-32' : 'h-28')}>
                  <Preview o={o} />
                </div>
                <div className="flex items-center gap-0.5 border-t border-line bg-surface px-1.5 py-1">
                  {o.downloadUrl && <a href={o.downloadUrl} className="focus-ring rounded-md p-2 text-muted hover:bg-surface-2 hover:text-foreground" aria-label="Download" title="Download"><Download className="h-4 w-4" /></a>}
                  {o.kind === 'text' && <button type="button" onClick={() => { void navigator.clipboard.writeText(o.text ?? ''); toast('ok', 'Copied'); }} className="focus-ring rounded-md px-2 py-1.5 text-xs text-muted hover:bg-surface-2 hover:text-foreground">Copy</button>}
                  <button type="button" onClick={() => onFavorite(o.id, !fav)} className={cn('focus-ring rounded-md p-2 hover:bg-surface-2', fav ? 'text-danger' : 'text-muted hover:text-foreground')} aria-label={fav ? 'Remove from favourites' : 'Add to favourites'} aria-pressed={fav}><Heart className={cn('h-4 w-4', fav && 'fill-current')} /></button>
                  {o.kind !== 'text' && o.kind !== 'model3d' && <SaveToLibrary outputId={o.id} />}
                  <button type="button" onClick={() => onProject(o.id)} className="focus-ring rounded-md p-2 text-muted hover:bg-surface-2 hover:text-foreground" aria-label="Add to project" title="Add to project"><FolderPlus className="h-4 w-4" /></button>
                  {onReuse && o.kind === 'image' && <button type="button" onClick={() => onReuse(o)} className="focus-ring rounded-md p-2 text-muted hover:bg-surface-2 hover:text-foreground" aria-label="Use as input" title="Use as input for another model"><Wand2 className="h-4 w-4" /></button>}
                  <ReportButton targetType="output" targetId={o.id} className="ml-auto" />
                  <button type="button" onClick={() => del(o)} disabled={deleting === o.id} className="focus-ring rounded-md p-2 text-muted hover:bg-surface-2 hover:text-danger" aria-label="Delete"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!active && (
        <footer className="border-t border-line px-4 py-2">
          <button type="button" onClick={() => onRegenerate(job)} className="focus-ring flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-foreground"><RotateCcw className="h-3.5 w-3.5" /> Regenerate</button>
        </footer>
      )}
    </article>
  );
}
