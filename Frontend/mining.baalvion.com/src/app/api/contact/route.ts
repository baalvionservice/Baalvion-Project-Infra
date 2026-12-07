/**
 * @fileOverview Route handler for contact form submissions.
 *
 * POST /api/contact
 *   - Validates the body against `contactSchema`.
 *   - Rate limits per client IP (sliding window).
 *   - Honeypot trap: silently succeeds for bot submissions.
 *   - Notifies the trade desk; answers 502 if the email service does not accept it.
 *   - Returns a consistent { success, ... } envelope; never leaks internals.
 */

import { contactSchema } from "@/lib/validation/forms";
import { rateLimit } from "@/lib/rate-limit";
import { sendLead } from "@/lib/leadNotify";
import { serverLogger } from "@/lib/server-logger";

export const runtime = "nodejs";

const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const GENERIC_ERROR =
  "Something went wrong. Please try again or email support@baalvion.com.";

function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "unknown";
}

export async function POST(req: Request): Promise<Response> {
  try {
    const ip = getClientIp(req);

    const limit = rateLimit(`contact:${ip}`, {
      limit: RATE_LIMIT,
      windowMs: RATE_WINDOW_MS,
    });
    if (!limit.success) {
      const retryAfterSec = Math.ceil(limit.retryAfterMs / 1000);
      serverLogger.warn("contact.rate_limited", { ip, retryAfterSec });
      return Response.json(
        { success: false, error: "Too many requests, please try again later." },
        { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return Response.json(
        { success: false, error: "Invalid request body." },
        { status: 400 }
      );
    }

    const parsed = contactSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        {
          success: false,
          error: "Please correct the highlighted fields.",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // Honeypot: a filled hidden field means a bot. Pretend success, do nothing.
    if (data.company_website) {
      serverLogger.warn("contact.honeypot_triggered", { ip });
      return Response.json({
        success: true,
        message: "Your inquiry has been received.",
      });
    }

    // Notify the trade desk. This is the only delivery of the enquiry.
    const emailResult = await sendLead(
      "mining-contact",
      [
        { k: "Name", v: `${data.firstName} ${data.lastName}` },
        { k: "Email", v: data.email },
        { k: "Inquiry type", v: data.inquiryType },
        { k: "Source", v: data.source ?? "unknown" },
      ],
      data.message
    );

    // Redacted summary only — never log the full message body at info level.
    serverLogger.info("contact.submission_received", {
      inquiryType: data.inquiryType,
      emailDomain: data.email.split("@")[1] ?? "unknown",
      messageLength: data.message.length,
      source: data.source ?? "unknown",
      emailDelivered: emailResult.success,
    });

    // The email service stores and retries what it accepts. If it did not accept this one,
    // nothing is saved anywhere, so the visitor must be told instead of shown success.
    if (!emailResult.success) {
      return Response.json(
        { success: false, error: "We could not send your enquiry. Please email support@baalvion.com or call +91 89512 84770." },
        { status: 502 }
      );
    }

    return Response.json({
      success: true,
      message: "Your inquiry has been received. We will be in touch.",
    });
  } catch (error: unknown) {
    serverLogger.error("contact.unhandled_error", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return Response.json(
      { success: false, error: GENERIC_ERROR },
      { status: 500 }
    );
  }
}
