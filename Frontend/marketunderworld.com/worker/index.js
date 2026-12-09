/**
 * Cloudflare Worker for the Baalvion Insiders directory (www.marketunderworld.com).
 *
 * This replaces the `rewrites` block in vercel.json. Those rewrites are Vercel-only
 * configuration — a Worker never reads them — so each one is reimplemented here, in the
 * same order and with the same meaning. Change one and you must change the other, or the
 * two deployment targets drift.
 *
 * Static assets and the SPA fallback are handled by the ASSETS binding (Workers Static
 * Assets), configured with not_found_handling: "single-page-application" so any unmatched
 * path returns index.html and the client router takes over.
 */

const API = 'https://api.baalvion.com/api/v1/insiders';
// The auth-gateway BFF. Caddy maps this prefix onto the gateway's /auth/* routes; the same
// shape controlthemarket.com's frontend uses. vercel.json never proxied this, which is why
// signed-in features could not work there.
const AUTH = 'https://api.baalvion.com/api/v1/identity/auth/v1/auth';

// Crawlers that will not execute JavaScript get server-rendered HTML instead of the SPA
// shell. Kept byte-identical to the user-agent list in vercel.json.
const BOT = /(googlebot|bingbot|slurp|duckduckbot|duckassistbot|baiduspider|yandex|applebot|gptbot|oai-searchbot|chatgpt-user|claudebot|anthropic-ai|claude-web|claude-searchbot|perplexitybot|perplexity-user|ccbot|google-extended|meta-externalagent|amazonbot|bytespider|youbot|mistralai-user|cohere-ai|diffbot|petalbot|timpibot|facebookexternalhit|twitterbot|linkedinbot|slackbot|discordbot|whatsapp|telegrambot)/i;

// Paths the SPA owns outright — never bot-rendered, never proxied.
const RESERVED = /^\/(insiders-api|auth-bff|assets|sitemap)/;

/**
 * Forward to an upstream, preserving method, headers and body. `redirect: 'manual'` keeps a
 * 301/302 from the API visible to the client rather than silently followed by the Worker.
 */
async function forward(target, request) {
  const upstream = new Request(target, request);
  // The upstream is a different host; sending the visitor's Host header would break routing.
  upstream.headers.delete('host');
  const res = await fetch(upstream, { redirect: 'manual' });
  // Response headers are immutable until copied.
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers: res.headers,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // 1. Anonymous directory reads. Same-origin so there is no CORS preflight and the
    //    browser never learns the API host.
    if (path.startsWith('/insiders-api/')) {
      return forward(`${API}/${path.slice('/insiders-api/'.length)}${url.search}`, request);
    }

    // 2. Authenticated calls — session cookies, CSRF, refresh.
    if (path.startsWith('/auth-bff/')) {
      return forward(`${AUTH}/${path.slice('/auth-bff/'.length)}${url.search}`, request);
    }

    // 3. Sitemap index, then its child sitemaps. Separate files because the directory is
    //    past the 50,000-URL-per-file limit.
    if (path === '/sitemap.xml') {
      return forward(`${API}/v1/public/sitemap.xml`, request);
    }
    const section = path.match(/^\/sitemap-([a-z0-9-]+)\.xml$/);
    if (section) {
      return forward(`${API}/v1/public/sitemap-${section[1]}.xml`, request);
    }

    // 4. Crawlers get a real document per URL. index.html is a 219-character shell that
    //    returns the same <title> for every one of ~318,000 routes, which is invisible to
    //    any crawler that does not run JavaScript.
    if (!RESERVED.test(path) && BOT.test(request.headers.get('user-agent') || '')) {
      return forward(`${API}/v1/public/render?path=${encodeURIComponent(path)}`, request);
    }

    // 5. Static assets, and index.html for every client-rendered route.
    return env.ASSETS.fetch(request);
  },
};
