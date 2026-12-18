import { getDb, logEvent } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { requireStaff } from "@/lib/server/staff";
import { cleanLegs, readItinerary, saveItinerary } from "@/lib/server/itinerary";
import { sendClientMail } from "@/lib/server/prefs";
import { SITE_URL } from "@/lib/site";
export const runtime = "nodejs";
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await requireStaff(req, "requests.read"); if (a instanceof Response) return a;
  const { id } = await params;
  return json({ itinerary: readItinerary(id) });
}
// Staff write the itinerary. The client sees it only once it is published, and is emailed (without the details).
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await requireStaff(req, "itinerary.write"); if (a instanceof Response) return a;
  const { id } = await params; const b = await req.json().catch(() => ({}));
  const db = getDb(); const q = db.prepare("SELECT email, name, status FROM quotes WHERE id = ?").get(id) as { email: string; name: string; status: string } | undefined;
  if (!q) return json({ error: "Request not found." }, 404);
  const legs = cleanLegs(b.legs); if (typeof legs === "string") return json({ error: legs }, 400);
  const publish = b.published === true;
  if (publish && !["accepted", "paid", "completed"].includes(q.status) && !db.prepare("SELECT 1 FROM offers WHERE quote_id = ? AND status = 'accepted'").get(id)) return json({ error: "Publish the itinerary after the client accepts an offer." }, 409);
  const before = readItinerary(id);
  saveItinerary(id, legs, publish, a.s.email);
  logEvent(a.s.email, publish ? "itinerary.published" : "itinerary.saved", "quote", id);
  let emailed = false;
  if (publish && q.email && (!before?.published || JSON.stringify(before.legs) !== JSON.stringify(legs)))
    emailed = await sendClientMail(q.email, "trips", `Your trip details for request ${id} are ready`, `Hello ${q.name},\n\nYour trip itinerary for request ${id} has been ${before?.published ? "updated" : "published"}.\nSign in to see the flight times, aircraft and contacts:\n${SITE_URL}/dashboard#requests/${id}\n\nBaalvion Jets`);
  return json({ ok: true, emailed });
}
