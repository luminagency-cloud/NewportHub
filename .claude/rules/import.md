---
paths:
  - "scripts/**"
  - "src/lib/attributes*"
  - "data/**"
---

## Seed import (Outscraper)

`scripts/seed-outscraper.ts` (`npm run import:local|import:remote -- <file>`) reads an Outscraper Google Maps export (.xlsx as downloaded, or .csv), writes `data/seed.sql`, and runs it
with `wrangler d1 execute`. Seed categories first. New listings: `status=published`, `tier=basic`,
unclaimed. Rows are matched on `place_id` (`source_place_id` column); re-running refreshes source
fields **only on unclaimed listings never edited in admin** (no `listing_changes` row), so owner and admin edits survive, and never touches tier, status, owner,
or Stripe fields. Skipped and reported: duplicates in the file, permanently closed, missing
name/city/state, and anything outside the service towns (`SERVICE_TOWNS`). Category: first alias hit
on `category`, then each `subtypes` entry, filed on that category's parent; no hit → row not imported, source category saved to
`import_unmapped`. **Hours are not imported** (Basic has no hours). Website is saved the way the form saves it (no trailing slash on a bare domain); `about` is used as
the description only when it is prose (Outscraper usually puts JSON there). When `about` is Google's
attribute JSON (`{"Accessibility": {"Wheelchair accessible entrance": true}, …}`), it goes into
`listings.attributes` (`src/lib/attributes.ts`) and the listing shows the true ones as "Good to know"
badges (plus `amenityFeature` in JSON-LD). A file without an `about` column leaves attributes alone.
Columns read: `name, place_id|google_id, category|type, subtypes, city, us_state|state,
full_address, phone, site, email|email_1, description|about, about, latitude, longitude,
business_status`. Logos are not imported.

Outscraper settings: Google Maps data only, no enrichments (emails, contacts, social, phone
validation, reviews, photos). Queries: `npm run outscraper:queries` (search term × town).

`data/sample-outscraper.csv` is fictional test data (names end in "(SAMPLE)", 555 phone numbers,
example.com sites). Do not deploy it.
