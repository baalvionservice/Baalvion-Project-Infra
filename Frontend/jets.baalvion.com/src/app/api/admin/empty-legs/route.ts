import { getDb, now, newId, logEvent } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { requireStaff } from "@/lib/server/staff";
export const runtime = "nodejs";
const t = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
export async function GET(req: Request) {
  const a = await requireStaff(req, "requests.read"); if (a instanceof Response) return a;
  return json({ legs: getDb().prepare("SELECT * FROM empty_legs ORDER BY depart_date DESC LIMIT 200").all() });
}
// Only legs that a real operator has told us about go here; nothing is invented.
export async function POST(req: Request) {
  const a = await requireStaff(req, "emptylegs.write"); if (a instanceof Response) return a;
  const b = await req.json().catch(() => ({}));
  const f = t(b.from_code, 4).toUpperCase(), to = t(b.to_code, 4).toUpperCase(), date = t(b.depart_date, 10);
  if (!/^[A-Z]{3,4}$/.test(f) || !/^[A-Z]{3,4}$/.test(to) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !t(b.aircraft, 100) || !t(b.from_city, 80) || !t(b.to_city, 80)) return json({ error: "From, to, date and aircraft are required." }, 400);
  const id = newId("EL");
  getDb().prepare("INSERT INTO empty_legs (id, created_at, from_code, from_city, to_code, to_city, depart_date, aircraft, seats, note) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run(id, now(), f, t(b.from_city, 80), to, t(b.to_city, 80), date, t(b.aircraft, 100), Number(b.seats) || null, t(b.note, 300) || null);
  logEvent(a.s.email, "emptyleg.added", "empty_leg", id, `${f}-${to}`);
  return json({ ok: true, id });
}
export async function DELETE(req: Request) {
  const a = await requireStaff(req, "emptylegs.write"); if (a instanceof Response) return a;
  const id = new URL(req.url).searchParams.get("id") || "";
  getDb().prepare("UPDATE empty_legs SET status = 'removed' WHERE id = ?").run(id);
  logEvent(a.s.email, "emptyleg.removed", "empty_leg", id);
  return json({ ok: true });
}
