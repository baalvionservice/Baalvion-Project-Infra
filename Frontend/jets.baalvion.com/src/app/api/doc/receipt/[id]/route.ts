import { getDb } from "@/lib/server/db";
import { getSession, ensureMember, json } from "@/lib/server/auth";
import { delegateOfQuote } from "@/lib/server/delegates";
import { roleOf, can } from "@/lib/server/staff";
export const runtime = "nodejs";
// Data for a printable payment receipt. Only payments the gateway confirmed as paid (or refunded) have one.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession(req); if (!s) return json({ error: "Please sign in." }, 401);
  const { id } = await params; const db = getDb();
  const p = db.prepare("SELECT p.*, q.name AS qname, q.email AS qemail, q.legs AS qlegs, q.member_id AS qmember, o.aircraft AS oaircraft, o.operator AS ooperator, o.price_minor AS oprice, o.currency AS ocur FROM payments p JOIN quotes q ON q.id = p.quote_id JOIN offers o ON o.id = p.offer_id WHERE p.id = ?").get(id) as Record<string, unknown> | undefined;
  if (!p || !["paid", "refunded"].includes(String(p.status))) return json({ error: "No receipt for this payment." }, 404);
  const role = roleOf(s); const staff = !!role && can(role, "payments.read");
  if (!staff) {
    const own = s.emailVerified && (p.qmember === s.id || p.qemail === s.email);
    const del = !own && delegateOfQuote(s, p.qmember as string | null, String(p.qemail));
    if (!own && !del) return json({ error: "Not found." }, 404);
    if (own && ensureMember(s).status !== "active") return json({ error: "Your membership is still under review." }, 403);
  }
  return json({ payment: { id: p.id, quote_id: p.quote_id, kind: p.kind, amount_minor: p.amount_minor, currency: p.currency, provider: p.provider, status: p.status, provider_ref: p.provider_ref, created_at: p.created_at, updated_at: p.updated_at },
    offer: { aircraft: p.oaircraft, operator: p.ooperator, price_minor: p.oprice, currency: p.ocur }, quote: { name: p.qname, email: p.qemail, legs: JSON.parse(String(p.qlegs)) } });
}
