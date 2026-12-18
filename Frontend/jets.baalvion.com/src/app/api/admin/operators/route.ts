import { getDb, now, newId, logEvent } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { requireStaff } from "@/lib/server/staff";
import { fields, STATUSES } from "@/lib/server/operators";
export const runtime = "nodejs";
// The operator register: who we fly with, their licence (AOC) and insurance dates, and the safety review we did.
// Everything here is entered by staff from documents they have seen; nothing is filled in automatically.
export async function GET(req: Request) {
  const a = await requireStaff(req, "requests.read"); if (a instanceof Response) return a;
  return json({ operators: getDb().prepare("SELECT * FROM operators ORDER BY name").all() });
}
export async function POST(req: Request) {
  const a = await requireStaff(req, "operators.write"); if (a instanceof Response) return a;
  const b = await req.json().catch(() => ({})); const f = fields(b); const status = STATUSES.includes(b.status) ? b.status : "prospect";
  if (!f.name) return json({ error: "The operator name is required." }, 400);
  if (status === "verified" && (!f.aoc_number || !f.aoc_expiry || !f.insurance_expiry)) return json({ error: "To mark an operator verified, enter the AOC number, the AOC expiry and the insurance expiry from the documents you have seen." }, 400);
  const id = newId("OP");
  getDb().prepare("INSERT INTO operators (id, created_at, updated_at, name, country, base_airport, contact_name, contact_email, contact_phone, aoc_number, aoc_expiry, insurance_expiry, safety_rating, safety_checked_on, fleet, notes, status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run(id, now(), now(), f.name, f.country, f.base_airport, f.contact_name, f.contact_email, f.contact_phone, f.aoc_number, f.aoc_expiry, f.insurance_expiry, f.safety_rating, f.safety_checked_on, f.fleet, f.notes, status);
  logEvent(a.s.email, "operator.added", "operator", id, f.name ?? "");
  return json({ ok: true, id });
}
