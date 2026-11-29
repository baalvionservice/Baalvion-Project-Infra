'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export function Dialog({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={`m-auto w-[calc(100%-2rem)] ${wide ? 'max-w-4xl' : 'max-w-lg'} rounded-card border border-line bg-surface p-0 text-foreground backdrop:bg-black/70 backdrop:backdrop-blur-sm`}
    >
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 className="heading text-base">{title}</h2>
        <button type="button" onClick={onClose} className="focus-ring rounded-[3px] p-1.5 text-muted hover:bg-surface-2 hover:text-foreground" aria-label="Close"><X className="h-4 w-4" /></button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}
