# End-to-end checks

Run only against a throwaway database and a test signing key, never production.

1. Create an empty database and apply `../migrations/*.sql` in order.
2. `openssl genrsa -out test.key 2048 && openssl rsa -in test.key -pubout -out test.pub`
3. Start the service on port 3106 with `JWT_PUBLIC_KEY` set to `test.pub`, `TRUST_PROXY_HOPS=2`,
   and `MEDIA_UPLOAD_DIR` / `MEDIA_UPLOAD_KEY`.
4. From the service folder: `node e2e/journey.js` (every role), then on a fresh database
   `node e2e/limits.js` and `node e2e/load.js` (1000 creators and 1000 brands).
   `node e2e/production.js` checks the production board, tasks, calendar and who may change them.
   `node e2e/publishing.js` checks company channels and approval before a video is released.
   `node e2e/lists.js` checks sorting, bulk actions and filtered downloads (fresh database).
   `node e2e/myday.js` checks each person's own work and alerts (fresh database).
   `node e2e/portal.js` checks what creators and brands can see of their own work.
   `node e2e/network.js` needs the service started with `AUTH_API_URL=http://127.0.0.1:3998`.

`test.key` is git-ignored.

`node e2e/research.js` checks channel research (tracked channels, content map, niche scans and the daily allowance). Start the
service with `YOUTUBE_API_KEY=test-key-123 YOUTUBE_API_BASE=http://127.0.0.1:3991 RESEARCH_DAILY_QUOTA=360 RESEARCH_DAILY_SEARCHES=3` (fresh database);
a pretend YouTube is started by the script. `node e2e/research-job.js` checks the daily automatic check (needs the DB_* settings).

`node e2e/research-ai.js` (AI writing, thumbnail review and pictures, clip moments) and `node e2e/research-pass.js` (one-time PayU / Cashfree
payments) use stand-ins for the outside services. The settings to start the service with are listed at the top of each file.
