// app-ecosystem — Vertical/ecosystem apps (bounded context: ecosystem).
// law-elite is intentionally EXCLUDED — it is an in-memory demo shell, not a real service.
// SLIMMED for the consolidated box: only the ecosystem services the central admin console
// manages run here (crm, ir) + jobs (TalentOS backend for jobs.baalvion.com — its Vercel FE
// reaches it via the Caddy route /api-bff/ecosystem/jobs/* → :3002). jobs, mining, real-estate and
// about also run here (their admin panels need them), and ctm serves newaiskillsteam.baalvion.com.
// jobs-service auto-creates its `jobs` schema + tables on boot (sequelize.sync) and verifies
// RS256 with the same JWT_PUBLIC_KEY ir-service already uses — no extra env/migration needed.
// This keeps the 3.7GB box within memory. NOTE: the app-ecosystem healthcheck in the compose
// probes ir-service (3008) — keep a kept service on that port if this list changes.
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

const allowOrigin = (app, origin) => ({ ...app, env: { ...app.env, CORS_ORIGINS: [process.env.CORS_ORIGINS, origin].filter(Boolean).join(',') } });

module.exports = {
  apps: [
    svc('crm-service',             'ecosystem/crm-service',             3063),
    svc('ir-service',              'ecosystem/ir-service',              3008),
    // jobs-service runs 4 in-process BullMQ workers + bull-board → a little more heap/cap than
    // the default. ~448M cap keeps app-ecosystem (crm 320 + ir 320 + jobs 448 = 1088M) under
    // its 1536m mem_limit. Port 3002 = the Caddy /api-bff/ecosystem/jobs/* target.
    svc('jobs-service',            'ecosystem/jobs-service',            3002, 256, 448),
    // Restored to the box: each of these DOES have an admin-console panel (client.ts defines
    // ctm/mining/realEstate/brand/about service clients, and Caddy already routes
    // /api-bff/ecosystem/<svc>/*), so with them absent the console showed them permanently
    // "down". Smaller caps than the three above — they are thin CRUD services, and 5 x 192M on
    // top of the existing 1088M needs the container's mem_limit raised to 2048m to match.
    allowOrigin(svc('ctm-service', 'ecosystem/ctm-service', 3017, 128, 192), 'https://newaiskillsteam.baalvion.com'),
    svc('mining-service',          'ecosystem/mining-service',          3003, 128, 192),
    svc('real-estate-service',     'ecosystem/real-estate-service',     3005, 128, 192),
    svc('about-service',           'ecosystem/about-service',           3010, 128, 192),
  ],
};
