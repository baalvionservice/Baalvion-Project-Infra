import type { NextRequest } from 'next/server';

// The public address of the read-only API. The service checks the key; this only passes it on.
const ORIGIN = process.env.SEO_SERVICE_ORIGIN ?? 'http://localhost:3124';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  // Every segment is re-encoded and dots are refused, so a path cannot climb out of the API.
  const parts = (await context.params).path.filter(Boolean);
  if (parts.some((p) => p === '.' || p === '..')) return Response.json({ success: false, error: { message: 'Invalid path.' } }, { status: 400 });
  const target = new URL(`/api/v1/${parts.map(encodeURIComponent).join('/')}${request.nextUrl.search}`, ORIGIN);
  try {
    const response = await fetch(target, { headers: { authorization: request.headers.get('authorization') ?? '' }, cache: 'no-store', redirect: 'manual' });
    return new Response(await response.text(), { status: response.status, headers: { 'content-type': 'application/json' } });
  } catch {
    return Response.json({ success: false, error: { message: 'The service is not reachable right now.' } }, { status: 502 });
  }
}
