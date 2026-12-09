'use client';

import { useRef, useState } from 'react';
import { Eraser, Undo2 } from 'lucide-react';
import { uploadFile } from '@/lib/upload';
import type { Upload } from '@/lib/types';
import { Button, Dialog, Notice } from '@/components/ui';
import type { MediaValue } from './media-picker';

interface Stroke { size: number; points: [number, number][] }

// Paint over the part of a picture that should be redrawn. The saved mask is black with white where
// you painted, at the picture's own size.
export function MaskPainter({ open, image, onClose, onDone }: { open: boolean; image: string; onClose: () => void; onDone: (mask: MediaValue) => void }) {
  const picture = useRef<HTMLImageElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Stroke[]>([]);
  const drawing = useRef(false);
  const [size, setSize] = useState(40);
  const [count, setCount] = useState(0);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Draws every stroke onto a canvas; `scale` converts from picture pixels.
  const paint = (ctx: CanvasRenderingContext2D, color: string) => {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of strokes.current) {
      ctx.lineWidth = s.size;
      ctx.beginPath();
      const [x, y] = s.points[0]!;
      if (s.points.length === 1) { ctx.arc(x, y, s.size / 2, 0, Math.PI * 2); ctx.fill(); continue; }
      ctx.moveTo(x, y);
      for (const [px, py] of s.points.slice(1)) ctx.lineTo(px, py);
      ctx.stroke();
    }
  };
  const redraw = () => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    paint(ctx, 'rgb(255, 90, 40)');
    setCount(strokes.current.length);
  };

  const at = (e: React.PointerEvent): [number, number] => {
    const box = canvas.current!.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * canvas.current!.width, ((e.clientY - box.top) / box.height) * canvas.current!.height];
  };
  const begin = (e: React.PointerEvent) => {
    e.preventDefault();
    canvas.current!.setPointerCapture(e.pointerId);
    drawing.current = true;
    // The brush is chosen in screen pixels, then converted to picture pixels.
    const scale = canvas.current!.width / canvas.current!.getBoundingClientRect().width;
    strokes.current.push({ size: size * scale, points: [at(e)] });
    redraw();
  };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    strokes.current.at(-1)!.points.push(at(e));
    redraw();
  };
  const end = () => { drawing.current = false; };

  async function save() {
    if (!natural) return;
    setBusy(true);
    setError(null);
    const out = document.createElement('canvas');
    out.width = natural.w;
    out.height = natural.h;
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, out.width, out.height);
    paint(ctx, '#fff');
    const blob = await new Promise<Blob | null>((resolve) => { out.toBlob(resolve, 'image/png'); });
    if (!blob) { setBusy(false); return setError('Could not make the mask.'); }
    const r = await uploadFile<Upload>('/uploads', new File([blob], 'mask.png', { type: 'image/png' }));
    setBusy(false);
    if (!r.ok) return setError(r.message);
    onDone({ type: 'upload', id: r.data.id, preview: r.data.url, label: 'Painted mask' });
    onClose();
  }

  return (
    <Dialog open={open} onClose={onClose} title="Paint the area to redraw" wide>
      {open && (
        <div className="space-y-3">
          <div className="relative mx-auto w-fit max-w-full">
            <img ref={picture} src={image} alt="The picture being edited" className="block max-h-[60vh] max-w-full select-none"
              onLoad={() => { const img = picture.current!; strokes.current = []; setCount(0); setNatural({ w: img.naturalWidth, h: img.naturalHeight }); }} />
            {natural && (
              <canvas ref={canvas} width={natural.w} height={natural.h} aria-label="Painting area" role="img"
                onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
                className="absolute inset-0 h-full w-full cursor-crosshair touch-none opacity-60" />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2">Brush<input type="range" min={8} max={120} value={size} onChange={(e) => setSize(Number(e.target.value))} className="accent-[hsl(var(--accent))]" /></label>
            <Button type="button" size="sm" variant="ghost" disabled={!count} onClick={() => { strokes.current.pop(); redraw(); }}><Undo2 className="h-4 w-4" /> Undo</Button>
            <Button type="button" size="sm" variant="ghost" disabled={!count} onClick={() => { strokes.current = []; redraw(); }}><Eraser className="h-4 w-4" /> Clear</Button>
            <Button type="button" size="sm" className="ml-auto" disabled={!count} loading={busy} onClick={save}>Use this mask</Button>
          </div>
          {error && <Notice tone="warn">{error}</Notice>}
        </div>
      )}
    </Dialog>
  );
}
