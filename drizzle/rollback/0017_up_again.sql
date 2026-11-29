-- Redo only the data half of 0017 after 0017_down.sql, before deploying new code again.
-- (wrangler will not re-run 0017: it is already recorded, and its columns exist.)
UPDATE `listings` SET `tier` = 'plus' WHERE `tier` = 'featured' AND `featured_until` IS NULL;
UPDATE `listings` SET `tier` = 'featured' WHERE `tier` = 'premium';
UPDATE `listings` SET `tier` = 'basic' WHERE `tier` = 'free';
CREATE TRIGGER IF NOT EXISTS `listings_legacy_free_tier`
AFTER INSERT ON `listings`
WHEN NEW.`tier` = 'free'
BEGIN
  UPDATE `listings` SET `tier` = 'basic' WHERE `id` = NEW.`id` AND `tier` = 'free';
END;
