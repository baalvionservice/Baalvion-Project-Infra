import { getDb, now, newId, logEvent } from "@/lib/server/db";
import { requireMember, json } from "@/lib/server/auth";
export const runtime = "nodejs";
const t = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

type Owned = { id: string; status: string };
// A member may add passengers only to their own request, and only once an offer has been accepted.
async function owned(req: Request, id: string) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  if (a.m.status !== "active") return json({ error: "Your membership is still under review." }, 403);
  const q = getDb().prepare("SELECT id, status FROM quotes WHERE id = ? AND (member_id = ? OR email = ?)").get(id, a.s.id, a.s.email) as Owned | undefined;
  if (!q) return json({ error: "Request not found." }, 404);
  return { a, q };
}
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const o = await owned(req, id); if (o instanceof Response) return o;
  return json({ passengers: getDb().prepare("SELECT id, full_name, nationality, dob, passport_no, passport_expiry FROM passengers WHERE quote_id = ? ORDER BY created_at").all(id) });
}
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const o = await owned(req, id); if (o instanceof Response) return o;
  const accepted = !!getDb().prepare("SELECT 1 FROM offers WHERE quote_id = ? AND status = 'accepted'").get(id);
  if (!accepted && !["accepted", "paid", "completed"].includes(o.q.status)) return json({ error: "Passenger details are collected after you accept an offer." }, 409);
  const b = await req.json().catch(() => ({}));
  const name = t(b.full_name, 100), nat = t(b.nationality, 60), dob = t(b.dob, 10), no = t(b.passport_no, 20).toUpperCase(), exp = t(b.passport_expiry, 10);
  if (!name || !nat || !isDate(dob) || !/^[A-Z0-9]{5,20}$/.test(no) || !isDate(exp)) return json({ error: "Enter the name as on the passport, nationality, date of birth, passport number and expiry date." }, 400);
  if (exp <= now().slice(0, 10)) return json({ error: "That passport has expired." }, 400);
  const db = getDb();
  if ((db.prepare("SELECT COUNT(*) c FROM passengers WHERE quote_id = ?").get(id) as { c: number }).c >= 30) return json({ error: "Too many passengers." }, 400);
  const pid = newId("JP");
  db.prepare("INSERT INTO passengers (id, quote_id, created_at, full_name, nationality, dob, passport_no, passport_expiry) VALUES (?,?,?,?,?,?,?,?)").run(pid, id, now(), name, nat, dob, no, exp);
  logEvent(o.a.s.email, "passenger.added", "quote", id); // the details themselves are never written to the log
  return json({ ok: true, id: pid });
}
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const o = await owned(req, id); if (o instanceof Response) return o;
  const pid = new URL(req.url).searchParams.get("pid") || "";
  const r = getDb().prepare("DELETE FROM passengers WHERE id = ? AND quote_id = ?").run(pid, id);
  if (!r.changes) return json({ error: "Not found." }, 404);
  logEvent(o.a.s.email, "passenger.removed", "quote", id);
  return json({ ok: true });
}
