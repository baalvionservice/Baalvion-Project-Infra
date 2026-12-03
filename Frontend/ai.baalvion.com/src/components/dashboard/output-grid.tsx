'use client';

import { Box, Download } from 'lucide-react';

export interface GridItem { id: string; kind: string; url: string | null; downloadUrl?: string | null; text: string | null; prompt: string | null; modelId: string }

export function OutputGrid({ items, action }: { items: GridItem[]; action?: (item: GridItem) => React.ReactNode }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((it) => (
        <figure key={it.id} className="card overflow-hidden">
          <div className="grid aspect-[4/3] place-items-center bg-surface-2">
            {it.kind === 'image' && it.url ? <img src={it.url} alt={it.prompt ?? ''} className="h-full w-full object-cover" loading="lazy" />
              : it.kind === 'video' && it.url ? <video src={it.url} controls preload="metadata" className="h-full w-full bg-black object-contain" />
              : it.kind === 'audio' && it.url ? <audio src={it.url} controls preload="metadata" className="w-11/12" />
              : it.kind === 'model3d' ? <Box className="h-10 w-10 text-accent" />
              : <p className="line-clamp-6 p-4 text-sm text-muted">{it.text}</p>}
          </div>
          <figcaption className="flex items-center gap-2 p-3 text-xs">
            <span className="min-w-0 flex-1 truncate text-muted">{it.prompt ?? it.modelId}</span>
            {it.downloadUrl && <a href={it.downloadUrl} className="focus-ring rounded-md p-1.5 text-muted hover:text-foreground" aria-label="Download"><Download className="h-4 w-4" /></a>}
            {action?.(it)}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
