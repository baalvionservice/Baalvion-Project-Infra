import { getDb, logEvent } from "@/lib/server/db";
import { requireMember, json } from "@/lib/server/auth";
import { readPrefs, TOPICS } from "@/lib/server/prefs";
export const runtime = "nodejs";
export async function GET(req: Request) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  return json({ prefs: readPrefs(a.m.prefs) });
}
export async function PUT(req: Request) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  const b = await req.json().catch(() => ({}));
  const cur = readPrefs(a.m.prefs); const next = { notify: { ...cur.notify } };
  for (const t of TOPICS) if (typeof b?.notify?.[t] === "boolean") next.notify[t] = b.notify[t];
  getDb().prepare("UPDATE members SET prefs = ? WHERE id = ?").run(JSON.stringify(next), a.s.id);
  logEvent(a.s.email, "member.preferences", "member", a.s.id);
  return json({ ok: true, prefs: next });
}
