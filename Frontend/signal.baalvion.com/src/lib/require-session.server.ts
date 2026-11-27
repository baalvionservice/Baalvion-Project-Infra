import { NextRequest, NextResponse } from "next/server";

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || "https://auth-api.baalvion.com";

/**
 * For routes that spend the site's own news key: only signed-in visitors may use them,
 * otherwise anyone gets the API without an account or a daily limit.
 * Returns the response to send when the caller is not signed in, or null.
 */
export async function requireSession(request: NextRequest): Promise<NextResponse | null> {
  const authorization = request.headers.get("authorization");
  if (authorization) {
    const me = await fetch(`${AUTH_SERVICE_URL}/v1/auth/me`, { headers: { authorization }, cache: "no-store" });
    if (me.ok) return null;
  }
  return NextResponse.json({ success: false, error: { message: "Sign in to use this." } }, { status: 401 });
}
