import { getDb } from "@/lib/server/db";
import { getSession, ensureMember, json } from "@/lib/server/auth";
import { delegateOfQuote } from "@/lib/server/delegates";
import { roleOf, can } from "@/lib/server/staff";
export const runtime = "nodejs";
// Data for the printable quote document. Staff, or the client the request belongs to once their membership is active.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession(req); if (!s) return json({ error: "Please sign in." }, 401);
  const { id } = await params; const db = getDb();
  const o = db.prepare("SELECT o.*, q.name AS qname, q.email AS qemail, q.legs AS qlegs, q.pax AS qpax, q.category AS qcat, q.member_id AS qmember FROM offers o JOIN quotes q ON q.id = o.quote_id WHERE o.id = ?").get(id) as Record<string, unknown> | undefined;
  if (!o) return json({ error: "Not found." }, 404);
  const role = roleOf(s); const staff = !!role && can(role, "requests.read");
  if (!staff) {
    const own = s.emailVerified && (o.qmember === s.id || o.qemail === s.email);
    const del = !own && delegateOfQuote(s, o.qmember as string | null, String(o.qemail));
    if (!own && !del) return json({ error: "Not found." }, 404);
    if (own && ensureMember(s).status !== "active") return json({ error: "Your membership is still under review." }, 403);
  }
  const { qname, qemail, qlegs, qpax, qcat, qmember, ...offer } = o; void qmember;
  return json({ offer, quote: { id: offer.quote_id, name: qname, email: qemail, legs: JSON.parse(String(qlegs)), pax: qpax, category: qcat } });
}
