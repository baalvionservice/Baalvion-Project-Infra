import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';

// Generated media is served from short-lived signed URLs: the ai-service file route in
// development, S3-compatible storage in production. MEDIA_ORIGINS lists the latter.
const media = (process.env.MEDIA_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean).join(' ');

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      // Razorpay Checkout is a script plus an iframe on its own origins. 'wasm-unsafe-eval' allows
      // WebAssembly only (the 3D viewer's mesh decoder), not eval of JavaScript.
      `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://checkout.razorpay.com https://static.cloudflareinsights.com${isDev ? " 'unsafe-eval'" : ''}`,
      "style-src 'self' 'unsafe-inline'",
      `img-src 'self' data: blob: ${media}${isDev ? ' http://localhost:*' : ''}`,
      `media-src 'self' blob: ${media}${isDev ? ' http://localhost:*' : ''}`,
      "font-src 'self' data:",
      `connect-src 'self' blob: https://lumberjack.razorpay.com https://cloudflareinsights.com ${media}${isDev ? ' ws://localhost:* http://localhost:*' : ''}`,
      'frame-src https://api.razorpay.com https://checkout.razorpay.com',
      "frame-ancestors 'none'",
      "form-action 'self'",
      "base-uri 'self'",
      "object-src 'none'",
    ].join('; '),
  },
];

const origin = process.env.SITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? '';
if (!isDev && process.env.ALLOW_LOCALHOST_ORIGIN !== '1' && (!origin || /^https?:\/\/(localhost|127\.0\.0\.1)/.test(origin))) {
  throw new Error(`Refusing to build: SITE_URL is ${origin ? `"${origin}"` : 'unset'}. Canonical URLs are baked at build time. Set SITE_URL=https://ai.baalvion.com, or ALLOW_LOCALHOST_ORIGIN=1 for a local production build.`);
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  ...(process.env.BUILD_STANDALONE === '1' ? { output: 'standalone' as const } : {}),
  // While our developer API is closed the client libraries are not downloadable either.
  async rewrites() {
    return process.env.NEXT_PUBLIC_DEVELOPER_API_OPEN === 'true' ? [] : { beforeFiles: [{ source: '/sdk/:path*', destination: '/sdk-closed' }], afterFiles: [], fallback: [] };
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
