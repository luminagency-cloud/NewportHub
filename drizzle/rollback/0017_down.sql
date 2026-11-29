-- Undo the plan rename in 0017_plan_tiers.sql, for a rollback to code older than 2.15.0.
-- Order matters: free the name 'featured' before 'plus' takes it back.
-- The added columns stay (older code ignores them). Free community Plus has no older equivalent
-- and becomes the old middle plan.
DROP TRIGGER IF EXISTS `listings_legacy_free_tier`;
UPDATE `listings` SET `tier` = 'premium' WHERE `tier` = 'featured' AND `featured_until` IS NULL;
UPDATE `listings` SET `tier` = 'featured' WHERE `tier` = 'plus';
UPDATE `listings` SET `tier` = 'free' WHERE `tier` = 'basic';
