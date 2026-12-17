import type { NextConfig } from 'next';
import path from 'node:path';

const dev = process.env.NODE_ENV !== 'production';
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://www.googletagmanager.com${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://*.google-analytics.com https://*.googletagmanager.com",
  "media-src 'self' blob:",
  `connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com${dev ? ' ws:' : ''}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const config: NextConfig = {
  poweredByHeader: false,
  // Self-contained server for the container image. Off elsewhere: it needs symlinks, which Windows refuses.
  output: process.env.CTM_STANDALONE === 'true' ? 'standalone' : undefined,
  outputFileTracingRoot: path.join(__dirname, '../..'),
  async rewrites() {
    return [
      // The public developer API lives at /api/v1/..., a shorter address than the portal's own.
      { source: '/api/v1/:path*', destination: `${process.env.CTM_API_URL || 'http://127.0.0.1:3120'}/v1/api/:path*` },
      { source: '/api/:path*', destination: `${process.env.CTM_API_URL || 'http://127.0.0.1:3120'}/v1/:path*` },
    ];
  },
  // The names payment providers and people look for first.
  async redirects() {
    return [
      // The audience pages were first published under /for/.
      { source: '/for/:kind', destination: '/:kind', statusCode: 301 },
      { source: '/terms', destination: '/policies/terms', permanent: true },
      { source: '/privacy', destination: '/policies/privacy', permanent: true },
      { source: '/refund-policy', destination: '/policies/disputes-and-refunds', permanent: true },
      { source: '/refunds', destination: '/policies/disputes-and-refunds', permanent: true },
    ];
  },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: csp },
        { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    }];
  },
};
export default config;
