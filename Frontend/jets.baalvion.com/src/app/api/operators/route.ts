import { getDb, now, newId, logEvent } from "@/lib/server/db";
import { sendMail } from "@/lib/server/mail";
export const runtime = "nodejs";
const hits = new Map<string, number[]>();
const t = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
// Operators who want to work with Baalvion Jets leave their details here. We verify them before any listing.
export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  const list = (hits.get(ip) ?? []).filter(x => Date.now() - x < 600_000); list.push(Date.now()); hits.set(ip, list);
  if (list.length > 4) return Response.json({ error: "Too many requests" }, { status: 429 });
  const b = await req.json().catch(() => null);
  if (!b || b.website) return Response.json({ error: "Invalid" }, { status: 400 });
  const company = t(b.company, 120), contact = t(b.contact, 100), email = t(b.email, 120);
  if (!company || !contact || !/^\S+@\S+\.\S+$/.test(email)) return Response.json({ error: "Company, contact name and a valid email are required." }, { status: 400 });
  const id = newId("OP");
  getDb().prepare("INSERT INTO operator_leads (id, created_at, company, contact, email, phone, country, fleet) VALUES (?,?,?,?,?,?,?,?)")
    .run(id, now(), company, contact, email, t(b.phone, 30) || null, t(b.country, 60) || null, t(b.fleet, 800) || null);
  logEvent(email, "operator.enquiry", "operator", id, company);
  await sendMail(process.env.QUOTE_TO || "founder@baalvion.com", `Operator enquiry: ${company}`, `Company: ${company}\nContact: ${contact}\nEmail: ${email}\nPhone: ${t(b.phone, 30)}\nCountry: ${t(b.country, 60)}\nFleet: ${t(b.fleet, 800)}\nID: ${id}`, email);
  return Response.json({ ok: true, id });
}
