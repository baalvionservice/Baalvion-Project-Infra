"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
type L = { id: string; from_code: string; from_city: string; to_code: string; to_city: string; depart_date: string; aircraft: string; seats: number | null; note: string | null };
export default function EmptyLegs() {
  const [legs, setLegs] = useState<L[] | null>(null);
  useEffect(() => { fetch("/api/empty-legs").then(r => r.json()).then(j => setLegs(j.legs)).catch(() => setLegs([])); }, []);
  if (!legs) return <p className="muted">Loading…</p>;
  if (!legs.length) return <p className="note">No empty legs are listed right now. We only list flights that an operator has confirmed to us, so this page can be empty. <Link href="/#book" className="link">Tell us your route</Link> and we will tell you if a matching empty leg appears.</p>;
  return (<div className="cards">{legs.map(l => (<div className="card" key={l.id}><h3>{l.from_city} ({l.from_code}) → {l.to_city} ({l.to_code})</h3>
    <p>{new Date(l.depart_date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}<br />{l.aircraft}{l.seats ? ` · up to ${l.seats} seats` : ""}</p>{l.note && <p className="muted">{l.note}</p>}
    <p style={{ marginTop: 14 }}><Link href="/#book" className="btn small">Ask about this flight</Link></p></div>))}</div>);
}
