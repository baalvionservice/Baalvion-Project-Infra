import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline' https://www.googletagmanager.com${isDev ? " 'unsafe-eval'" : ''}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https://www.google-analytics.com https://*.google-analytics.com https://www.googletagmanager.com",
      "font-src 'self' data:",
      `connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com${isDev ? ' ws://localhost:*' : ''}`,
      "frame-ancestors 'none'",
      "form-action 'self'",
      "base-uri 'self'",
      "object-src 'none'",
    ].join('; '),
  },
];

// Everything behind a sign-in, and every address meant for another program, stays out of search.
const PRIVATE = '/:section(w|office|login|accounts|join|sales|enquire|hooks|auth-bff|book-bff|brand-bff|analytics-config)/:path*';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  ...(process.env.BUILD_STANDALONE === '1' ? { output: 'standalone' as const } : {}),
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: PRIVATE, headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/:section(login|accounts|join|book-bff|analytics-config)', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ];
  },
  // Old and mistyped addresses go to the page they meant. These are permanent redirects.
  async redirects() {
    return [
      { source: '/index', destination: '/', permanent: true },
      { source: '/home', destination: '/', permanent: true },
      { source: '/book', destination: '/#book', permanent: true },
      { source: '/booking', destination: '/#book', permanent: true },
      { source: '/contact-us', destination: '/contact', permanent: true },
      { source: '/privacy-policy', destination: '/privacy', permanent: true },
      { source: '/signin', destination: '/accounts', permanent: true },
    ];
  },
};

export default nextConfig;
