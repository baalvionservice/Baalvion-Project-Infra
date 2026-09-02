import { NextResponse } from 'next/server';
import { directoryConfig } from '@/config/directory';

/**
 * Authenticated proxy to the directory API, for the few surfaces the BROWSER must reach:
 * claim submission, claim status, and the owner's own listing.
 *
 * Public directory pages never come through here — they are fetched server-side in RSC (see
 * lib/directory/api.ts). This exists only for actions a signed-in user performs, and it keeps
 * the same two properties that file relies on: the API origin stays out of the client bundle,
 * and there is no cross-origin surface to configure CORS for.
 *
 * NOTHING here is ever cached. These responses are per-user and often mutations; a shared
 * cache in front of them would serve one user's claim to another. `force-dynamic` plus
 * explicit no-store headers say so at both the framework and the CDN layer.
 */
export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Only the authenticated surfaces. An allow-list, so this cannot become a general-purpose
// open proxy to the whole directory API — including its admin routes.
const ALLOWED = [
  /^claims$/,
  /^claims\/mine$/,
  /^claims\/[0-9a-f-]{36}\/(verify|cancel)$/,
  /^claims\/[0-9a-f-]{36}\/verification\/(send|verify)$/,
  /^owned\/[0-9a-f-]{36}$/,
  // Owner image surfaces. The upload POST itself does NOT go through here — it is
  // multipart and would have to be buffered and re-encoded; the browser posts it to the
  // directory API directly. These are the JSON reads and the withdraw action.
  /^owned\/[0-9a-f-]{36}\/images$/,
  /^owned\/images\/[0-9a-f-]{36}$/,
];

const NO_STORE = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, private',
  Pragma: 'no-cache',
};

function isAllowed(path: string): boolean {
  return ALLOWED.some((pattern) => pattern.test(path));
}

async function forward(request: Request, path: string, method: string) {
  if (!isAllowed(path)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404, headers: NO_STORE });
  }

  // The caller's bearer token is passed through unchanged. This proxy never mints, upgrades
  // or inspects credentials — the directory service remains the only thing that decides who
  // the caller is and what they may do.
  const authorization = request.headers.get('authorization');
  if (!authorization) {
    return NextResponse.json(
      { error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue' } },
      { status: 401, headers: NO_STORE },
    );
  }

  const body = method === 'GET' ? undefined : await request.text();

  let upstream: Response;
  try {
    upstream = await fetch(`${directoryConfig.apiBaseUrl}/${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: authorization },
      body: body || undefined,
      cache: 'no-store',
    });
  } catch {
    return NextResponse.json(
      { error: { code: 'UPSTREAM_UNAVAILABLE', message: 'The directory service is unreachable' } },
      { status: 503, headers: NO_STORE },
    );
  }

  const payload = await upstream.json().catch(() => null);
  return NextResponse.json(payload, { status: upstream.status, headers: NO_STORE });
}

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return forward(request, (await params).path.join('/'), 'GET');
}
export async function POST(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return forward(request, (await params).path.join('/'), 'POST');
}
export async function PATCH(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return forward(request, (await params).path.join('/'), 'PATCH');
}
export async function DELETE(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return forward(request, (await params).path.join('/'), 'DELETE');
}
