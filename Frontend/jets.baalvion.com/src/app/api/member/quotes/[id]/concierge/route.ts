import { getDb, now, newId, logEvent } from "@/lib/server/db";
import { requireMember, json } from "@/lib/server/auth";
import { sendMail } from "@/lib/server/mail";
export const runtime = "nodejs";
const CATEGORIES = ["catering", "ground_transport", "pets", "special_assistance", "other"];
async function owned(req: Request, id: string) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  if (a.m.status !== "active") return json({ error: "Your membership is still under review." }, 403);
  const q = getDb().prepare("SELECT id, status, name FROM quotes WHERE id = ? AND (member_id = ? OR email = ?)").get(id, a.s.id, a.s.email) as { id: string; status: string; name: string } | undefined;
  if (!q) return json({ error: "Request not found." }, 404);
  return { a, q };
}
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const o = await owned(req, id); if (o instanceof Response) return o;
  return json({ items: getDb().prepare("SELECT id, created_at, category, detail, status, reply FROM concierge WHERE quote_id = ? ORDER BY created_at DESC").all(id) });
}
// Extras for a confirmed trip: catering, ground transport, pets, special assistance.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const o = await owned(req, id); if (o instanceof Response) return o;
  const db = getDb();
  if (!["accepted", "paid"].includes(o.q.status) && !db.prepare("SELECT 1 FROM offers WHERE quote_id = ? AND status = 'accepted'").get(id)) return json({ error: "You can add extras after you accept an offer." }, 409);
  if (["completed", "cancelled", "lost"].includes(o.q.status)) return json({ error: "This trip is closed." }, 409);
  const b = await req.json().catch(() => ({})); const category = String(b.category ?? ""); const detail = String(b.detail ?? "").trim().slice(0, 1000);
  if (!CATEGORIES.includes(category)) return json({ error: "Choose what you need." }, 400);
  if (!detail) return json({ error: "Tell us what you would like." }, 400);
  if ((db.prepare("SELECT COUNT(*) c FROM concierge WHERE quote_id = ? AND created_at > ?").get(id, new Date(Date.now() - 36e5).toISOString()) as { c: number }).c >= 10) return json({ error: "Please wait a little before adding more." }, 429);
  const cid = newId("JC");
  db.prepare("INSERT INTO concierge (id, quote_id, created_at, updated_at, category, detail, status) VALUES (?,?,?,?,?,?,'requested')").run(cid, id, now(), now(), category, detail);
  db.prepare("UPDATE quotes SET updated_at = ? WHERE id = ?").run(now(), id);
  logEvent(o.a.s.email, "concierge.requested", "quote", id);
  void sendMail(process.env.QUOTE_TO || "founder@baalvion.com", `Trip extra requested on ${id}`, `${o.q.name} (${o.a.s.email}) asked for: ${category.replace(/_/g, " ")}.\nOpen request ${id} in the admin dashboard, tab Extras, to confirm it.`);
  return json({ ok: true, id: cid });
}
