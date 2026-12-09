/**
 * Reverse proxy for Global-Trade's Next.js API routes.
 * The backend is no longer embedded in the app — requests are forwarded to the
 * real Baalvion backend (trade-service / Baalvion OS). Configure via env.
 */
import { verifyIdentity, UnauthorizedError } from '@/server/http/identity';

const TARGET = process.env.GLOBAL_TRADE_API_URL || 'https://api.baalvion.com/api/v1/commerce/trade/v1';

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

/**
 * Forward a request to the backend. Anonymous and forged callers are rejected here, before
 * anything leaves the app (CR-11), so no route that proxies can forget the check.
 */
export async function proxyToBackend(req: Request, entity: string, id?: string): Promise<Response> {
  try {
    verifyIdentity(req);
  } catch (e) {
    const msg = e instanceof UnauthorizedError ? e.message : 'Authentication required.';
    return json(401, { success: false, error: msg });
  }

  const incoming = new URL(req.url);
  const target =
    `${TARGET}/${encodeURIComponent(entity)}` +
    (id ? `/${encodeURIComponent(id)}` : '') +
    incoming.search;

  const headers: Record<string, string> = {};
  const ct = req.headers.get('content-type');
  if (ct) headers['content-type'] = ct;
  // M-6/CR-11: do NOT forward the client's raw Authorization header. Forward the
  // verified gateway identity envelope so the backend can attribute the request.
  const envelope = req.headers.get('x-identity-envelope');
  const signature = req.headers.get('x-identity-signature');
  if (envelope && signature) {
    headers['x-identity-envelope'] = envelope;
    headers['x-identity-signature'] = signature;
  }

  const init: RequestInit = { method: req.method, headers };
  if (!['GET', 'HEAD'].includes(req.method)) init.body = await req.text();

  try {
    const res = await fetch(target, init);
    const text = await res.text();
    return new Response(text, {
      status: res.status,
      headers: { 'content-type': res.headers.get('content-type') || 'application/json' },
    });
  } catch {
    // The cause (DNS, TLS, refused connection) stays in the server logs, not the response.
    return json(502, { success: false, error: 'Upstream backend unavailable' });
  }
}
