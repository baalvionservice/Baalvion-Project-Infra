import { getDb, now, newId, logEvent } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { actingMember } from "@/lib/server/delegates";
import { sendMail } from "@/lib/server/mail";
export const runtime = "nodejs";
// The conversation between a client and the Baalvion Jets team about one request.
async function owned(req: Request, id: string, write = false) {
  const a = await actingMember(req, write); if (a instanceof Response) return a;
  const q = getDb().prepare("SELECT id, name FROM quotes WHERE id = ? AND (member_id = ? OR email = ?)").get(id, a.s.id, a.s.email) as { id: string; name: string } | undefined;
  if (!q) return json({ error: "Request not found." }, 404);
  return { a, q };
}
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const o = await owned(req, id); if (o instanceof Response) return o;
  return json({ messages: getDb().prepare("SELECT id, created_at, side, author, body FROM messages WHERE quote_id = ? ORDER BY created_at").all(id) });
}
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const o = await owned(req, id, true); if (o instanceof Response) return o;
  const b = await req.json().catch(() => ({})); const body = String(b.body ?? "").trim().slice(0, 2000);
  if (!body) return json({ error: "Write a message first." }, 400);
  const db = getDb();
  const recent = (db.prepare("SELECT COUNT(*) c FROM messages WHERE quote_id = ? AND side = 'client' AND created_at > ?").get(id, new Date(Date.now() - 3_600_000).toISOString()) as { c: number }).c;
  if (recent >= 20) return json({ error: "You have sent many messages in the last hour. Please wait a little, or call us." }, 429);
  const mid = newId("JM");
  db.prepare("INSERT INTO messages (id, quote_id, created_at, author, side, body) VALUES (?,?,?,?,?,?)").run(mid, id, now(), o.a.by ?? o.a.s.email, "client", body);
  db.prepare("UPDATE quotes SET updated_at = ? WHERE id = ?").run(now(), id);
  logEvent(o.a.by ?? o.a.s.email, "message.client", "quote", id);
  void sendMail(process.env.QUOTE_TO || "founder@baalvion.com", `New message on request ${id} from ${o.q.name}`, `${o.q.name} (${o.a.by ? o.a.by + ", on behalf of " : ""}${o.a.s.email}) wrote on request ${id}:\n\n${body}\n\nReply in the admin dashboard: requests, Notes and messages.`);
  return json({ ok: true, id: mid });
}
