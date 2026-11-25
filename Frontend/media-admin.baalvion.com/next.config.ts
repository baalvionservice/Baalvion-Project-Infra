import path from 'node:path';
import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';

// Local services by default, so a developer machine can never reach production by accident.
const authTarget = process.env.AUTH_PROXY_TARGET || 'http://localhost:3001/v1/auth';
const brandTarget = process.env.BRAND_API_URL || 'http://localhost:3006';

const headers = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "img-src 'self' data:",
      `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
      "style-src 'self' 'unsafe-inline'",
      `connect-src 'self'${isDev ? ' ws://localhost:*' : ''}`,
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join('; '),
  },
];

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../../'),
  async rewrites() {
    return [
      { source: '/auth-bff/:path*', destination: `${authTarget}/:path*` },
      { source: '/brand-bff/:path*', destination: `${brandTarget}/api/v1/:path*` },
    ];
  },
  async headers() {
    return [{ source: '/:path*', headers }];
  },
};

export default nextConfig;
