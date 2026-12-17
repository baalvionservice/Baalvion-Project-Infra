"use client";
import { useEffect, useRef } from "react";
import { progress, ss, lerp } from "@/lib/util";

const steps = [
  ["Before departure", "Arrive at the general aviation terminal. No queues, no crowds. Your broker has already handled the paperwork."],
  ["Wheels up", "Walk to the aircraft. Your schedule sets the departure, not a timetable."],
  ["At cruise", "Quiet cabin, your own company, a table to work at or space to rest."],
  ["Touchdown", "Land at the airport nearest to where you are actually going. A car is waiting."],
];
export default function Day() {
  const sec = useRef<HTMLElement>(null), sun = useRef<HTMLDivElement>(null), sky = useRef<HTMLDivElement>(null), hz = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    let raf = 0; const loop = () => {
      raf = requestAnimationFrame(loop); if (!sec.current) return; const p = progress(sec.current);
      if (sun.current) sun.current.style.transform = `translate(-50%, ${lerp(60, -150, p)}%) scale(${lerp(0.8, 1.4, ss(0, 1, p))})`;
      if (sky.current) sky.current.style.background = `linear-gradient(180deg, hsl(${lerp(230, 205, p)} 55% ${lerp(10, 38, p)}%), hsl(${lerp(25, 35, p)} 90% ${lerp(40, 75, p)}%))`;
      if (hz.current) hz.current.style.transform = `translateY(${lerp(20, 0, p) }%) scale(${lerp(1, 1.15, p)})`;
      steps.forEach((_, i) => { const el = els.current[i]; if (!el) return; const a = i / steps.length, b = (i + 1) / steps.length; const o = ss(a - 0.05, a + 0.05, p) * (1 - ss(b - 0.05, b + 0.03, p)); el.style.opacity = String(i === steps.length - 1 ? ss(a - 0.05, a + 0.05, p) : o); el.style.transform = `translateY(${(1 - o) * 30}px)`; });
    }; raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <section id="day" ref={sec} className="day">
      <div className="stick">
        <div className="sky" ref={sky}><div className="sun" ref={sun} /></div>
        <div className="hz" ref={hz}><svg viewBox="0 0 1440 300" preserveAspectRatio="none"><path d="M0 220 L180 120 L300 190 L520 70 L700 200 L900 100 L1100 210 L1260 130 L1440 200 L1440 300 L0 300Z" fill="#0c1230" /><path d="M0 260 L220 190 L420 250 L640 170 L860 255 L1080 185 L1300 250 L1440 215 L1440 300 L0 300Z" fill="#070a1d" /></svg></div>
        <div className="day-head"><p className="eyebrow">On board</p><h2>A morning, above the clouds.</h2></div>
        <div className="day-steps">{steps.map(([t, b], i) => <div key={t} ref={el => { els.current[i] = el; }} className="dstep"><span className="mono">0{i + 1}</span><h3>{t}</h3><p>{b}</p></div>)}</div>
      </div>
    </section>);
}
