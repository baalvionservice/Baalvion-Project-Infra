import { getDb, now, logEvent } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { requireStaff } from "@/lib/server/staff";
import { fields, STATUSES } from "@/lib/server/operators";
export const runtime = "nodejs";
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await requireStaff(req, "operators.write"); if (a instanceof Response) return a;
  const { id } = await params; const b = await req.json().catch(() => ({})); const db = getDb();
  const cur = db.prepare("SELECT * FROM operators WHERE id = ?").get(id) as Record<string, string | null> | undefined;
  if (!cur) return json({ error: "Not found." }, 404);
  const f = fields({ ...cur, ...b }); const status = b.status !== undefined ? b.status : cur.status;
  if (!STATUSES.includes(String(status))) return json({ error: "Bad status." }, 400);
  if (!f.name) return json({ error: "The operator name is required." }, 400);
  if (status === "verified" && (!f.aoc_number || !f.aoc_expiry || !f.insurance_expiry)) return json({ error: "To mark an operator verified, enter the AOC number, the AOC expiry and the insurance expiry from the documents you have seen." }, 400);
  db.prepare("UPDATE operators SET updated_at=?, name=?, country=?, base_airport=?, contact_name=?, contact_email=?, contact_phone=?, aoc_number=?, aoc_expiry=?, insurance_expiry=?, safety_rating=?, safety_checked_on=?, fleet=?, notes=?, status=? WHERE id=?")
    .run(now(), f.name, f.country, f.base_airport, f.contact_name, f.contact_email, f.contact_phone, f.aoc_number, f.aoc_expiry, f.insurance_expiry, f.safety_rating, f.safety_checked_on, f.fleet, f.notes, String(status), id);
  logEvent(a.s.email, `operator.${status === cur.status ? "updated" : status}`, "operator", id, f.name ?? "");
  return json({ ok: true });
}
