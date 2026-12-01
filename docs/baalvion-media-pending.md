# Baalvion Media: pending work

As of 2026-12-01. Delete a line when it is done.

## Before applying to YouTube (owner)

- [ ] Lawyer approves privacy policy and terms; remove the "Draft" notice and `noIndex` in
      `app/legal/[slug]/page.tsx`. Open points: `baalvion-media-legal-open-items.md`.
- [ ] Privacy policy must mention AI processing of viewer comments (AI tools service).
- [ ] Confirm the registered office: the company number shows Odisha, the site shows Maharashtra.
- [ ] Choose the public email (now `admin@baalvion.com`) and make sure it is read daily.
- [ ] Signed creator agreement and records for each channel. Outline:
      `baalvion-media-creator-agreement-outline.md`.
- [ ] Fill in `baalvion-media-youtube-application.md` from real records.
- [ ] Remove one of the two DMARC records on `_dmarc.baalvion.com`.

## Proof for services shown as open (owner)

- [ ] Music distribution partner agreement.
- [ ] Written voice consent form for dubbing.
- [ ] Client authorisation letter and one approver for copyright removal requests.
- [ ] Referral reward and affiliate commission terms.
- [ ] Name the AI provider used, if any.

## Content (owner supplies, developer places)

- [ ] Founder and team photos, names, roles (`lib/media/network.ts`).
- [ ] Own photographs to replace stock images.
- [ ] Featured creators, with written permission.
- [ ] Real figures with the month they were counted.
- [ ] Review the seven blog articles.

## Release

- [ ] Login service not yet released: account emails still say "Baalvion" instead of
      "Baalvion Media". It is shared by every site, so release it on its own with a rollback.

## Development

- [ ] Creator, brand and admin dashboards still use the earlier visual style.
- [ ] Browser test of the full signed-in journey is not in the repository.
- [ ] YouTube channel sign-in is built but not configured or tested with Google.
- [ ] Payouts are recorded only; no payment provider is connected.
- [ ] Email verification is not required yet (`MEDIA_REQUIRE_VERIFIED_EMAIL`).
- [ ] Google Analytics ID not set; submit the sitemap in Search Console.
- [ ] Old screens of the earlier product under `src/app/{admin,dashboard,campaigns,onboarding}`
      are redirected and unused; remove them after checking nothing imports them.
- [ ] Lint has warnings, mostly in those old screens.
- [ ] Four login-service test files fail without a database password in the environment.
- [ ] The CI vulnerability scan fails for `brand-connector-service` and `auth-service`: update their
      vulnerable packages.
- [ ] Not verified on production: signing up and using the dashboards with a real account.
