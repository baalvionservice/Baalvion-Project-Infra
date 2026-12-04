import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Read per request, so one build runs anywhere.
const service = () => (process.env.SALES_API_ORIGIN ?? 'http://localhost:3120').replace(/\/+$/, '');

const failed = (message: string, status: number) => NextResponse.json({ success: false, error: { message } }, { status });

/** Passes a booking request from the home page to the sales service, which is not on the internet. */
export async function POST(request: NextRequest) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) return failed('Send the form again.', 415);
  const body = await request.text();
  if (body.length > 8000) return failed('That message is too long.', 413);
  // The web server in front writes this header itself, so a visitor cannot choose it.
  const visitor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  try {
    const answer = await fetch(`${service()}/public/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Visitor-Address': visitor },
      body,
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (answer.status === 429) return failed('Too many requests from here. Please try again in an hour.', 429);
    const payload = await answer.json();
    return NextResponse.json(payload, { status: answer.status });
  } catch {
    return failed('We could not take your request just now. Please try again shortly.', 502);
  }
}

export const dynamic = 'force-dynamic';
