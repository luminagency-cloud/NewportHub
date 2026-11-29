-- One shared set of social links: move each single social link into its network. A link already
-- set for that network wins. social_url is left as it is.
UPDATE listings SET social = json_insert(coalesce(social, '{}'), '$.facebook', 'https://' || rtrim(substr(social_url, instr(social_url, '://') + 3), '/'))
WHERE social_url IS NOT NULL AND rtrim(substr(social_url, instr(social_url, '://') + 3), '/') LIKE '%/%'
  AND (lower(substr(substr(social_url, instr(social_url, '://') + 3), 1, instr(substr(social_url, instr(social_url, '://') + 3), '/') - 1)) = 'facebook.com' OR lower(substr(substr(social_url, instr(social_url, '://') + 3), 1, instr(substr(social_url, instr(social_url, '://') + 3), '/') - 1)) LIKE '%.facebook.com' OR lower(substr(substr(social_url, instr(social_url, '://') + 3), 1, instr(substr(social_url, instr(social_url, '://') + 3), '/') - 1)) = 'fb.com' OR lower(substr(substr(social_url, instr(social_url, '://') + 3), 1, instr(substr(social_url, instr(social_url, '://') + 3), '/') - 1)) LIKE '%.fb.com');
--> statement-breakpoint
UPDATE listings SET social = json_insert(coalesce(social, '{}'), '$.instagram', 'https://' || rtrim(substr(social_url, instr(social_url, '://') + 3), '/'))
WHERE social_url IS NOT NULL AND rtrim(substr(social_url, instr(social_url, '://') + 3), '/') LIKE '%/%'
  AND (lower(substr(substr(social_url, instr(social_url, '://') + 3), 1, instr(substr(social_url, instr(social_url, '://') + 3), '/') - 1)) = 'instagram.com' OR lower(substr(substr(social_url, instr(social_url, '://') + 3), 1, instr(substr(social_url, instr(social_url, '://') + 3), '/') - 1)) LIKE '%.instagram.com');
--> statement-breakpoint
UPDATE listings SET social = json_insert(coalesce(social, '{}'), '$.tiktok', 'https://' || rtrim(substr(social_url, instr(social_url, '://') + 3), '/'))
WHERE social_url IS NOT NULL AND rtrim(substr(social_url, instr(social_url, '://') + 3), '/') LIKE '%/%'
  AND (lower(substr(substr(social_url, instr(social_url, '://') + 3), 1, instr(substr(social_url, instr(social_url, '://') + 3), '/') - 1)) = 'tiktok.com' OR lower(substr(substr(social_url, instr(social_url, '://') + 3), 1, instr(substr(social_url, instr(social_url, '://') + 3), '/') - 1)) LIKE '%.tiktok.com');
--> statement-breakpoint
UPDATE listings SET social = json_insert(coalesce(social, '{}'), '$.youtube', 'https://' || rtrim(substr(social_url, instr(social_url, '://') + 3), '/'))
WHERE social_url IS NOT NULL AND rtrim(substr(social_url, instr(social_url, '://') + 3), '/') LIKE '%/%'
  AND (lower(substr(substr(social_url, instr(social_url, '://') + 3), 1, instr(substr(social_url, instr(social_url, '://') + 3), '/') - 1)) = 'youtube.com' OR lower(substr(substr(social_url, instr(social_url, '://') + 3), 1, instr(substr(social_url, instr(social_url, '://') + 3), '/') - 1)) LIKE '%.youtube.com');
--> statement-breakpoint
UPDATE listings SET social = json_insert(coalesce(social, '{}'), '$.linkedin', 'https://' || rtrim(substr(social_url, instr(social_url, '://') + 3), '/'))
WHERE social_url IS NOT NULL AND rtrim(substr(social_url, instr(social_url, '://') + 3), '/') LIKE '%/%'
  AND (lower(substr(substr(social_url, instr(social_url, '://') + 3), 1, instr(substr(social_url, instr(social_url, '://') + 3), '/') - 1)) = 'linkedin.com' OR lower(substr(substr(social_url, instr(social_url, '://') + 3), 1, instr(substr(social_url, instr(social_url, '://') + 3), '/') - 1)) LIKE '%.linkedin.com');
--> statement-breakpoint
UPDATE listings SET social = json_insert(coalesce(social, '{}'), '$.x', 'https://' || rtrim(substr(social_url, instr(social_url, '://') + 3), '/'))
WHERE social_url IS NOT NULL AND rtrim(substr(social_url, instr(social_url, '://') + 3), '/') LIKE '%/%'
  AND (lower(substr(substr(social_url, instr(social_url, '://') + 3), 1, instr(substr(social_url, instr(social_url, '://') + 3), '/') - 1)) = 'x.com' OR lower(substr(substr(social_url, instr(social_url, '://') + 3), 1, instr(substr(social_url, instr(social_url, '://') + 3), '/') - 1)) LIKE '%.x.com' OR lower(substr(substr(social_url, instr(social_url, '://') + 3), 1, instr(substr(social_url, instr(social_url, '://') + 3), '/') - 1)) = 'twitter.com' OR lower(substr(substr(social_url, instr(social_url, '://') + 3), 1, instr(substr(social_url, instr(social_url, '://') + 3), '/') - 1)) LIKE '%.twitter.com');
