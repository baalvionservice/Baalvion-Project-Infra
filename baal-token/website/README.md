# website

Static informational site: 16 pages plus `404.html` and `robots.txt` (and `sitemap.xml` when `BAAL_SITE_URL` is set). `src/pages.ts` defines the pages, `src/render.ts` the layout, `src/extras.ts` the 404/robots/sitemap, `pnpm run build` writes `website/dist/`.

The launch-status page is generated from `token/vesting-program-gate.json` and `token/events.json`, and the tokenomics from `token/allocation.json`, so the site cannot show a gate as met or an event as occurred unless those records say so.

Rules enforced by `tests/website.test.ts`: no JavaScript except the consent-gated analytics script, no forms or buttons; no wallet connection; no buy/sale calls to action; no token address; no price, market data, venue or return promises; no "audited/secure/trustless/immutable/guaranteed" claims; no invented dates (TGE date stays "To be announced"); every page states PRE-LAUNCH and that the TGE has not occurred; every internal link resolves; no local paths or localhost URLs; no external links except the optional waitlist.

Optional build-time settings: `BAAL_SITE_URL`, `BAAL_WAITLIST_URL`. See [DEPLOYMENT.md](DEPLOYMENT.md). Deployment itself is not done and needs the owner's explicit approval.
