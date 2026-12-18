"use client";
import { useEffect, useState } from "react";
import Lenis from "lenis";
import { reduced } from "@/lib/util";

/** Smooth scrolling + the opening loader. */
export default function Boot() {
  const [pct, setPct] = useState(0);
  const [done, setDone] = useState(false);
  useEffect(() => {
    let v = 0; const id = setInterval(() => { v = Math.min(96, v + 3 + Math.random() * 6); setPct(v); }, 70);
    const finish = () => { clearInterval(id); setPct(100); setTimeout(() => setDone(true), 350); };
    if (document.readyState === "complete") setTimeout(finish, 900); else addEventListener("load", () => setTimeout(finish, 500), { once: true });
    const cap = setTimeout(finish, 5000);
    const links = Array.from(document.querySelectorAll<HTMLAnchorElement>(".nav nav a"));
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.classList.toggle("act", a.getAttribute("href") === "#" + e.target.id)); }), { rootMargin: "-40% 0px -55% 0px" });
    links.forEach(a => { const t = document.querySelector(a.getAttribute("href")!); t && io.observe(t); });
    let lenis: Lenis | null = null, raf = 0;
    if (!reduced()) {
      lenis = new Lenis({ lerp: 0.09 });
      const tick = (t: number) => { lenis!.raf(t); raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick);
      const onClick = (e: MouseEvent) => {
        const a = (e.target as HTMLElement).closest('a[href^="#"]') as HTMLAnchorElement | null; if (!a) return;
        const t = document.querySelector(a.getAttribute("href")!); if (t) { e.preventDefault(); lenis!.scrollTo(t as HTMLElement, { offset: 0, duration: 1.6 }); }
      };
      document.addEventListener("click", onClick);
      return () => { io.disconnect(); clearInterval(id); clearTimeout(cap); cancelAnimationFrame(raf); lenis?.destroy(); document.removeEventListener("click", onClick); };
    }
    return () => { clearInterval(id); clearTimeout(cap); };
  }, []);
  return (
    <div id="loader" className={done ? "done" : ""} aria-hidden={done}>
      <div className="lw">BAALVION<small>JETS</small></div><div className="lbar"><i style={{ width: pct + "%" }} /></div>
      <div className="lp mono">Preparing your flight · {String(Math.round(pct)).padStart(3, "0")}</div>
    </div>);
}
