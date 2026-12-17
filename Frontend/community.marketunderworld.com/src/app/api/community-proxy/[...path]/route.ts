import { NextRequest, NextResponse } from 'next/server';

// Same-origin bridge to community-service. This app's auth is cookie-only (no JWT ever
// reaches browser JS — see lib/auth/gateway-session.ts) but community-service's authMiddleware
// expects a Bearer RS256 token, so this route reads the same httpOnly access_token cookie
// oauth-bridge/route.ts uses and forwards it as Bearer — the ONE place that translation
// happens, so every client component just calls same-origin /api/community-proxy/* with
// ordinary same-origin fetch (cookie sent automatically), same shape whether or not the
// caller is signed in (public reads work with no cookie at all).
const COMMUNITY_API_BASE = process.env.COMMUNITY_UPSTREAM_URL ?? '';

async function proxy(request: NextRequest, path: string[]) {
  // Optional: serve the channel marketplace from another community-service (used to test it locally).
  const isChannelMarket = path[0] === 'channel-market' || path[1] === 'channel-market';
  const base = (isChannelMarket && process.env.CHANNEL_MARKET_UPSTREAM_URL) || COMMUNITY_API_BASE;
  const target = new URL(`${base}/${path.join('/')}`);
  request.nextUrl.searchParams.forEach((v, k) => target.searchParams.set(k, v));

  const headers = new Headers();
  headers.set('content-type', 'application/json');
  const accessToken = request.cookies.get('access_token')?.value;
  if (accessToken) headers.set('authorization', `Bearer ${accessToken}`);
  // The edge only lets admin API calls through when they come from this site's own server: it checks this key
  // and strips it. The service still requires a signed-in staff member, so the key alone grants nothing.
  if (path[0] === 'admin' && process.env.COMMUNITY_ADMIN_EDGE_KEY) {
    headers.set('x-edge-key', process.env.COMMUNITY_ADMIN_EDGE_KEY);
  }

  const hasBody = !['GET', 'HEAD'].includes(request.method);
  const upstream = await fetch(target.toString(), {
    method: request.method,
    headers,
    body: hasBody ? await request.text() : undefined,
  });

  // KYC documents come back as binary (images/PDF); reading them as text would corrupt the bytes.
  const contentType = upstream.headers.get('content-type') ?? 'application/json';
  if (/^(image\/|application\/pdf)/i.test(contentType)) {
    return new NextResponse(await upstream.arrayBuffer(), {
      status: upstream.status,
      headers: { 'content-type': contentType, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
    });
  }
  const body = await upstream.text();
  return new NextResponse(body || null, {
    status: upstream.status,
    headers: { 'content-type': contentType },
  });
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxy(request, (await params).path);
}
export async function POST(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxy(request, (await params).path);
}
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxy(request, (await params).path);
}
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxy(request, (await params).path);
}
export async function PUT(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxy(request, (await params).path);
}
