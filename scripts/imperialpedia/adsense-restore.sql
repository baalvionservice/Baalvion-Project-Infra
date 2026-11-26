-- Republishes the articles set aside by adsense-set-aside.sql. The cookies section stays
-- off on purpose: its pages offer access to paid accounts and must not go back.
UPDATE post SET status = 'published', post_updated = post_updated
WHERE post_id IN (SELECT post_id FROM adsense_set_aside);
DROP TABLE adsense_set_aside;
UPDATE site_setting SET setting_value = '0' WHERE setting_key = 'focus_mode_enabled';
