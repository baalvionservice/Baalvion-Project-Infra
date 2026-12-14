import { NextResponse, type NextRequest } from 'next/server';

// Passes sign-in calls to Baalvion's central login service, so there is one issuer of accounts.
// The service sets its cookie for baalvion.com, which a browser would refuse here, so the Domain
// is replaced with this site's own. One sign-in then covers creators., brands. and admin. too.
const TARGET = () => process.env.AUTH_PROXY_TARGET || 'http://127.0.0.1:3101/v1/auth';
const ALLOWED = new Set(['register', 'login', 'logout', 'refresh', 'forgot-password', 'reset-password', 'verify-email', 'resend-verification', 'mfa/challenge', 'mfa/enable', 'mfa/verify']);

export async function POST(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join('/');
  if (!ALLOWED.has(path)) return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Not found' } }, { status: 404 });
  // A page on another site must not be able to sign a visitor in or out.
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== req.headers.get('host')) {
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'Wrong origin' } }, { status: 403 });
  }
  const headers = new Headers();
  for (const name of ['content-type', 'cookie', 'authorization', 'user-agent', 'x-forwarded-for']) {
    const value = req.headers.get(name);
    if (value) headers.set(name, value);
  }
  // The login service picks the website for verification and reset emails from this.
  headers.set('origin', new URL(process.env.SITE_URL || 'https://controlthemarket.com').origin);
  let upstream: Response;
  try {
    upstream = await fetch(`${TARGET()}/${path}`, { method: 'POST', headers, body: await req.text(), cache: 'no-store' });
  } catch {
    return NextResponse.json({ error: { code: 'UNAVAILABLE', message: 'Sign-in is unavailable right now' } }, { status: 503 });
  }
  const res = new NextResponse(await upstream.arrayBuffer(), { status: upstream.status });
  res.headers.set('content-type', upstream.headers.get('content-type') || 'application/json');
  res.headers.set('cache-control', 'no-store');
  // A dot-less name such as "localhost" cannot be shared between subdomains.
  const site = new URL(process.env.SITE_URL || 'https://controlthemarket.com').hostname;
  const host = (req.headers.get('host') || '').split(':')[0].toLowerCase();
  const shared = site.includes('.') && (host === site || host.endsWith(`.${site}`));
  for (const cookie of upstream.headers.getSetCookie()) {
    const own = cookie.replace(/;\s*Domain=[^;]+/i, '');
    if (!shared) { res.headers.append('set-cookie', own); continue; }
    // Also remove a cookie of the same name left on this address alone, which would win over the shared one.
    const path = own.match(/;\s*Path=[^;]+/i)?.[0] ?? '; Path=/';
    res.headers.append('set-cookie', `${own.split('=')[0]}=; Max-Age=0${path}; Secure`);
    res.headers.append('set-cookie', `${own}; Domain=${site}`);
  }
  return res;
}
