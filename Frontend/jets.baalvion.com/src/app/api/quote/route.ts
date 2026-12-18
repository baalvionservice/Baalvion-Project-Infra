import { NextResponse } from "next/server";
import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import { getDb, now, newId, logEvent } from "@/lib/server/db";
import { getSession } from "@/lib/server/auth";
import { sendMail } from "@/lib/server/mail";
import { SITE_URL } from "@/lib/site";
import { brand } from "@/content";

export const runtime = "nodejs";

// Simple per-IP rate limit (in-memory, resets on restart).
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now(), list = (hits.get(ip) ?? []).filter(t => now - t < 600_000);
  list.push(now); hits.set(ip, list);
  return list.length > 5;
}
// At most 2 confirmation emails per address per hour, so the form cannot be used to mail strangers.
const sentTo = new Map<string, number[]>();
function confirmAllowed(email: string) {
  const k = email.toLowerCase(), t = Date.now(), list = (sentTo.get(k) ?? []).filter(x => t - x < 3_600_000);
  if (list.length >= 2) return false; list.push(t); sentTo.set(k, list); if (sentTo.size > 2000) sentTo.clear(); return true;
}
const s = (v: unknown, n = 500) => String(v ?? "").slice(0, n).trim();
const oneLine = (v: string) => v.replace(/[\r\n]+/g, " ");

type Leg = { from: string; to: string; date: string };
type Rec = { id: string; at: string; trip: string; legs: Leg[]; pax: string; category: string; name: string; phone: string; email: string; notes: string };

async function notify(rec: Rec) {
  const to = process.env.QUOTE_TO || "founder@baalvion.com";
  const host = process.env.SMTP_HOST;
  const route = rec.legs.map(l => `${l.from} -> ${l.to} on ${l.date}`).join("\n");
  const text = [
    `New charter request (${rec.trip})`, "", route, "",
    `Passengers: ${rec.pax}`, `Aircraft class: ${rec.category}`, "",
    `Name: ${rec.name}`, `Phone / WhatsApp: ${rec.phone}`, `Email: ${rec.email || "(not given)"}`, "",
    `Notes: ${rec.notes || "(none)"}`, "", `Request ID: ${rec.id}`, `Received: ${rec.at}`,
  ].join("\n");
  const subject = `Jets request: ${oneLine(rec.legs.map(l => `${l.from}-${l.to}`).join(", "))} (${rec.pax} pax)`;
  if (!host) { console.warn("[quote] SMTP_HOST not set: email to", to, "was NOT sent. Request saved to data/quote-requests.jsonl"); return false; }
  const tx = nodemailer.createTransport({ host, port: +(process.env.SMTP_PORT || 587), secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined });
  await tx.sendMail({ from: process.env.SMTP_FROM || `Baalvion Jets <${process.env.SMTP_USER || to}>`, to, replyTo: rec.email || undefined, subject, text });
  return true;
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (limited(ip)) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const b = await req.json().catch(() => null);
  if (!b || b.website) return NextResponse.json({ error: "Invalid" }, { status: 400 }); // honeypot
  const legs: Leg[] = Array.isArray(b.legs) ? b.legs.slice(0, 6).map((l: Record<string, unknown>) => ({ from: s(l.from, 8), to: s(l.to, 8), date: s(l.date, 12) })) : [];
  const rec: Rec = { id: newId("JQ"), at: new Date().toISOString(), trip: s(b.trip, 20), legs,
    pax: s(b.pax, 3), category: s(b.category, 60), name: s(b.name, 100), phone: s(b.phone, 30), email: s(b.email, 120), notes: s(b.notes, 1000) };
  if (!rec.name || !rec.phone || !legs.length || legs.some(l => !l.from || !l.to || !l.date))
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  const dir = path.join(process.cwd(), "data");
  await mkdir(dir, { recursive: true });
  await appendFile(path.join(dir, "quote-requests.jsonl"), JSON.stringify(rec) + "\n");
  // Also stored in the database so the admin dashboard and the member dashboard can show it.
  const sess = await getSession(req);
  getDb().prepare("INSERT INTO quotes (id, created_at, updated_at, member_id, email, name, phone, trip_type, legs, pax, category, notes, ip) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run(rec.id, now(), now(), sess?.id ?? null, (sess?.email ?? rec.email).toLowerCase(), rec.name, rec.phone, rec.trip, JSON.stringify(legs), Number(rec.pax) || null, rec.category, rec.notes, ip);
  logEvent(rec.email || "visitor", "quote.created", "quote", rec.id, legs.map(l => l.from + "-" + l.to).join(","));
  let emailed = false;
  try { emailed = await notify(rec); } catch (e) { console.error("[quote] email failed:", (e as Error).message); }
  if (rec.email && /^\S+@\S+\.\S+$/.test(rec.email) && confirmAllowed(rec.email)) {
    const route = rec.legs.map(l => `${l.from} to ${l.to} on ${l.date}`).join("\n");
    void sendMail(rec.email, `We received your flight request ${rec.id}`,
      `Hello ${rec.name},\n\nThank you for contacting ${brand.full}. We have your request:\n\n${route}\nPassengers: ${rec.pax || "not given"}\nRequest ID: ${rec.id}\n\nA broker will reply with options and all-in prices. If it is urgent, call or WhatsApp ${brand.phone}.\nYou can follow your request, offers and payments in your member area: ${SITE_URL}/dashboard\n\nIf you did not make this request, you can ignore this email.\n\n${brand.full}, a brand of ${brand.legal}`, process.env.QUOTE_TO?.split(",")[0]);
  }
  return NextResponse.json({ ok: true, id: rec.id, emailed });
}
