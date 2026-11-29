---
paths:
  - "src/lib/ad*"
  - "src/lib/traffic*"
  - "src/pages/go/**"
  - "src/pages/api/track.ts"
  - "src/pages/admin/ads/**"
  - "src/pages/admin/traffic/**"
  - "src/components/BannerAd.astro"
  - "src/pages/listing/**"
---

## Banner ads

- Placements (`AD_PLACEMENTS` in the schema): `home_top` (top of `/`) and `category_sidebar`
  (`/[category]/` and `/[category]/[town]/`; not town pages). Adding one: extend the enum,
  `PLACEMENT_LABELS`, and put `<BannerAd placement="…" />` where it shows.
- An ad shows when `active` and `start_date <= today <= end_date` (inclusive, America/New_York).
  Several eligible ads rotate by uniform random pick per request.
- Stats live in `ad_stats` (one row per ad per day, incremented with an upsert). Impressions count
  when an ad renders, clicks at `/go/<id>`; both run in `waitUntil` so they never delay the
  response. User agents matching `isBot` (crawlers, link previewers, headless browsers, curl) are
  not counted, so headless-browser tests show 0 impressions by design.
- `/go/<id>` only ever redirects to the stored `link_url` (http/https, validated on save), so it is
  not an open redirect. Clicks outside the ad's dates still redirect but are not counted.
- Images: PNG/JPEG/WebP, max 2 MB, R2 key `banners/<placement>/<uuid>.<ext>`; replacing or deleting
  an ad deletes the old object. `go` is a reserved slug (migration 0005).

## Traffic (views and clicks out)

- `listing_stats`: one row per listing per day (New York) per kind (`view`, `website`, `phone`,
  `email`, `directions`, `social`), incremented with an upsert, only for published listings.
- Views count when the listing page renders (`waitUntil`). Outbound links on the listing page carry
  `data-track="<kind>"` and point straight at the business; a click sends
  `navigator.sendBeacon('/api/track', '{"l":<id>,"k":"<kind>"}')`. The endpoint always answers 204.
- `isBot` user agents are not counted (headless browsers included: E2E tests need a normal UA).
  Counts are not deduplicated per visitor, and anyone can post the beacon, so treat numbers as
  indicative.
- Admin: per-listing totals for a date range and all time on `/admin/listings/<id>`; site totals
  and top listings on `/admin/traffic`.
