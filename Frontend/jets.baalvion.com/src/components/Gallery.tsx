"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { photos, type Photo } from "@/content";

const tabs = ["Exterior", "Cabin", "Cockpit"] as const;
export default function Gallery() {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Exterior");
  const [open, setOpen] = useState<Photo | null>(null);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  return (<>
    <div className="gtabs" role="tablist">{tabs.map(t => <button key={t} role="tab" aria-selected={t === tab} className={t === tab ? "on" : ""} onClick={() => setTab(t)}>{t}</button>)}</div>
    <div className="gallery" key={tab}>{photos[tab].map(p => (
      <figure key={p.src} className="ph">
        <button className="phb" style={{ aspectRatio: p.ratio }} onClick={() => setOpen(p)} aria-label={`Enlarge: ${p.cap}`}>
          <Image src={p.src} alt={p.alt} fill sizes="(max-width: 860px) 100vw, 50vw" style={{ objectFit: "cover" }} loading="lazy" />
        </button>
        <figcaption><b>{p.cap}</b><span>Photo: {p.author} · <a href={p.licUrl} rel="noopener noreferrer" target="_blank">{p.lic}</a> · <a href={p.page} rel="noopener noreferrer" target="_blank">source</a></span></figcaption>
      </figure>))}</div>
    {open && <div className="lightbox" role="dialog" aria-modal="true" aria-label={open.cap} onClick={() => setOpen(null)}>
      <button className="lbx" aria-label="Close" onClick={() => setOpen(null)}>×</button>
      <img src={open.src} alt={open.alt} onClick={e => e.stopPropagation()} />
      <p>{open.cap} · Photo: {open.author} · {open.lic}</p>
    </div>}
  </>);
}
