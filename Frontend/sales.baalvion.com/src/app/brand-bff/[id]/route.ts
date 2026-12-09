import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const service = () => (process.env.SALES_API_ORIGIN ?? 'http://localhost:3120').replace(/\/+$/, '');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Gives a business's sign-in page its name. The sales service is not on the internet, so this passes the question on. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const none = NextResponse.json({ success: true, data: { name: null } });
  if (!UUID.test(id)) return none;
  const visitor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  try {
    const answer = await fetch(`${service()}/public/brand/${id}`, { headers: { 'X-Visitor-Address': visitor }, cache: 'no-store', signal: AbortSignal.timeout(8000) });
    // An unknown business is the same quiet answer as a bad link, so a wrong link does not look like a fault.
    return answer.status === 404 ? none : NextResponse.json(await answer.json(), { status: answer.status });
  } catch {
    return NextResponse.json({ success: false }, { status: 502 });
  }
}

export const dynamic = 'force-dynamic';
