import { getDb, now, newId, logEvent } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { requireStaff } from "@/lib/server/staff";
export const runtime = "nodejs";
// Internal notes on a request. Never shown to the client.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await requireStaff(req, "requests.write"); if (a instanceof Response) return a;
  const { id } = await params; const b = await req.json().catch(() => ({}));
  const body = String(b.body ?? "").trim().slice(0, 2000);
  if (!body) return json({ error: "Write a note first." }, 400);
  const db = getDb();
  if (!db.prepare("SELECT 1 FROM quotes WHERE id = ?").get(id)) return json({ error: "Not found." }, 404);
  const nid = newId("JN");
  db.prepare("INSERT INTO notes (id, quote_id, created_at, author, body) VALUES (?,?,?,?,?)").run(nid, id, now(), a.s.email, body);
  db.prepare("UPDATE quotes SET updated_at = ? WHERE id = ?").run(now(), id);
  logEvent(a.s.email, "quote.note", "quote", id);
  return json({ ok: true, id: nid });
}
