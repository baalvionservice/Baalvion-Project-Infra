import { Music } from 'lucide-react';
import { cn } from '@/components/ui';

export function FilePreview({ file, controls = false, className }: { file: { kind: string; url: string; name?: string | null; title?: string | null }; controls?: boolean; className?: string }) {
  const label = file.title ?? file.name ?? file.kind;
  if (file.kind === 'image') return <img src={file.url} alt={label} loading="lazy" className={cn('h-full w-full object-cover', className)} />;
  if (file.kind === 'video') return <video src={file.url} controls={controls} muted={!controls} preload="metadata" className={cn('h-full w-full object-cover', className)} aria-label={label} />;
  return (
    <div className={cn('flex h-full w-full flex-col items-center justify-center gap-2 bg-surface-2 p-2', className)}>
      <Music className="h-6 w-6 text-muted" aria-hidden />
      {controls && <audio src={file.url} controls className="w-full" aria-label={label} />}
    </div>
  );
}
