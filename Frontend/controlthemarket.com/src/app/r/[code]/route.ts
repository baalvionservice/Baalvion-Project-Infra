import { NextResponse, type NextRequest } from 'next/server';

// A creator's invite link. A real code is remembered for 30 days; the creator who signs up later is credited to it.
// Everyone is sent to the page for creators either way, so a wrong link never shows an error.
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const res = new NextResponse(null, { status: 302, headers: { Location: '/for-creators', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
  if (!/^[a-z0-9]{3,30}$/i.test(code)) return res;
  try {
    const api = await fetch(`${process.env.CTM_API_URL || 'http://127.0.0.1:3120'}/v1/public/creator-referrals/${code}/visit`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(4000),
    });
    if (!api.ok || !(await api.json()).valid) return res;
  } catch {
    return res;
  }
  const site = new URL(process.env.SITE_URL || 'http://localhost:3130');
  const host = (req.headers.get('host') || '').split(':')[0].toLowerCase();
  // One cookie for the whole domain, so the creators. portal can read it after sign-up.
  const shared = site.hostname.includes('.') && (host === site.hostname || host.endsWith(`.${site.hostname}`));
  res.cookies.set({
    name: 'ctm_cref', value: code.toLowerCase(), maxAge: 30 * 86_400, path: '/', sameSite: 'lax', secure: site.protocol === 'https:',
    ...(shared ? { domain: `.${site.hostname}` } : {}),
  });
  return res;
}
