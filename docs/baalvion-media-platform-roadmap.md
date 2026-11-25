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
| Finance | Earnings statement | Ledger, revenue import, two-person payout approval |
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
- Required two-factor sign-in for staff
- File uploads for identity and ownership evidence, with virus scanning and access logging
- Identity and bank detail verification
- Email delivery from the recorded notices
- YouTube sign-in and statistics (after Google approval)
- Pagination: lists show the latest 200 to 1000 rows
- Separate database user without schema rights, so the history protections cannot be switched off
- Backups with a tested restore, monitoring and alerts
- Deployment setup for the admin app
- Security review and load test
- Brand team members, shortlists, messaging, creator academy
- Privacy requests: export and deletion workflow

## Database

Run `Backend/services/ecosystem/brand-connector-service/migrations/001_baalvion_media.sql`
before the first production start. It also makes the audit log and earnings ledger
unchangeable.
