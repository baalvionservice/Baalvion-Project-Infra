import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Tells the page whether this browser holds a sign-in cookie at all. The cookies are HttpOnly, so the page cannot
 * look for itself. A visitor without them is simply signed out: the page then skips the session check, which would
 * otherwise come back "401 Unauthorized" on every page view and show up as an error in the browser console.
 * It only says yes or no. Whether the session is still valid is still decided by the sign-in service.
 */
export function GET(request: NextRequest) {
  const names = [
    process.env.NEXT_PUBLIC_ACCESS_COOKIE_NAME || 'access_token',
    process.env.NEXT_PUBLIC_REFRESH_COOKIE_NAME || 'baalvion_refresh',
  ];
  const hint = names.some((n) => !!request.cookies.get(n)?.value);
  return NextResponse.json({ hint }, { headers: { 'Cache-Control': 'no-store' } });
}
