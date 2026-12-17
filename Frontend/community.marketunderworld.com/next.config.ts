import type {NextConfig} from 'next';

const isDev = process.env.NODE_ENV === 'development';

const nextConfig: NextConfig = {
  /* High Performance Configuration */
  reactStrictMode: true,

  // Self-hosted (Hostinger box) image builds set NEXT_OUTPUT_STANDALONE=1 to get a
  // `node server.js` bundle. Left unset, the Cloudflare/OpenNext build is unchanged.
  output: process.env.NEXT_OUTPUT_STANDALONE === '1' ? 'standalone' : undefined,

  // Disable image optimization in dev to bypass processing overhead
  images: {
    unoptimized: isDev,
    // Optimized images (logo, forum art) are content-addressed by url+width+quality and
    // rarely change; the 60s default made every return visit re-download them.
    minimumCacheTTL: 2678400, // 31 days
    remotePatterns: [
      { protocol: 'https', hostname: 'placehold.co' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'picsum.photos' },
    ],
  },

  // Speed up builds/dev by disabling source maps in development
  productionBrowserSourceMaps: false,

  experimental: {
    // Optimize internal package imports for faster dev reloads and smaller production bundles
    optimizePackageImports: [
      'lucide-react',
      'framer-motion',
      'recharts',
      '@radix-ui/react-icons',
      'date-fns',
    ],
  },

  compiler: {
    // Remove console logs in production for performance and security
    removeConsole: process.env.NODE_ENV === 'production',
  },

  typescript: {
    ignoreBuildErrors: false,
  },
  eslint: {
    ignoreDuringBuilds: false,
  },

  // Sent with every response. The policy limits framing, plugins and <base> only, so analytics and
  // payment scripts keep working.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
      // The staff area is not for search engines, whatever links to it.
      { source: '/admin/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ];
  },

  async redirects() {
    return [
      // The one-time access pass was replaced by membership.
      { source: '/buyer-pass', destination: '/access', permanent: true },
      // One canonical address for search engines and visitors: www goes to the bare domain in a single hop.
      {
        source: '/',
        has: [{ type: 'host', value: 'www.community.marketunderworld.com' }],
        destination: 'https://community.marketunderworld.com/',
        permanent: true,
      },
      {
        source: '/:path+',
        has: [{ type: 'host', value: 'www.community.marketunderworld.com' }],
        destination: 'https://community.marketunderworld.com/:path*',
        permanent: true,
      },
      // The emailed links point at /reset-password and /verify-email; the pages live under /auth.
      { source: '/reset-password', destination: '/auth/reset-password', permanent: false },
      { source: '/verify-email', destination: '/auth/verify-email', permanent: false },
      {
        source: '/app',
        destination: '/app/home',
        permanent: true,
      },
      // /forums/* was a duplicate, partially-broken forum tree (mismatched region-id
      // datasets caused real 404s) — consolidated onto /forum/*, which is now backed by
      // real community-service + NodeBB data instead of mock region arrays.
      {
        source: '/forums',
        destination: '/forum',
        permanent: true,
      },
      {
        source: '/forums/thread/:id',
        destination: '/forum/thread/:id',
        permanent: true,
      },
      {
        source: '/forums/:slug',
        destination: '/forum/:slug',
        permanent: true,
      },
    ];
  },

  async rewrites() {
    const authTarget =
      process.env.AUTH_PROXY_TARGET ||
      'https://api.baalvion.com/api/v1/identity/auth/v1';
    // Same-origin auth proxy so the httpOnly refresh cookie flows in dev and prod.
    // The gateway session client always calls `${gatewayUrl}/auth/<action>`, so the
    // target here must NOT itself end in `/auth` (verified against the live gateway:
    // .../v1/auth/register works, .../v1/auth/auth/register 404s).
    return [{ source: '/auth-bff/:path*', destination: `${authTarget}/:path*` }];
  },
};

export default nextConfig;
