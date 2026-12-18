import { getDb } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { actingMember } from "@/lib/server/delegates";
import { readItinerary } from "@/lib/server/itinerary";
export const runtime = "nodejs";
// The published trip itinerary of one of the client's own requests (approved members only).
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await actingMember(req); if (a instanceof Response) return a;
  if (a.m.status !== "active") return json({ error: "Your membership is still under review." }, 403);
  const { id } = await params;
  const q = getDb().prepare("SELECT id FROM quotes WHERE id = ? AND (member_id = ? OR email = ?)").get(id, a.s.id, a.s.email);
  if (!q) return json({ error: "Request not found." }, 404);
  const it = readItinerary(id);
  if (!it || !it.published) return json({ itinerary: null });
  return json({ itinerary: it });
}
