"use client";
import { useEffect, useRef } from "react";
/** Fades children up when they enter the viewport. */
export default function Reveal({ children, className = "", as: Tag = "div" }: { children: React.ReactNode; className?: string; as?: any }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { const io = new IntersectionObserver(e => e.forEach(x => x.isIntersecting && (x.target.classList.add("in"), io.unobserve(x.target))), { threshold: 0.15 }); ref.current && io.observe(ref.current); return () => io.disconnect(); }, []);
  return <Tag ref={ref} className={"rv " + className}>{children}</Tag>;
}
