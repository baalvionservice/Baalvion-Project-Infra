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

## Workspaces

Every website, issue and invitation belongs to one workspace. The caller names it with
`X-Workspace-Id` (default: the first they belong to). Inside a request all queries go through
`db.query` / `db.transaction`, which switch to the role `<schema>_tenant`, so row-level security
applies even if the service connects as a superuser. `pool` and `systemTransaction` see everything:
use them only for sign-in, invitations, the audit queue and spending totals. A new table that holds
customer data needs a policy and grants in its migration.

The internal workspace holds the company's own sites; platform staff are its admins. Customer sites
must pass the DNS ownership check before audits or speed tests.

## Free check

`/public/*` serves visitors without an account and answers only to the web app, which sends
`x-public-key` (`SEO_PUBLIC_KEY`). It reads one page and its robots.txt (`engine/quickcheck.py`), with
limits per visitor, per day and at once. Python tests:
`python -m unittest discover -s __tests__/unit -p 'test_*.py'`.

## Plans and support

seo-service holds no payment keys. `POST /v1/billing/checkout` sends the price from `service/plans.js`
to the central payment-service (`site=rankdesk`, `fulfillTarget=rankdesk`); a plan starts only on its
call to `POST /v1/billing/fulfill` with the shared internal secret, when amount, currency and provider
match the order. Support is the central desk's widget, loaded by the web app.
