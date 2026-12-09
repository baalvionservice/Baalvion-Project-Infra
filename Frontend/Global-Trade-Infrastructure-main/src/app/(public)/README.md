# `src/app/(public)/` — Public & Onboarding Surface

The crawlable, unauthenticated marketing site plus the onboarding wizards. All product copy (one-liner, features and their status, audiences, plans, FAQ) lives in `src/content/site.ts`; pages, JSON-LD and `/llms.txt` read from it. Wrapped by `layout.tsx` in the `InstitutionalHeader` / `InstitutionalFooter` shell.

## Routes

| Route | File | Purpose |
|-------|------|---------|
| `/` | `page.tsx` | Home: what Baalvion Trade is, problems, how it works, features, audiences, free tools, FAQ. `SoftwareApplication` + `FAQPage` JSON-LD. |
| `/platform` | `platform/` | Product overview: features by status, security, what the product does not do. |
| `/exporters`, `/customs-brokers`, `/developers` | audience folders | Audience pages, all rendered by `_components/audience-page.tsx` from `AUDIENCE_PAGES`. |
| `/faq` | `faq/` | Every FAQ plus a glossary, with `FAQPage` JSON-LD. |
| `/pricing`, `/about`, `/contact` | folders | Pricing, company, contact. |
| `/privacy`, `/terms` | folders | Legal. |
| `/onboard` | `onboard/page.tsx` | Onboarding entry / department picker. |
| `/onboard/[department]` | `onboard/[department]/page.tsx` | Config-driven institutional wizard. |
| `/onboard/buyer`, `/onboard/seller` | folders | Buyer/seller onboarding tracks. |
| `/access/request`, `/access/pending` | `access/` | Access request + pending states. |

## Onboarding (`onboard/`)

- **`_lib/department-configs.ts`** — data-driven definitions per persona (banking/customs/logistics/enterprise): each declares steps, fields, document uploads, and compliance-screening checks. Add a persona by adding a config, not code.
- **`_components/department-wizard.tsx`** — the shared `<DepartmentWizard>` that renders any config: form/docs steps → an animated compliance-screening pass → a "submitted for review" terminal state. Submits via `@/services/onboarding-service` to the governance review queue. **Never grants client-side access** — real access comes from a backend session after review.
- **`_components/wizard-stepper.tsx`** — step progress indicator.

## Conventions

- Pages are server components that export `pageMetadata(...)` from `@/lib/seo`. Marketing pages use the server-rendered blocks in `_components/marketing.tsx` so all copy is in the HTML.
- Only mark a feature `available` in `site.ts` once a beta customer can use it end to end.
- `/banks`, `/governments`, `/enterprises` and `/logistics` permanently redirect (see `next.config.ts`).
- Every public route here is listed in `app/sitemap.ts` / `app/robots.ts` allow lists; keep them in sync.
