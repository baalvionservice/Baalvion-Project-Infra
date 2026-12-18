import { getDb } from "@/lib/server/db";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  const today = new Date().toISOString().slice(0, 10);
  const legs = getDb().prepare("SELECT id, from_code, from_city, to_code, to_city, depart_date, aircraft, seats, note FROM empty_legs WHERE status = 'active' AND depart_date >= ? ORDER BY depart_date LIMIT 50").all(today);
  return Response.json({ legs }, { headers: { "cache-control": "no-store" } });
}
