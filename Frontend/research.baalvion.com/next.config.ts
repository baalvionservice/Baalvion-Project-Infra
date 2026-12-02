import path from 'node:path';
import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';

// Local service by default, so a developer machine can never reach production by accident.
const brandTarget = process.env.BRAND_API_URL || 'http://localhost:3006';
const authTarget = process.env.AUTH_PROXY_TARGET || 'http://localhost:3001/v1/auth';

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
      "img-src 'self' data: https://i.ytimg.com",
      `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
      "style-src 'self' 'unsafe-inline'",
      `connect-src 'self'${isDev ? ' ws://localhost:*' : ''}`,
      "font-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join('; '),
  },
];

const nextConfig: NextConfig = {
  // The Docker image needs the standalone output. Windows cannot create its symlinks, so local builds may turn it off.
  output: process.env.BUILD_STANDALONE === '0' ? undefined : 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../../'),
  poweredByHeader: false,
  compress: true,
  async rewrites() {
    // The browser only ever talks to this site; the service address stays on the server.
    return [
      { source: '/api/research/:path*', destination: `${brandTarget}/api/v1/media/public/research/:path*` },
      { source: '/api/ext/:path*', destination: `${brandTarget}/api/v1/media/ext/research/:path*` },
      { source: '/api/connect/:path*', destination: `${brandTarget}/api/v1/media/public/research/connect/:path*` },
      { source: '/api/account/:path*', destination: `${brandTarget}/api/v1/media/me/research/:path*` },
      { source: '/auth-bff/auth/:path*', destination: `${authTarget}/:path*` },
      { source: '/auth-bff/:path*', destination: `${authTarget}/:path*` },
    ];
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // Answers are saved on the server already; the browser may keep a trending page for a few minutes.
      { source: '/api/research/trending', headers: [{ key: 'Cache-Control', value: 'public, max-age=300, stale-while-revalidate=600' }] },
    ];
  },
};

export default nextConfig;
