# Baalvion Media (media.baalvion.com)

Channel management, rights support and brand partnerships for creators. Operated by Baalvion
Industries Private Limited. **This app is live.**

What is still open is in [docs/baalvion-media-pending.md](../../docs/baalvion-media-pending.md).
Read it before starting work.

## Parts

| Part | Folder | Local port |
|---|---|---|
| Public site, creator and brand dashboards | `Frontend/media.baalvion.com` | 3035 |
| Staff admin panel | `Frontend/media-admin.baalvion.com` | 3040 |
| Media service (API) | `Backend/services/ecosystem/brand-connector-service` | 3106 |
| Login service, shared by every Baalvion site | `Backend/services/identity/auth-service` | 3101 |
| Release files | `deploy/baalvion-media` | |

## Run it on your computer

Needs Node 24+, pnpm 9, Docker and openssl.

```bash
scripts/media-local.sh up      # from the repository root
scripts/media-local.sh down    # when you finish
```

It starts its own throwaway database and mail catcher and never touches production. To get an
admin account, sign up on the site and run `scripts/media-local.sh staff <your email>`.

Use pnpm 9 (see `packageManager` in the root `package.json`). A newer pnpm can drop the pinned
security overrides when it rewrites the lockfile.

## Check your work

```bash
cd Frontend/media.baalvion.com && npx tsc --noEmit && npx eslint . && npx next build
cd Backend/services/ecosystem/brand-connector-service && npm test
```

End-to-end checks for the service are described in its `e2e/README.md`.

## Where the content lives

All in `src/lib/media/`:

| File | Holds |
|---|---|
| `content.ts` | services, categories, niches |
| `service-details.ts` | what each service gives, needs and does not do. A service shows as available only if it has an entry |
| `solutions.ts` | the page for each category (`/solutions/<slug>`) |
| `story.ts`, `trust.ts`, `business.ts` | company wording, trust points, catalog page |
| `articles.ts`, `guides.ts` | blog and guides. Re-read the linked sources when you edit one |
| `company.ts` | legal name, number, address, email |
| `network.ts` | team and figures. Empty values are not shown |
| `partners.ts` | platform partnerships. Stays empty until approved in writing |
| `legal.ts` | legal pages, still drafts |

Shared page layout is in `src/components/media/Enterprise.tsx`.

## Rules that protect the company

- Publish no figure, name, testimonial or badge that cannot be proved.
- Do not say the company has YouTube network, Content Manager or Content ID access until it does.
- Photographs in `src/assets/photos` are stock images; never present those people as ours
  (`src/assets/CREDITS.md`).
- No passwords, keys or `.env` files in Git.

## Settings

| Variable | Used for | Without it |
|---|---|---|
| `BRAND_API_URL` | media service address, fixed at build | the public gateway |
| `AUTH_PROXY_TARGET` | login service address, fixed at build | the public gateway |
| `NEXT_PUBLIC_APP_URL` | canonical addresses and sitemap | `https://media.baalvion.com` |
| `NEXT_PUBLIC_GA_ID` | Google Analytics, only after the visitor agrees | no analytics |

Service settings are listed in `deploy/baalvion-media/.env.example`.

## Releasing

See [deploy/baalvion-media/README.md](../../deploy/baalvion-media/README.md). Release from `main`.
