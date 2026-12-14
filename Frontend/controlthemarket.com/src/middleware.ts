import { NextResponse, type NextRequest } from 'next/server';

// creators., brands. and admin. are the same app: their home page is that portal.
const PORTALS: Record<string, string> = { creators: '/creator', brands: '/brand', admin: '/admin' };

export function middleware(req: NextRequest) {
  const host = (req.headers.get('host') || '').split(':')[0].toLowerCase();
  const sub = host.split('.')[0];
  const portal = PORTALS[sub];
  const { pathname, search } = req.nextUrl;

  if (portal && host.includes('.')) {
    if (pathname === '/') return NextResponse.rewrite(new URL(portal + search, req.url));
    if (pathname === '/robots.txt') return new NextResponse('User-agent: *\nDisallow: /\n', { headers: { 'content-type': 'text/plain' } });
    const res = NextResponse.next();
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return res;
  }

  const domain = new URL(process.env.SITE_URL || 'https://controlthemarket.com').hostname;
  if (process.env.CTM_PORTAL_SUBDOMAINS === 'true' && (host === domain || host === `www.${domain}`)) {
    for (const [name, path] of Object.entries(PORTALS)) {
      if (pathname === path) return NextResponse.redirect(`https://${name}.${domain}/${search}`, 301);
    }
    if (host.startsWith('www.')) return NextResponse.redirect(`https://${domain}${pathname}${search}`, 301);
  }
  return NextResponse.next();
}

export const config = { matcher: ['/((?!_next/|api/|auth-bff/|favicon.ico|icon.svg).*)'] };
