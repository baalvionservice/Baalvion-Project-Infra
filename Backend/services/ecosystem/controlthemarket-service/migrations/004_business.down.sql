-- Removes what 004 added, including invoices, team members and flags: back up first.
BEGIN;
ALTER TABLE ctmarket.videos DROP COLUMN removed_at;
DROP TABLE ctmarket.post_flags;
ALTER TABLE ctmarket.snapshots DROP COLUMN likes, DROP COLUMN comments;
DROP TABLE ctmarket.subscriptions;
ALTER TABLE ctmarket.plans DROP COLUMN provider_plan_id;
UPDATE ctmarket.payouts SET status='approved' WHERE status='sending';
ALTER TABLE ctmarket.payouts DROP CONSTRAINT payouts_status_check;
ALTER TABLE ctmarket.payouts ADD CONSTRAINT payouts_status_check CHECK (status IN ('prepared','approved','paid','failed'));
ALTER TABLE ctmarket.payouts DROP COLUMN tds_paise, DROP COLUMN provider_payout_id, DROP COLUMN provider_status;
DROP TABLE ctmarket.invoices;
DROP TABLE ctmarket.brand_members;
DROP INDEX ctmarket.notifications_queued;
ALTER TABLE ctmarket.notifications DROP COLUMN email_state;
COMMIT;
