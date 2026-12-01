# Baalvion Media admin: review notes (1 December 2026)

For the reviewer of `feat/media-company-publishing`. This is a self-review by the author of the
changes, not an independent security review. Delete a line when it is dealt with.

## Before release

- [ ] Back up, then run `migrations/010_company_publishing.sql` before starting the new service.
- [ ] Release the media service and admin app together.
- [ ] Have at least two people who can approve (super admin or operations head).
- [ ] Confirm `next build` succeeds on the build machine. It could not finish on Windows (symlink permission).
- [ ] Copy the changed `deploy/baalvion-media/server` scripts and crontab to the server.
- [ ] Run `restore-test.sh` once on the server, with `RESTORE_IMAGE` matching its PostgreSQL version.
- [ ] Set `BACKUP_REMOTE` and `BACKUP_PASS_FILE`, or backups exist only on the server they protect.

## Known limits

| Risk | Detail | Suggested action |
|---|---|---|
| Long staff sessions | The login service's `ADMIN_REFRESH_EXPIRES_IN` defaults to 365 days. The 15-minute idle sign-out is enforced only by the admin app | Shorten it in the login service (shared by all sites) |
| Revoked sessions | An ended session's access token works until it expires, up to 15 minutes | Check revocation in the media service |
| Sign-in limits | `RATE_LIMIT_IP_MAX` defaults to 20 a minute per address; sign-in allows 10 per 15 minutes. An office shares one address | Confirm production values |
| Approved video can change | Approval covers the review link, not the file behind it | Store the file in the system (video upload) |
| Saved filters | Kept in browser storage, including any search text typed, after sign-out | Move to the server if search terms are sensitive |
| Audit and alerts | Alerts show in the panel only; nothing is emailed to the person | Add notifications if needed |

## Fixed during this review

A manager who owned a video could reassign it and then approve it. Past owners are now remembered
and cannot approve.

## Not reviewed

Existing code that these changes do not touch, dependencies, the production server and network,
and the login service.
