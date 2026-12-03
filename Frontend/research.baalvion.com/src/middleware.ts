import { NextResponse, type NextRequest } from 'next/server';
import { contentSecurityPolicy } from '@/lib/csp';

/** Every page gets a fresh nonce. Next reads it from the request's CSP header and puts it on its own scripts; no other inline script can run. */
export function middleware(request: NextRequest) {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  const csp = contentSecurityPolicy(nonce, process.env.NODE_ENV !== 'production');
  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('content-security-policy', csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  // Pages only. The proxied APIs and static files keep the fixed policy from next.config.ts.
  matcher: ['/((?!api/|auth-bff/|_next/static|_next/image|favicon\\.ico).*)'],
};
