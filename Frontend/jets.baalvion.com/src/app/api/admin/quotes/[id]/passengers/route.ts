import { getDb, logEvent } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { requireStaff } from "@/lib/server/staff";
export const runtime = "nodejs";
// Passenger details are read on demand, one request at a time, and the read is logged.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await requireStaff(req, "passengers.read"); if (a instanceof Response) return a;
  const { id } = await params;
  const rows = getDb().prepare("SELECT id, full_name, nationality, dob, passport_no, passport_expiry FROM passengers WHERE quote_id = ? ORDER BY created_at").all(id);
  logEvent(a.s.email, "passengers.viewed", "quote", id);
  return json({ passengers: rows });
}
