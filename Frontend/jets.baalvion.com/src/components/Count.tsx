"use client";
import { useEffect, useRef, useState } from "react";
export default function Count({ to, suffix = "" }: { to: number; suffix?: string }) {
  const [v, setV] = useState(0), ref = useRef<HTMLSpanElement>(null);
  useEffect(() => { const io = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; io.disconnect(); const s = performance.now(); const f = (n: number) => { const t = Math.min(1, (n - s) / 1400); setV(Math.round(to * (1 - Math.pow(1 - t, 3)))); if (t < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }); ref.current && io.observe(ref.current); return () => io.disconnect(); }, [to]);
  return <span ref={ref}>{v}{suffix}</span>;
}
