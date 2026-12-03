/**
 * @fileOverview Starts payment of a quotation.
 *
 * POST /api/pay — validates the form, then asks the central payment-service to create the
 * order. Razorpay keys live in the admin console ("Integrations & Keys", site
 * baalvion-mining); this app never holds them. Only the public key id and order id go back
 * to the browser. Payment is confirmed by Razorpay's signed webhook to payment-service.
 */
import { randomUUID } from "crypto";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { sendLead } from "@/lib/leadNotify";
import { serverLogger } from "@/lib/server-logger";

export const runtime = "nodejs";

const SITE = process.env.PAYMENT_SITE_SLUG || "baalvion-mining";
const SERVICE = process.env.PAYMENT_SERVICE_URL || "http://app-payments:3015";
const UNAVAILABLE = "Online payment is not available right now. Please email trade@baalvion.com.";

const schema = z.object({
  quoteRef: z.string().trim().min(3, "Enter your quotation number").max(60).regex(/^[A-Za-z0-9/_.-]+$/, "Use letters, numbers, / _ . or -"),
  amount: z.number({ invalid_type_error: "Enter the amount" }).min(100, "Minimum is ₹100").max(500000, "For more than ₹5,00,000, pay by bank transfer").multipleOf(0.01),
  name: z.string().trim().min(2, "Enter your name").max(80),
  email: z.string().trim().email("Enter a valid email").max(120),
  phone: z.string().trim().min(7, "Enter your phone number").max(20).regex(/^[0-9+ ()-]+$/, "Enter a valid phone number"),
});

const fail = (status: number, error: string, extra: Record<string, unknown> = {}) =>
  Response.json({ success: false, error, ...extra }, { status });

export async function POST(req: Request): Promise<Response> {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`pay:${ip}`, { limit: 5, windowMs: 10 * 60 * 1000 }).success) {
    return fail(429, "Too many attempts. Please try again in a few minutes.");
  }

  const body: unknown = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return fail(400, "Please correct the highlighted fields.", { fieldErrors: parsed.error.flatten().fieldErrors });
  }
  const secret = process.env.INTERNAL_SERVICE_SECRET;
  if (!secret) {
    serverLogger.error("pay.not_configured", { reason: "internal secret missing" });
    return fail(503, UNAVAILABLE);
  }

  const { quoteRef, amount, name, email, phone } = parsed.data;
  try {
    const res = await fetch(`${SERVICE}/v1/gateway/payments?site=${encodeURIComponent(SITE)}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": randomUUID(),
        "x-internal-secret": secret,
        "x-internal-service": "mining-web",
      },
      body: JSON.stringify({
        provider: "razorpay",
        method: "CARD",
        amount: Math.round(amount * 100),
        currency: "INR",
        orderRef: quoteRef,
        metadata: { quoteRef, name, email, phone },
      }),
      signal: AbortSignal.timeout(15000),
    });
    const json = await res.json().catch(() => null);
    const params = (json?.data ?? json)?.clientParams;
    if (!res.ok || !params?.key || !params?.orderId) {
      serverLogger.error("pay.upstream_refused", { status: res.status });
      return fail(503, UNAVAILABLE);
    }
    // Tell the trade desk someone started a payment. A mail failure must not block it.
    await sendLead("mining-contact", [
      { k: "Name", v: name },
      { k: "Email", v: email },
      { k: "Phone", v: phone },
      { k: "Inquiry type", v: "Quotation payment started" },
      { k: "Quotation", v: quoteRef },
      { k: "Amount (INR)", v: amount.toFixed(2) },
      { k: "Razorpay order", v: params.orderId },
    ]);
    return Response.json({
      success: true,
      data: { key: params.key, orderId: params.orderId, amount: Number(params.amount), currency: params.currency },
    });
  } catch (error: unknown) {
    serverLogger.error("pay.request_failed", { error: error instanceof Error ? error.message : "Unknown error" });
    return fail(502, UNAVAILABLE);
  }
}
