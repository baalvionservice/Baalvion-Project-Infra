import { NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';

export const dynamic = 'force-dynamic';

// Cloudflare resolves the visitor's location at the edge, so the country and (for most
// countries, including every Indian state) the sub-national region come from the request
// itself rather than a third-party lookup. Outside Workers there is no `cf` object; when the
// app is self-hosted behind the Cloudflare proxy, the same data arrives as request headers if
// the zone's "Add visitor location headers" managed transform is on. Otherwise those fields
// come back null (country still comes from cf-ipcountry).
export async function GET(req: Request) {
  let cf: Record<string, unknown> | undefined;
  try {
    cf = (getCloudflareContext().cf as Record<string, unknown> | undefined) ?? undefined;
  } catch {
    cf = undefined;
  }
  const str = (v: unknown) => (typeof v === 'string' && v ? v : null);
  // Cloudflare percent-encodes non-ASCII header values (e.g. city names).
  const hdr = (name: string) => {
    const v = req.headers.get(name);
    if (!v) return null;
    try {
      return decodeURIComponent(v);
    } catch {
      return v;
    }
  };

  return NextResponse.json(
    {
      ip: req.headers.get('cf-connecting-ip'),
      countryCode: str(cf?.country) ?? req.headers.get('cf-ipcountry'),
      state: str(cf?.region) ?? hdr('cf-region'),
      stateCode: str(cf?.regionCode) ?? hdr('cf-region-code'),
      city: str(cf?.city) ?? hdr('cf-ipcity'),
      timezone: str(cf?.timezone) ?? hdr('cf-timezone'),
      isp: str(cf?.asOrganization),
      latitude: str(cf?.latitude) ?? hdr('cf-iplatitude'),
      longitude: str(cf?.longitude) ?? hdr('cf-iplongitude'),
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
