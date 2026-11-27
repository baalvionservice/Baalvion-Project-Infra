# Baalvion Media platform: status and what is left

Updated 2026-11-26. Everything is local. Nothing is deployed, no email is sent and no money moves.

## Built

| Area | Creator or brand side | Staff side (admin) |
|---|---|---|
| Public site | Services, guides, forms, draft legal pages | Application inbox |
| Creators | Profile and status at `/studio` | Records, workflow, assigned manager |
| Brands and campaigns | `/brand-hub`: company, search, briefs, invitations, work review | Brand and brief review |
| Support | `/help-desk` | Support desk, notice log |
| Contracts | Read and accept by typed name | Draft, send, terminate |
| Copyright | Rights records and cases | Case workflow, verification |
| Channel network | Add channel, prove ownership with a code | Verify, invite, link, release, revenue share |
| Finance | Earnings statement | Ledger, revenue import, money-received check, two-person payout approval |
| Control | | 12 staff roles, audit log, counts, system status |

## Needs you or an outside party

| Item | Who |
|---|---|
| Contract wording, privacy, terms, retention, dispute process | Lawyer |
| Whether a typed-name acceptance is enough, or certified e-signature is needed | Lawyer |
| Tax handling on payouts (TDS, GST, withholding, tax forms) | Accountant |
| Licensed payout provider and its account | You |
| Email provider approval for real sending | You |
| Google Cloud project, OAuth verification, YouTube API audit | You apply |
| MCN agreement, CMS and Content ID access | YouTube decides |
| Domain, server, named staff for each role | You |

## Engineering still open before going live

- Real sign-in testing of every role, creator and brand
- Two-factor: setup is built; set `mfa_required` on every staff account (the login token does not
  carry a second-factor claim, so the admin API cannot check it itself)
- Virus scanning of uploaded documents, and a retention and deletion rule for them
- Identity and bank detail verification
- Email: built, off. Install dependencies, then set the variables below and test with a real SMTP server
- YouTube: channel ownership check built, untested against Google. Statistics not built
- Separate database user without schema rights, so the history protections cannot be switched off
- Schedule `scripts/backup-media.sh`, keep copies off the server; monitoring and alerts
- Production release: package is in `deploy/baalvion-media/`, never run on a real server
- Security review and load test
- Brand team members, shortlists, messaging, creator academy
- Deletion itself is manual: write the retention rule that says what must be kept

## Database

Run `Backend/services/ecosystem/brand-connector-service/migrations/001_baalvion_media.sql`
then `002` to `007` in order, before the first production start. It also makes the audit log and earnings ledger
unchangeable.

## Settings that switch tools on (all unset by default)

| Tool | Variables |
|---|---|
| Email | `MEDIA_EMAIL_SENDING=on`, `MEDIA_EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` |
| Document uploads | `MEDIA_UPLOAD_DIR` (outside any web folder), `MEDIA_UPLOAD_KEY` (64 hex characters; losing it loses the files) |
| YouTube ownership check | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` (the site's `/studio` address), `MEDIA_STATE_SECRET` (32+ characters) |

## Platform rules checked on 2026-11-26

Confirm again before relying on any of these.

| Rule | Source | Where we stand |
|---|---|---|
| Affiliate channels accept updated YouTube partner terms by 31 January 2027 or stop earning from 1 February 2027 | support.google.com/youtube/answer/12843009 | Tracked per channel |
| New YouTube Partner Programme applicants face higher thresholds from 1 February 2027 | same page | Tell creators |
| Affiliate networks invite 10 channels per 30 days by default | support.google.com/youtube/answer/106934 | Enforced |
| The linking page and other results disagree on whether a Partner Programme channel can be linked directly | same page, answer/6335810 | Ask the YouTube partner manager |
| API apps: privacy policy and terms wording and links, consent first, easy revocation | developers.google.com/youtube/terms/developer-policies | Built; lawyer to review |
| User deletion within 7 days | same | Request queue with due date |
| Stored authorised data limited to 30 days unless refreshed | same | We keep no token or API data; only our own "verified" mark. Confirm this reading in the API audit |
| Ask only for permissions in use | same | `youtube.readonly` only |
| No derived metrics from API data; follow branding guidelines | same | Applies when statistics are built |

## Compared with other networks: still missing

- Channel statistics and growth reports (needs Google approval)
- Content ID tools (YouTube's own, only if granted); we only take release and allowlist requests
- Licensed music library (needs a supplier)
- Referral rewards, creator academy, community
- Faster payouts or advances (lending: do not offer without legal and licence advice)
- Languages other than English
- Brand team accounts, shortlists, messaging

## Verified on 2026-11-26 (laptop, throwaway database)

- All three images build; running together in production mode, every role's journey passes
- 1000 creators and 1000 brands signed up with no failed requests; all waited for approval
- Admin, creator and brand screens completed a campaign end to end
- Not tested: the real login service, real email, real Google, a real server or proxy, long-running load

## Phase 1 of the go-live list

Done and tested: bulk approval, virus scanning (real ClamAV), staff two-factor enforcement, SES or
SMTP sending (built, off), backup and monitoring scripts (parse-checked only), and the real login
service end to end (sign up, log in, refresh, password reset, two-factor).

Known and not fixed:
- The login service accepts any 8-character password, including common ones (identity team's setting).
- Profile email addresses are not verified, so notices could be aimed at someone else's inbox once
  email is on. Verify addresses, or send only to the account's verified address, before turning it on.
- The security review was done by the builder. Have someone independent review it.

## Phase 2 of the go-live list

Built and tested: brand team accounts (owner, manager, viewer), shortlists, brand and creator
messages, referral tracking (no reward), data retention preview and delete, and a reading-list
academy based on the four guides.

Not built: invoices (needs the accountant's format; statements download as CSV), course content and
certificates, and other languages.

Retention is off until set: `RETAIN_NOTICES_DAYS`, `RETAIN_REJECTED_APPLICATIONS_DAYS`,
`RETAIN_MESSAGES_DAYS` (30 or more).

## Production (added 2026-11-27, not deployed)

Content from idea to published: stages, owner, creator, tasks, deadlines, publish dates, board and
calendar. Needs `migrations/009_production.sql` before the new service image starts.

Not covered yet: storage of video and design files, assigning the existing campaign briefs to a
production, direct publishing to platforms (needs their approval), studio and equipment booking,
sales pipeline, expenses and budgets per production, HR and payroll.

## Creator and brand dashboards (2026-11-27, not deployed)

Tabbed dashboards in the admin panel's design. Creators gained a production schedule and a "what to
do next" list; brands gained a campaign report with a CSV download. Google channel sign-in is hidden
until it is configured, and the site header now offers sign out.

Release needs: `migrations/009_production.sql`, then new service, web and admin images.
Still not built: online payment and invoices, payouts, video file storage, channel statistics,
other languages.

