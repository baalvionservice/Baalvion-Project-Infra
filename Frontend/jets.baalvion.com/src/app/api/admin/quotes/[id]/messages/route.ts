import { getDb, now, newId, logEvent } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { requireStaff } from "@/lib/server/staff";
import { sendClientMail } from "@/lib/server/prefs";
import { SITE_URL } from "@/lib/site";
export const runtime = "nodejs";
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await requireStaff(req, "requests.write"); if (a instanceof Response) return a;
  const { id } = await params;
  return json({ messages: getDb().prepare("SELECT id, created_at, side, author, body FROM messages WHERE quote_id = ? ORDER BY created_at").all(id) });
}
// A reply from the team. The client gets an email that points to the member area; the text stays behind sign-in.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await requireStaff(req, "requests.write"); if (a instanceof Response) return a;
  const { id } = await params; const b = await req.json().catch(() => ({})); const body = String(b.body ?? "").trim().slice(0, 2000);
  if (!body) return json({ error: "Write a message first." }, 400);
  const db = getDb(); const q = db.prepare("SELECT email, name FROM quotes WHERE id = ?").get(id) as { email: string; name: string } | undefined;
  if (!q) return json({ error: "Request not found." }, 404);
  const mid = newId("JM");
  db.prepare("INSERT INTO messages (id, quote_id, created_at, author, side, body) VALUES (?,?,?,?,?,?)").run(mid, id, now(), a.s.email, "staff", body);
  db.prepare("UPDATE quotes SET updated_at = ? WHERE id = ?").run(now(), id);
  logEvent(a.s.email, "message.staff", "quote", id);
  let emailed = false;
  if (q.email) emailed = await sendClientMail(q.email, "messages", `New message from Baalvion Jets about request ${id}`, `Hello ${q.name},\n\nYou have a new message from the Baalvion Jets team about your request ${id}.\nSign in to read it and reply:\n${SITE_URL}/dashboard\n\nBaalvion Jets`);
  return json({ ok: true, id: mid, emailed });
}
