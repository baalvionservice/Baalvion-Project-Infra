import type {NextConfig} from 'next';

/** @type {import('next').NextConfig} */
const nextConfig: NextConfig = {
  // Keep the server-only Genkit + OpenTelemetry runtime external so Next leaves it as a runtime
  // require() instead of bundling and statically analysing its dynamic `require(expr)` calls
  // (@opentelemetry/instrumentation, require-in-the-middle, protobufjs, express). Removes the
  // "Critical dependency: the request of a dependency is an expression" build warnings with no
  // behaviour change — src/ai/* is `server-only`, reached only through flows / route handlers.
  serverExternalPackages: [
    'genkit',
    '@genkit-ai/core',
    '@genkit-ai/ai',
    '@genkit-ai/google-genai',
    'dotprompt',
    'handlebars',
    '@opentelemetry/sdk-node',
    '@opentelemetry/api',
    '@opentelemetry/instrumentation',
    'require-in-the-middle',
    'import-in-the-middle',
    'protobufjs',
    'express',
  ],
  typescript: {
    ignoreBuildErrors: false,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  experimental: {
    optimizeCss: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        port: '',
        pathname: '/**',
      },
    ],
  },
  // Pages from the earlier marketplace version. Temporary redirects, so they can return later.
  async redirects() {
    const to = (destination: string, sources: string[]) => sources.map((source) => ({ source, destination, permanent: false }));
    return [
      { source: '/images/photos/:name.jpg', destination: '/images/photos/:name.webp', permanent: true },
      ...to('/quarry', ['/quarry/:path+', '/mine-sites', '/licenses/:path*', '/certifications', '/corporate-documents']),
      ...to('/services', ['/solutions', '/operations', '/equipment', '/quality', '/supply-chain', '/logistics', '/tenders', '/marketplace', '/directory', '/projects']),
      ...to('/responsibility', ['/hse', '/esg', '/community', '/csr']),
      ...to('/about', ['/leadership', '/investors']),
      ...to('/contact', ['/partnership-plan', '/register', '/login', '/search', '/help']),
      ...to('/privacy', ['/aml-kyc', '/data-processing']),
      ...to('/', ['/news/:path*', '/blog/:path*', '/guides/:path*', '/gallery']),
    ];
  },
  async rewrites() {
    const authTarget =
      process.env.AUTH_PROXY_TARGET ||
      'https://api.baalvion.com/api/v1/identity/auth/v1/auth';
    // Same-origin auth proxy so the httpOnly refresh cookie flows in dev and prod.
    return [{ source: '/auth-bff/:path*', destination: `${authTarget}/:path*` }];
  },
  async headers() {
    // Next.js dev (webpack HMR + react-refresh) runs on eval(); a prod CSP without
    // 'unsafe-eval' is correct, but dev needs it or the client bundle won't hydrate.
    const isDev = process.env.NODE_ENV !== 'production';
    const cspHeader = `
      default-src 'self';
      script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''} https://www.googletagmanager.com https://www.google-analytics.com https://checkout.razorpay.com;
      style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
      img-src 'self' blob: data: https://images.unsplash.com https://placehold.co https://www.google-analytics.com https://www.googletagmanager.com;
      font-src 'self' data: https://fonts.gstatic.com;
      object-src 'none';
      base-uri 'self';
      frame-src https://api.razorpay.com https://checkout.razorpay.com;
      connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com https://api.baalvion.com https://*.firebaseio.com https://*.googleapis.com https://*.firebase.com https://www.google-analytics.com https://stats.g.doubleclick.net;
      form-action 'self';
      frame-ancestors 'none';
      upgrade-insecure-requests;
    `.replace(/\s{2,}/g, ' ').trim();

    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: cspHeader,
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains; preload',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
