import { getDb, now, newId, logEvent } from "@/lib/server/db";
import { requireMember, json } from "@/lib/server/auth";
import { cleanPassenger } from "@/lib/server/passengers";
export const runtime = "nodejs";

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
  const db = getDb();
  // Either pick one of the client's saved travellers, or enter new details (and optionally save them for next time).
  let src: Record<string, unknown> = b;
  if (b.traveller_id) {
    const sv = db.prepare("SELECT * FROM travellers WHERE id = ? AND member_id = ?").get(String(b.traveller_id), o.a.s.id) as Record<string, unknown> | undefined;
    if (!sv) return json({ error: "Saved traveller not found." }, 404);
    src = sv;
  }
  const p = cleanPassenger(src); if (typeof p === "string") return json({ error: p }, 400);
  if (db.prepare("SELECT 1 FROM passengers WHERE quote_id = ? AND passport_no = ?").get(id, p.passport_no)) return json({ error: "That passenger is already on this trip." }, 409);
  if ((db.prepare("SELECT COUNT(*) c FROM passengers WHERE quote_id = ?").get(id) as { c: number }).c >= 30) return json({ error: "Too many passengers." }, 400);
  const pid = newId("JP");
  db.prepare("INSERT INTO passengers (id, quote_id, created_at, full_name, nationality, dob, passport_no, passport_expiry) VALUES (?,?,?,?,?,?,?,?)").run(pid, id, now(), p.full_name, p.nationality, p.dob, p.passport_no, p.passport_expiry);
  if (b.save === true && !b.traveller_id && !db.prepare("SELECT 1 FROM travellers WHERE member_id = ? AND passport_no = ?").get(o.a.s.id, p.passport_no))
    db.prepare("INSERT INTO travellers (id, member_id, created_at, full_name, nationality, dob, passport_no, passport_expiry) VALUES (?,?,?,?,?,?,?,?)").run(newId("JT"), o.a.s.id, now(), p.full_name, p.nationality, p.dob, p.passport_no, p.passport_expiry);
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
