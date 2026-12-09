import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';
// The central support desk's widget address, fixed when built. Its host must be allowed below.
const support = process.env.NEXT_PUBLIC_SUPPORT_WIDGET_URL ? new URL(process.env.NEXT_PUBLIC_SUPPORT_WIDGET_URL).origin : '';
// Set only when the console is served under a path. Fixed when built.
const basePath = process.env.ADMIN_BASE_PATH ?? '';

const PUBLIC_PATHS = ['/', '/help', '/help/:slug', '/welcome', '/features', '/pricing', '/about', '/contact', '/check', '/how-we-score', '/tools/ai-crawlers', '/tools/local-business-schema'];

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  // A private working tool: nothing in it belongs in a search index.
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}${support ? ` ${support}` : ''}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self' data:",
      `connect-src 'self'${isDev ? ' ws://localhost:*' : ''}${support ? ` ${support}` : ''}`,
      "frame-ancestors 'none'",
      "form-action 'self'",
      "base-uri 'self'",
      "object-src 'none'",
    ].join('; '),
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  ...(basePath ? { basePath } : {}),
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  ...(process.env.BUILD_STANDALONE === '1' ? { output: 'standalone' as const } : {}),
  // A visitor with no sign-in marker sees the home page at the front door; people who have signed in
  // before keep landing on their console.
  async rewrites() {
    return { beforeFiles: [{ source: '/', missing: [{ type: 'cookie' as const, key: 'bv_seo_console_seen' }], destination: '/welcome' }], afterFiles: [], fallback: [] };
  },
  async headers() {
    // At public launch these pages may be found in search; everything else stays out of it.
    const findable = process.env.NEXT_PUBLIC_PUBLIC_SITE === 'true';
    const open = securityHeaders.filter((h) => h.key !== 'X-Robots-Tag');
    // Only the plan page may load the payment providers. It is reached by a full page load.
    const paying: Record<string, string> = {
      'script-src': 'https://checkout.razorpay.com https://sdk.cashfree.com',
      'connect-src': 'https://*.razorpay.com https://*.cashfree.com',
      'frame-src': 'https://*.razorpay.com https://*.cashfree.com',
      'form-action': ['https://secure.payu.in https://test.payu.in https://*.cashfree.com',
        process.env.NEXT_PUBLIC_PAYU_ACTION_URL ? new URL(process.env.NEXT_PUBLIC_PAYU_ACTION_URL).origin : ''].join(' ').trim(),
      'img-src': 'https://*.razorpay.com',
    };
    const billing = securityHeaders.map((h) => {
      if (h.key === 'Permissions-Policy') return { ...h, value: 'camera=(), microphone=(), geolocation=()' };
      if (h.key !== 'Content-Security-Policy') return h;
      const parts = h.value.split('; ').map((part) => { const extra = paying[part.split(' ')[0]!]; return extra ? `${part} ${extra}` : part; });
      return { ...h, value: [...parts, `frame-src 'self' ${paying['frame-src']}`].join('; ') };
    });
    // The free-check form is made to sit inside a customer's own website, so it alone may be framed.
    const framed = securityHeaders
      .filter((h) => h.key !== 'X-Frame-Options')
      .map((h) => (h.key === 'Content-Security-Policy' ? { ...h, value: h.value.replace("frame-ancestors 'none'", 'frame-ancestors https: http://localhost:*') } : h));
    return [
      { source: '/((?!embed/|billing).*)', headers: securityHeaders },
      { source: '/billing', headers: billing },
      { source: '/embed/:key', headers: framed },
      // Listed last, so these answers replace the ones above for the same page.
      ...(findable ? PUBLIC_PATHS.map((source) => ({ source, headers: [...open, { key: 'X-Robots-Tag', value: 'index, follow' }] })) : []),
    ];
  },
};

export default nextConfig;
