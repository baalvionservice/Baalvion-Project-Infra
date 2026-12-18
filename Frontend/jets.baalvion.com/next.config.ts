import type { NextConfig } from "next";

// CSP: Next injects small inline scripts/styles, so 'unsafe-inline' is required until nonces are wired.
// Google Analytics hosts are allowed because the owner will add a GA4 ID (loaded only after cookie consent).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"} https://www.googletagmanager.com https://checkout.razorpay.com https://sdk.cashfree.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://www.google-analytics.com https://www.googletagmanager.com https://checkout.razorpay.com https://sdk.cashfree.com https://*.razorpay.com",
  "font-src 'self' data:",
  "connect-src 'self' blob: data: https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://lumberjack.razorpay.com https://api.razorpay.com https://*.cashfree.com",
  "frame-src https://api.razorpay.com https://checkout.razorpay.com https://*.cashfree.com",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests",
].join("; ");

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  ...(process.env.STANDALONE === "1" ? { output: "standalone" as const } : {}),
  // Same-origin proxy to the central sign-in service so its shared cookie works on this site.
  async rewrites() {
    const target = process.env.AUTH_PROXY_TARGET || "https://api.baalvion.com/api/v1/identity/auth/v1/auth";
    return [{ source: "/auth-bff/:path*", destination: `${target}/:path*` }];
  },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
      ],
    }];
  },
};
export default config;
