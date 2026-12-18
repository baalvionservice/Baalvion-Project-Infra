import { getDb, logEvent } from "@/lib/server/db";
import { requireMember, json } from "@/lib/server/auth";
import { sendMail } from "@/lib/server/mail";
export const runtime = "nodejs";
// A request to close the account. A person on the team handles it, because booking and payment records must be kept for legal reasons.
export async function POST(req: Request) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  const recent = getDb().prepare("SELECT 1 FROM events WHERE actor = ? AND action = 'privacy.delete_request' AND ts > ?").get(a.s.email, new Date(Date.now() - 864e5).toISOString());
  if (recent) return json({ error: "You already asked today. We will reply by email." }, 429);
  logEvent(a.s.email, "privacy.delete_request", "member", a.s.id);
  const emailed = await sendMail(process.env.QUOTE_TO || "founder@baalvion.com", `Account deletion request: ${a.s.email}`, `${a.s.name || "A member"} (${a.s.email}) asked to delete their Baalvion Jets account and data.\nReply to confirm, and keep only the booking and payment records the law requires.`, a.s.email);
  return json({ ok: true, emailed });
}
