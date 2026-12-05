# seo-service

Backend of the internal SEO console (`Frontend/seo-console.baalvion.com`): site audits, a shared
issue list, team access, and data from Search Console, Analytics and PageSpeed Insights.

## Run locally

    pnpm run infra:up
    python3 -m venv .venv && .venv/bin/pip install -r engine/requirements.txt
    cp .env.example .env        # set JWT_PUBLIC_KEY, DB_PASSWORD, SEO_PYTHON=.venv/bin/python
    pnpm run migrate && pnpm run dev

## Access

| Role   | Read | Run audits, work on issues, refresh Google data | Sites, team, Google |
|--------|------|--------------------------------------------------|---------------------|
| admin  | yes  | yes                                              | yes                 |
| member | yes  | yes                                              | no                  |
| viewer | yes  | no                                               | no                  |

`super_admin` and `platform_admin` are always admins. Everyone else needs an invitation link,
which works only when signed in with the invited email address.

## Connect Google

1. In Google Cloud, create a project and enable the Search Console API, the Google Analytics Data
   API and the PageSpeed Insights API.
2. Create a service account and a JSON key. Keep the key with the company credentials, never in git.
3. Add the service account's email as a user in each Search Console property and as a Viewer in
   each Analytics property.
4. Set `GOOGLE_SERVICE_ACCOUNT_FILE` (or `_JSON`) and `PAGESPEED_API_KEY`, then restart.
5. In the console, enter each site's Search Console property and Analytics property ID.

## Audits

`engine/runner.py` runs the checks copied from claude-seo (see `engine/vendor/README.md`). It
reads static HTML only: pages that build their content in the browser are not rendered. An issue
is marked fixed only when a later run checked its page and did not find it again.

## Tests

    pnpm test                    # no database needed
    pnpm run test:integration    # local compose Postgres, schema seo_test
