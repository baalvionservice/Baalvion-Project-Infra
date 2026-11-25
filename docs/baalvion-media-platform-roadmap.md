# Baalvion Media platform roadmap

Written 2026-11-26. Source: the Creator Economy blueprint (sections 1 to 19 read in full) and the build so far. Everything is local only.

## Built (phase 1)

- Public site: services, membership and brand forms, guides, draft legal pages
- Admin app: sign-in, role-based menu, application inbox with notes and history, team and roles, audit log
- 12 staff roles plus super admin, enforced on the server (`brand-connector-service/service/staffPolicy.js`)

## To build, in order

| Phase | Staff side (admin) | Creator dashboard | Brand dashboard |
|---|---|---|---|
| 2 Creators (built; verification and document checks still to do) | Records, workflow, assigned manager | Profile, status, listing consent at `/studio` | |
| 3 Marketplace (built: verification, search, briefs, invitations; team access, shortlists, deliverables to do) | Brand and brief review | Invitations at `/studio` | `/brand-hub` |
| 4 Support and notifications (built: tickets, recorded notices, deliverables; real email sending to do) | Support desk, notice log | `/help-desk`, deliverables | `/help-desk`, review work |
| 5 Contracts and rights | Contracts, rights records, claim cases | Contracts, licences | Usage rights |
| 6 Finance | Ledger, maker and approver payouts | Earnings, statements, disputes | Invoices and billing |
| 7 Channels and network | Official YouTube sign-in; CMS and MCN tools only once granted | Channel connection, analytics | Verified creator figures |
| 8 Reports and operations | Reports, exports, system health | Performance | Campaign reports |

Connect already has creator and brand dashboard screens. Audit them before phases 2 and 3 and reuse what works.

## Needed from outside the code

- Lawyer: privacy, terms, contracts, data retention, payment handling
- Licensed payment provider before any money is held or paid out
- Google verification for channel access; YouTube's approval for CMS, Content ID or MCN
- Named people for each staff role

## Before production

- Database migrations (tables are currently created at startup, and columns are never altered)
- Database-level protection for the audit table
- Required two-factor sign-in for all staff
- Pagination (the inbox shows the latest 200)
- Email notices, backups with a tested restore, monitoring
- Security review and load test
- Deployment setup for the admin app
