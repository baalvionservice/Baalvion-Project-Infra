import { getDb } from "@/lib/server/db";
import { requireMember, json } from "@/lib/server/auth";
import { startPayment, refreshPayment, paymentsLive, type PaymentRow } from "@/lib/server/payments";
export const runtime = "nodejs";

function load(id: string, a: { s: { id: string; email: string } }) {
  return getDb().prepare("SELECT p.*, q.member_id, q.email AS qemail FROM payments p JOIN quotes q ON q.id = p.quote_id WHERE p.id = ?").get(id) as (PaymentRow & { member_id: string | null; qemail: string }) | undefined;
}
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  const p = load((await params).id, a);
  if (!p || (p.member_id !== a.s.id && p.qemail !== a.s.email)) return json({ error: "Payment not found." }, 404);
  const fresh = await refreshPayment(p);
  const o = getDb().prepare("SELECT * FROM offers WHERE id = ?").get(p.offer_id);
  return json({ payment: fresh, offer: o, open: paymentsLive() });
}
// Start (or restart) checkout for this payment.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  if (a.m.status !== "active") return json({ error: "Your membership is still being reviewed." }, 403);
  if (!paymentsLive()) return json({ error: "Online payment is not switched on yet. Please contact your broker." }, 503);
  const p = load((await params).id, a);
  if (!p || (p.member_id !== a.s.id && p.qemail !== a.s.email)) return json({ error: "Payment not found." }, 404);
  if (p.status === "paid" || p.status === "refunded") return json({ error: "This payment is already settled." }, 409);
  const r = await startPayment(p, { name: a.m.name, email: a.s.email, phone: a.m.phone });
  if ("error" in r) return json({ error: r.error }, 503);
  return json({ ok: true, provider: r.provider, params: r.params });
}
