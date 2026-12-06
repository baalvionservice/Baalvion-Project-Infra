import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const service = () => (process.env.SALES_API_ORIGIN ?? 'http://localhost:3120').replace(/\/+$/, '');
const ACCEPTED = ['application/json', 'application/x-www-form-urlencoded'];
const LIMIT = 16_000;

const failed = (message: string, status: number) => NextResponse.json({ success: false, error: { message } }, { status });

type Context = { params: Promise<{ key: string }> };

/** Passes an enquiry to the sales service, which is not on the internet. */
async function forward(request: NextRequest, { params }: Context, init: RequestInit) {
  const { key } = await params;
  if (!/^[A-Za-z0-9._-]{40,90}$/.test(key)) return failed('This address is not in use.', 404);
  const visitor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  try {
    const answer = await fetch(`${service()}/public/enquiries/${key}`, {
      ...init,
      headers: { ...init.headers, 'X-Visitor-Address': visitor },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (answer.status === 429) return failed('Too many enquiries from here. Please try again later.', 429);
    if (answer.status === 404) return failed('This address is not in use.', 404);
    return NextResponse.json(await answer.json(), { status: answer.status });
  } catch {
    return failed('We could not take this just now. Please try again shortly.', 502);
  }
}

export function GET(request: NextRequest, context: Context) {
  return forward(request, context, {});
}

export async function POST(request: NextRequest, context: Context) {
  const type = request.headers.get('content-type') ?? '';
  if (!ACCEPTED.some((a) => type.startsWith(a))) return failed('Send JSON or an ordinary web form.', 415);
  const body = await request.text();
  if (body.length > LIMIT) return failed('That message is too long.', 413);
  return forward(request, context, { method: 'POST', headers: { 'Content-Type': type }, body });
}

export const dynamic = 'force-dynamic';
