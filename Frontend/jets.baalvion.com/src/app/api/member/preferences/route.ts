import { getDb, logEvent, newId } from "@/lib/server/db";
import { requireMember, json } from "@/lib/server/auth";
import { readPrefs, TOPICS, type Prefs } from "@/lib/server/prefs";
export const runtime = "nodejs";
const t = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const code = (v: unknown) => { const c = t(v, 20).toUpperCase(); return /^[A-Z]{3,4}$/.test(c) ? c : ""; }; // check the full text, so a long word is refused and not cut short
export async function GET(req: Request) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  return json({ prefs: readPrefs(a.m.prefs) });
}
// Email choices, travel preferences and favourite routes.
export async function PUT(req: Request) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  const b = await req.json().catch(() => ({}));
  const cur = readPrefs(a.m.prefs); const next: Prefs = { notify: { ...cur.notify }, travel: { ...cur.travel }, routes: [...cur.routes] };
  for (const k of TOPICS) if (typeof b?.notify?.[k] === "boolean") next.notify[k] = b.notify[k];
  if (b.travel && typeof b.travel === "object") {
    const home = t(b.travel.home_airport, 20); if (home && !code(home)) return json({ error: "Enter the home airport as its 3 or 4 letter code, for example BOM." }, 400);
    next.travel = { home_airport: code(home), aircraft: t(b.travel.aircraft, 60), catering: t(b.travel.catering, 300), notes: t(b.travel.notes, 500) };
  }
  if (b.addRoute) {
    const from = code(b.addRoute.from), to = code(b.addRoute.to); const pax = Math.round(Number(b.addRoute.pax));
    if (!from || !to || from === to) return json({ error: "Enter two different airports as 3 or 4 letter codes." }, 400);
    if (!(pax >= 1 && pax <= 99)) return json({ error: "Enter the number of passengers." }, 400);
    if (next.routes.some(r => r.from === from && r.to === to)) return json({ error: "That route is already saved." }, 409);
    if (next.routes.length >= 10) return json({ error: "You can save up to 10 routes." }, 400);
    next.routes.push({ id: newId("JR"), from, to, pax });
  }
  if (typeof b.removeRoute === "string") next.routes = next.routes.filter(r => r.id !== b.removeRoute);
  getDb().prepare("UPDATE members SET prefs = ? WHERE id = ?").run(JSON.stringify(next), a.s.id);
  logEvent(a.s.email, "member.preferences", "member", a.s.id);
  return json({ ok: true, prefs: next });
}
