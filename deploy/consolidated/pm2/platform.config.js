// app-platform — Back-office: platform + knowledge + infra utilities.
// (bounded contexts: platform, knowledge[Node], infrastructure[non-realtime]).
// ml-service (Python) ships separately and is OFF by default (Node has an in-process fallback).
const ROOT = '/app/Backend/services';
const svc = (name, dir, port, heapMB = 192, maxMemMB = 320) => ({
  name,
  cwd: `${ROOT}/${dir}`,
  script: 'index.js',
  exec_mode: 'fork',
  instances: 1,
  autorestart: true,
  max_restarts: 10,
  kill_timeout: 8000,
  node_args: `--max-old-space-size=${heapMB}`,
  max_memory_restart: `${maxMemMB}M`,
  env: { NODE_ENV: 'production', PORT: String(port) },
});

module.exports = {
  apps: [
    // platform
    svc('admin-service',         'platform/admin-service',         3021),
    svc('dashboard-service',     'platform/dashboard-service',     3009),
    svc('tenant-service',        'platform/tenant-service',        3043),
    // knowledge (Node)
    // cms-service. On publish/edit it POSTs each public site's /api/revalidate webhook
    // (instant ISR refresh + IndexNow search ping). REVALIDATE_SECRET comes from the box
    // .env and MUST match each frontend's REVALIDATE_SECRET; the URL map is non-secret.
    {
      ...svc('cms-service', 'knowledge/cms-service', 3018, 256, 384), // BullMQ media
      env: {
        NODE_ENV: 'production',
        PORT: '3018',
        REVALIDATE_SECRET: process.env.REVALIDATE_SECRET || '',
        REVALIDATE_WEBHOOKS: JSON.stringify({
          imperialpedia: 'https://imperialpedia.com/api/revalidate',
          'about-baalvion': 'https://about.baalvion.com/api/revalidate',
          'baalvion-ir': 'https://ir.baalvion.com/api/revalidate',
          'law-elite-network': 'https://lawelitenetwork.com/api/revalidate',
        }),
        // Was unset -> appConfig.js's dev-only default (localhost:3000/3030/5173) applied in
        // prod, so every browser request from a real site was silently CORS-blocked (no
        // Access-Control-Allow-Origin at all -- server-side cms.ts reads were unaffected,
        // only the client-side public/website-info fetch and the /collect.js analytics
        // beacon UnifiedAnalytics.tsx injects broke). Origins here are exactly the 3 sites
        // whose UnifiedAnalytics.tsx calls cms-service from the browser -- the other
        // REVALIDATE_WEBHOOKS sites (about-baalvion, baalvion-ir) only read cms-service
        // server-side and don't need a CORS entry.
        CORS_ORIGINS: 'https://baalvion.com,https://www.baalvion.com,https://admin.baalvion.com,https://auth.baalvion.com,https://jobs.baalvion.com,https://about.baalvion.com,https://ir.baalvion.com,https://canwemarry.baalvion.com,https://trade.baalvion.com,https://ships.baalvion.com,https://signal.baalvion.com,https://baalvionstack.com,https://proxy.baalvionstack.com,https://amarisemaisonavenue.com,https://www.amarisemaisonavenue.com,https://imperialpedia.com,https://www.imperialpedia.com,https://lawelitenetwork.com,https://www.lawelitenetwork.com,https://marketunderworld.com,https://www.marketunderworld.com,https://community.marketunderworld.com',
      },
    },
    svc('imperialpedia-service', 'knowledge/imperialpedia-service',3004),
    {
      // multer/S3/ws + billing worker. Same unset-CORS_ORIGINS bug as cms-service above --
      // browser calls from the public site (categoriesPublicApi/subcategoriesPublicApi/
      // articlesPublicApi in lawelitenetwork.com/src/lib/api/client.ts) and from
      // admin-platform's client-rendered /law dashboard page (admin.baalvion.com) were both
      // silently CORS-blocked with no Access-Control-Allow-Origin header at all.
      ...svc('law-service', 'knowledge/law-service', 3015, 256, 384),
      env: {
        NODE_ENV: 'production',
        PORT: '3015',
        CORS_ORIGINS: 'https://baalvion.com,https://www.baalvion.com,https://admin.baalvion.com,https://auth.baalvion.com,https://jobs.baalvion.com,https://about.baalvion.com,https://ir.baalvion.com,https://canwemarry.baalvion.com,https://trade.baalvion.com,https://ships.baalvion.com,https://signal.baalvion.com,https://baalvionstack.com,https://proxy.baalvionstack.com,https://amarisemaisonavenue.com,https://www.amarisemaisonavenue.com,https://imperialpedia.com,https://www.imperialpedia.com,https://lawelitenetwork.com,https://www.lawelitenetwork.com,https://marketunderworld.com,https://www.marketunderworld.com,https://community.marketunderworld.com',
      },
    },
    // news-service. Public News API for baalvion-intelligence (signal.baalvion.com), reached via
    // the news.baalvion.com Caddy route. Its API key auth calls developer-service's
    // /v1/keys/verify over localhost using INTERNAL_API_KEY — same shared secret on both sides
    // (box .env), same pattern as RBAC_INTERNAL_API_KEY/AUDIT_INTERNAL_KEY elsewhere in this file.
    {
      ...svc('news-service', 'knowledge/news-service', 3045, 224, 320), // BullMQ ingestion worker
      env: {
        NODE_ENV: 'production',
        PORT: '3045',
        CORS_ORIGINS: 'https://baalvion.com,https://www.baalvion.com,https://admin.baalvion.com,https://auth.baalvion.com,https://jobs.baalvion.com,https://about.baalvion.com,https://ir.baalvion.com,https://canwemarry.baalvion.com,https://trade.baalvion.com,https://ships.baalvion.com,https://signal.baalvion.com,https://baalvionstack.com,https://proxy.baalvionstack.com,https://amarisemaisonavenue.com,https://www.amarisemaisonavenue.com,https://imperialpedia.com,https://www.imperialpedia.com,https://lawelitenetwork.com,https://www.lawelitenetwork.com,https://marketunderworld.com,https://www.marketunderworld.com,https://community.marketunderworld.com',
        INTERNAL_API_KEY: process.env.INTERNAL_API_KEY || '',
      },
    },
    // infrastructure utilities (non-realtime)
    svc('audit-service',         'infrastructure/audit-service',   3032),
    svc('developer-service',     'infrastructure/developer-service',3042),
    svc('report-service',        'infrastructure/report-service',  3041, 224, 320), // pdf/excel on demand
    svc('search-service',        'infrastructure/search-service',  3036, 224, 320), // OpenSearch client
  ],
};
