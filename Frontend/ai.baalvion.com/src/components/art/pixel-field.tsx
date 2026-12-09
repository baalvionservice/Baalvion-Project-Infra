'use client';

import { useEffect, useRef } from 'react';

// Animated pixel field for the hero. Cheap by design: ~10 fps, paused off-screen and for
// reduced motion, and the first frame is drawn immediately so there is no empty flash.
const DEFAULT_COLORS = ['#FF5A1F', '#3A2BFF', '#F4F2EC'];
const cellNoise = (i: number, j: number) => (((i * 73856093) ^ (j * 19349663)) >>> 0) % 1000 / 1000;

export function PixelField({ className, colors = DEFAULT_COLORS, cell = 18, clear = 0.55 }: { className?: string; colors?: string[]; cell?: number; clear?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let last = 0;
    let visible = true;
    let t = Math.random() * 100;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const field = (x: number, y: number) =>
      Math.sin(x * 0.11 + t * 0.6) * Math.cos(y * 0.13 - t * 0.4) + Math.sin((x + y) * 0.05 + t * 0.3) * 0.6;

    const draw = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);
      const cols = Math.ceil(w / cell);
      const rows = Math.ceil(h / cell);
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const v = field(i, j);
          // `clear` is the share of the width kept empty on the left, where text sits.
          const fade = Math.min(1, Math.max(0, (i / cols - clear) * 3));
          if (v < 0.55 || cellNoise(i, j) > fade) continue;
          const idx = v > 1.25 ? 2 : v > 0.9 ? 1 : 0;
          ctx.fillStyle = colors[idx % colors.length]!;
          const s = v > 1.1 ? cell - 2 : (cell - 2) * 0.5;
          ctx.fillRect(i * cell + (cell - s) / 2, j * cell + (cell - s) / 2, s, s);
        }
      }
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || now - last < 100) return;
      last = now;
      t += 0.12;
      draw();
    };

    resize();
    draw();
    const ro = new ResizeObserver(() => { resize(); draw(); });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = Boolean(e?.isIntersecting); });
    io.observe(canvas);
    if (!reduce) raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, [cell, colors, clear]);

  return <canvas ref={ref} className={className} aria-hidden />;
}
