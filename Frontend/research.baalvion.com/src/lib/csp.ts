// The page policy. Scripts need this request's nonce: there is no 'unsafe-inline' for scripts.
// Styles still allow inline because React style attributes need it.
export function contentSecurityPolicy(nonce: string, dev: boolean): string {
  return [
    "default-src 'self'",
    "img-src 'self' data: https://i.ytimg.com https://yt3.ggpht.com https://www.googletagmanager.com https://*.google-analytics.com",
    // A creator's own video and finished clips are played from the browser's memory.
    "media-src 'self' blob:",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    `connect-src 'self' https://*.cashfree.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com${dev ? ' ws://localhost:*' : ''}`,
    // Cashfree's checkout script (loaded only when someone chooses it) and PayU's payment form.
    "frame-src 'self' https://*.cashfree.com",
    "font-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self' https://secure.payu.in https://test.payu.in https://*.cashfree.com",
    "object-src 'none'",
  ].join('; ');
}
