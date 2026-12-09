# Baalvion Media: getting ready for platform partnerships

Written 2026-11-26. Requirements change: confirm each item on the platform's official pages before applying.

## What is ready on the site (local only)

- Home page, service pages, About and Contact
- Privacy policy with a section on Google/YouTube account data (draft)
- Terms with the YouTube Terms of Service link (draft)
- Platform independence statement
- A partnerships section that stays hidden until an approval is added in `lib/media/partners.ts`

## Before any application

1. Put the site live on its own verified domain over HTTPS.
2. Have a lawyer approve the privacy policy and terms, then remove the draft notice.
3. Add a monitored contact email on that domain.
4. Deliver at least one service to real creators and keep records of it.

## YouTube and Google

- **Channel analytics access (OAuth verification):** needs the channel-connection feature to exist first. Expect to provide a homepage, privacy policy, a justification for each permission and a demo video of the sign-in flow. This is app verification, not a partnership.
- **MCN / content management (CMS, Content ID):** granted at YouTube's discretion, generally to companies already managing channels and rights at scale. A website alone will not qualify.
- **Google Partner:** a Google Ads programme for agencies managing ad spend. Separate from YouTube.

## TikTok, Meta, Microsoft

Not researched yet. Check each official partner programme.

## Rules for the site

- Never show a platform logo or the words "partner", "certified" or "approved" before written approval.
- After approval, follow that platform's brand guidelines for the badge.

## Signing creators: status checked 2026-11-27

Live now: membership application, creator sign-up and sign-in pages, notification email,
required two-factor sign-in for staff, nightly database and upload backups.

To do before wider recruitment:

- [ ] Lawyer approves the privacy policy and terms (live pages still say "Draft").
- [ ] Lawyer-approved creator agreement: revenue share, payment day, minimum payout.
- [ ] Remove one of the two DMARC records on `_dmarc.baalvion.com` (two records disable DMARC).
- [ ] Send a test sign-up from an outside mailbox: verification email arrives, wording and sender are right.
- [ ] Choose how creators are paid (payouts are recorded only).

Before a CMS / MCN application: keep dated records of channels managed, signed agreements,
rights evidence, how claims and strikes were handled, and monthly reconciliations.
