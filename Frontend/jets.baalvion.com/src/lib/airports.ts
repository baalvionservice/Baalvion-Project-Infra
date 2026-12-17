"use client";
import { useEffect, useState } from "react";
import type { City } from "@/content";

export type Airport = City & { cc: string };
let cache: Promise<Airport[]> | null = null;
export function loadAirports(): Promise<Airport[]> {
  cache ??= fetch("/airports.json").then(r => r.json()).then((rows: [string, string, string, string, number, number, number, number][]) =>
    rows.map(([code, airport, city, cc, lat, lon, rwFt, elevFt]) => ({ code, airport, city, cc, lat, lon, rwFt, elevFt, region: cc === "IN" ? "India" : "International" } as Airport)));
  return cache;
}
export function useAirports() {
  const [list, setList] = useState<Airport[]>([]);
  useEffect(() => { let on = true; loadAirports().then(l => on && setList(l)).catch(() => {}); return () => { on = false; }; }, []);
  return list;
}
const names = typeof Intl !== "undefined" && (Intl as any).DisplayNames ? new (Intl as any).DisplayNames(["en"], { type: "region" }) : null;
export const countryName = (cc: string) => { try { return names?.of(cc) ?? cc; } catch { return cc; } };
export function search(list: Airport[], q: string, onlyIndia = false, limit = 8): Airport[] {
  const s = q.trim().toLowerCase(); if (!s) return [];
  const scored: [number, Airport][] = [];
  for (const a of list) {
    if (onlyIndia && a.cc !== "IN") continue;
    const code = a.code.toLowerCase(), city = a.city.toLowerCase(), name = a.airport.toLowerCase();
    let sc = 0;
    if (code === s) sc = 100; else if (code.startsWith(s)) sc = 80; else if (city.startsWith(s)) sc = 70; else if (city.includes(s)) sc = 50; else if (name.includes(s)) sc = 40; else if (countryName(a.cc).toLowerCase().startsWith(s)) sc = 30;
    if (sc) scored.push([sc + Math.min(a.rwFt, 14000) / 20000, a]);
  }
  return scored.sort((x, y) => y[0] - x[0]).slice(0, limit).map(x => x[1]);
}
