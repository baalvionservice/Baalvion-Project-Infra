import { getDb, now, logEvent } from "@/lib/server/db";
import { requireMember, json } from "@/lib/server/auth";
export const runtime = "nodejs";
async function owned(req: Request, id: string) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  const q = getDb().prepare("SELECT id, status FROM quotes WHERE id = ? AND (member_id = ? OR email = ?)").get(id, a.s.id, a.s.email) as { id: string; status: string } | undefined;
  if (!q) return json({ error: "Request not found." }, 404);
  return { a, q };
}
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const o = await owned(req, id); if (o instanceof Response) return o;
  return json({ feedback: getDb().prepare("SELECT rating, comment, created_at FROM feedback WHERE quote_id = ?").get(id) ?? null, canRate: o.q.status === "completed" });
}
// One rating and comment per finished trip. It can be changed later.
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const o = await owned(req, id); if (o instanceof Response) return o;
  if (o.q.status !== "completed") return json({ error: "You can rate a trip once it is completed." }, 409);
  const b = await req.json().catch(() => ({})); const rating = Number(b.rating); const comment = String(b.comment ?? "").trim().slice(0, 1000);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return json({ error: "Choose a rating from 1 to 5." }, 400);
  getDb().prepare("INSERT INTO feedback (quote_id, rating, comment, created_at) VALUES (?,?,?,?) ON CONFLICT(quote_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment, created_at = excluded.created_at").run(id, rating, comment || null, now());
  logEvent(o.a.s.email, "feedback.saved", "quote", id);
  return json({ ok: true });
}
