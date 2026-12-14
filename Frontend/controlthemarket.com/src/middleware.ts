import { NextResponse, type NextRequest } from 'next/server';

// creators., brands. and admin. are the same app: their home page is that portal.
// With CTM_PORTAL_SUBDOMAINS on, /creator, /brand and /admin move to those addresses.
const PORTALS: Record<string, string> = { creators: '/creator', brands: '/brand', admin: '/admin' };

export function middleware(req: NextRequest) {
  const host = (req.headers.get('host') || '').split(':')[0].toLowerCase();
  const sub = host.split('.')[0];
  const portal = PORTALS[sub];
  const { pathname, search } = req.nextUrl;

  const site = new URL(process.env.SITE_URL || 'https://controlthemarket.com');
  const domain = site.hostname;
  const split = process.env.CTM_PORTAL_SUBDOMAINS === 'true';
  const onSite = host === domain || host.endsWith(`.${domain}`);

  if (split && host === `www.${domain}`) return NextResponse.redirect(`${site.origin}${pathname}${search}`, 301);
  if (split && onSite) {
    // Temporary redirects: a browser must not remember them if the addresses change again.
    for (const [name, path] of Object.entries(PORTALS)) {
      if (pathname === path && host !== `${name}.${domain}`) return NextResponse.redirect(`${site.protocol}//${name}.${site.host}/${search}`, 307);
    }
  }

  if (portal && host.includes('.')) {
    if (pathname === '/') return NextResponse.rewrite(new URL(portal + search, req.url));
    if (pathname === '/robots.txt') return new NextResponse('User-agent: *\nDisallow: /\n', { headers: { 'content-type': 'text/plain' } });
    const res = NextResponse.next();
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return res;
  }
  return NextResponse.next();
}

export const config = { matcher: ['/((?!_next/|api/|auth-bff/|favicon.ico|icon.svg).*)'] };
