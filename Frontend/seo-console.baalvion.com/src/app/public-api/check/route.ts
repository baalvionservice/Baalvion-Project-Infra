import type { NextRequest } from 'next/server';
import { publicService } from '@/lib/publicApi';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const refuse = (message: string, status: number) => Response.json({ success: false, error: { message } }, { status });

/** The address our own proxy saw. Earlier entries in the list are whatever the caller wrote. */
function visitorAddress(request: NextRequest) {
  const header = process.env.CLIENT_IP_HEADER ?? 'x-forwarded-for';
  return request.headers.get(header)?.split(',').pop()?.trim() || 'unknown';
}

export async function POST(request: NextRequest) {
  // A JSON body forces other websites through a preflight, which this route does not answer.
  if (!request.headers.get('content-type')?.startsWith('application/json')) return refuse('Send JSON.', 415);
  const body = await request.text();
  if (body.length > 2000) return refuse('The request is too large.', 413);
  try {
    const response = await publicService('/checks', { method: 'POST', body, visitor: visitorAddress(request) });
    return new Response(await response.text(), { status: response.status, headers: { 'content-type': 'application/json' } });
  } catch {
    return refuse('The free check is not available right now.', 502);
  }
}
