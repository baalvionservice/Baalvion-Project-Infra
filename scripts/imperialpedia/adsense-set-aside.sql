-- Sets every article except ten (and the cookies category) to draft, and switches the
-- cookies section off. Nothing is deleted. Undo with adsense-restore.sql.
CREATE TABLE IF NOT EXISTS adsense_set_aside (post_id INT PRIMARY KEY);

INSERT IGNORE INTO adsense_set_aside (post_id)
SELECT p.post_id
FROM post p JOIN category c ON c.cat_id = p.cat_id
WHERE p.status = 'published'
  AND c.cat_name <> 'cookies'
  AND REPLACE(p.uri, ' ', '-') NOT IN (
    'complete-seo-guide', 'types-of-seo', 'seo-result', 'youtube-seo-strategy',
    'youtube-seo-and-google-seo-difference', 'erase-your-doubts-with-our-faqs',
    'link-your-instagram-to-your-website', 'types-of-monopolistic-competition',
    'which-type-of-pricing-strategy-is-followed-in-an-oligopoly', 'profitable-product-to-sell');

-- keep post_updated: hiding a page is not an edit of it
UPDATE post SET status = 'draft', post_updated = post_updated
WHERE post_id IN (SELECT post_id FROM adsense_set_aside);

-- Cookie articles go to draft as well, so search cannot list them. They are deliberately not
-- recorded in adsense_set_aside: the restore script must not bring them back.
UPDATE post p JOIN category c ON c.cat_id = p.cat_id
SET p.status = 'draft', p.post_updated = p.post_updated
WHERE c.cat_name = 'cookies';

INSERT INTO site_setting (setting_key, setting_value) VALUES ('cookies_section_enabled', '0'), ('focus_mode_enabled', '1')
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);
