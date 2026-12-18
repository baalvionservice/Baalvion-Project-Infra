"use client";
import { useEffect, useId, useRef, useState } from "react";
import { countryName, search, useAirports, type Airport } from "@/lib/airports";
import type { City } from "@/content";

type Props = { label: string; value: City | null; onChange: (a: Airport) => void; onlyIndia?: boolean; placeholder?: string; required?: boolean };
/** Type a city, airport name or code; pick from matching airports anywhere in the world. */
export default function AirportPicker({ label, value, onChange, onlyIndia, placeholder, required }: Props) {
  const list = useAirports(); const id = useId();
  const [q, setQ] = useState(""), [open, setOpen] = useState(false), [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const res = open ? search(list, q, onlyIndia) : [];
  useEffect(() => { const f = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }; document.addEventListener("mousedown", f); return () => document.removeEventListener("mousedown", f); }, []);
  const pick = (a: Airport) => { onChange(a); setQ(""); setOpen(false); };
  return (
    <div className="ap" ref={box}>
      <label htmlFor={id}>{label}</label>
      <input id={id} role="combobox" aria-expanded={open} aria-controls={id + "-l"} autoComplete="off" required={required && !value}
        placeholder={value ? `${value.city} (${value.code})` : placeholder ?? "City, airport or code"} value={q}
        onChange={e => { setQ(e.target.value); setOpen(true); setHi(0); }} onFocus={() => setOpen(true)}
        onKeyDown={e => { if (e.key === "ArrowDown") { e.preventDefault(); setHi(h => Math.min(res.length - 1, h + 1)); } else if (e.key === "ArrowUp") { e.preventDefault(); setHi(h => Math.max(0, h - 1)); } else if (e.key === "Enter" && res[hi]) { e.preventDefault(); pick(res[hi]); } else if (e.key === "Escape") setOpen(false); }} />
      {open && q && <ul id={id + "-l"} role="listbox" className="aplist">
        {res.length === 0 ? <li className="none">{list.length ? "No airport found" : "Loading airports…"}</li> : res.map((a, i) => (
          <li key={a.code} role="option" aria-selected={i === hi} className={i === hi ? "hi" : ""} onMouseDown={e => { e.preventDefault(); pick(a); }}>
            <b>{a.code}</b> <span>{a.city}</span><small>{a.airport} · {countryName(a.cc)}</small>
          </li>))}
      </ul>}
    </div>);
}
