## Layout

```
src/db/schema.ts          Drizzle schema — single source of truth for tables
drizzle/migrations/       SQL migrations, applied by wrangler (not drizzle-kit)
src/lib/db.ts             db() — Drizzle client bound to env.DB
src/lib/queries.ts        all read queries; pages do not build SQL themselves
src/lib/hours.ts          hours JSON → display rows and schema.org openingHoursSpecification
src/lib/slug.ts           slugify() and RESERVED_SLUGS
src/pages/[slug]/index.astro   /[parent]/, /[subcategory]/ (only if broken out, else 301 to parent), or /[town]/
src/pages/[slug]/[town].astro  /[category]/[town]/ (same redirect rule)
src/lib/test-d1.ts             test helper: server code against an in-memory database (server-rules.test.ts)
src/lib/post-rules.ts          pure: event and deal form, date windows, home limits, Facebook text (unit-tested)
src/lib/posts.ts               events and deals: public reads (livePost), owner and admin writes
src/pages/events/, deals/      public events (list + one page each) and deals
src/pages/account/posts/       owner's events and deals
src/pages/admin/posts/         review queue, calendar list, home picks
src/data/photos.ts         home page photos with credit and licence (files in public/photos); look and colours: src/styles/global.css
src/data/taxonomy.ts           starting category tree: parents, subcategories, Outscraper aliases, search terms, service towns
src/lib/category-rules.ts      pure: BREAKOUT_AT/COLLAPSE_BELOW, nextBrokenOut, alias matching, REFRESH_BREAKOUTS_SQL (unit-tested)
src/lib/categories.ts          refreshBreakouts()
src/components/CategorySelect.astro  parent → subcategory picker (owner form, admin approvals)
src/lib/category-icons.ts      category icon keys → Lucide SVGs (lucide-static); iconFor() falls back sub → parent → default
src/components/CategoryIcon.astro    inline category icon (home tiles, category headings, cards without a logo)
src/pages/admin/categories/    category tree; add, rename, move, merge, delete; import aliases; map unmapped import categories
src/pages/admin/towns/         towns: add, rename, merge, delete
src/lib/admin-taxonomy.ts      category/town/alias writes for those pages (retired slugs, merges)
src/pages/listing/[slug]/index.astro  detail page + LocalBusiness JSON-LD + claim/edit link
src/pages/listing/[slug]/claim.astro  claim an unclaimed listing (signed in)
src/pages/search.astro         ?q=&category=&town=&page=
src/pages/account/             owner area: overview, new listing, edit own listing (signed in)
src/pages/admin/index.astro    moderation queues (admins only)
src/middleware.ts              sets locals.user and locals.admin; /account and /listing/*/claim need sign-in; /admin is 404 for non-admins
src/lib/auth-routes.ts         which paths need sign-in, safe ?next= paths, email and IP rules (pure functions, tested)
src/lib/signin.ts              owner sign-in: codes, sessions, limits, cleanup
src/lib/access.ts              admin sign-in: checks the Cloudflare Access token
src/lib/email.ts               all outgoing email (Cloudflare Email Service): sign-in codes, admin and owner notices
src/lib/auth.ts                account lookups for the admin (email ↔ user id)
src/pages/login/, signup/      the sign-in form; /signup redirects to it
src/lib/verify.ts              email-domain claim verification
src/lib/owner.ts               owner writes: claims, submissions, edits
src/lib/admin.ts               moderation: approve/reject listings, claims, edits
src/lib/admin-listings.ts      admin search/create/edit/delete of any listing, slug redirects, change log
src/pages/admin/listings/      /admin/listings (search) and /admin/listings/<id|new> (every field, live at once)
src/lib/traffic.ts             listing views + outbound clicks: recordListingEvent, per-listing and site totals
src/lib/traffic-rules.ts       pure: beacon body parsing, day ranges (unit-tested)
src/pages/api/track.ts         POST beacon for outbound clicks
src/pages/admin/traffic/       site-wide traffic sent, by date range
src/lib/listing-form.ts        shared listing form validation + diffChanges()
src/lib/media.ts               logo upload to R2 (magic-byte check, PNG/JPEG/WebP, 1 MB)
src/lib/billing.ts             Stripe: checkout, portal, webhook verify + handlers, syncSubscription()
src/lib/plans.ts                 pure plan rules: tier keys, description length, what Basic hides (unit-tested)
src/lib/photos.ts                pure cover + extra photo changes (unit-tested)
src/lib/billing-tier.ts          pure subscription → tier rules, monthly and yearly prices (unit-tested)
src/lib/featured-rules.ts      pure: free Featured end date (six months) and when it ends (unit-tested)
src/lib/featured.ts            endFreeFeatured(): daily job that puts expired free Featured listings back on free
src/worker.ts                  Worker entry (`main`): Astro's fetch handler plus the daily Cron Trigger (`scheduled`)
src/pages/api/stripe/webhook.ts  Stripe webhook (signature-verified)
src/pages/account/listings/[id]/upgrade.ts  POST → Stripe Checkout (subscription mode)
src/pages/account/billing/index.ts          POST → Stripe customer portal
src/lib/ads.ts                 banner ads: pickAd (rotation), recordAdEvent (stats), admin save/delete
src/lib/ad-form.ts             pure ad helpers: form validation, adDay (NY time), isBot (unit-tested)
src/components/BannerAd.astro  renders one ad for a placement; counts the impression via waitUntil
src/pages/go/[id].ts           ad click: count, then 302 to the stored link
src/pages/admin/ads/           banner ad CRUD + stats
src/lib/attributes.ts          pure: Google attributes from Outscraper's `about` JSON → listing badges (unit-tested)
src/lib/social.ts              pure: social profile links (allowed hosts per network) + Google profile link from the place id (unit-tested)
src/lib/story-form.ts          pure: story form validation, listing reference parsing, paragraphs (unit-tested)
src/lib/stories.ts             owner stories: admin reads and writes (public reads are in queries.ts)
src/pages/stories/             /stories/ (index) and /stories/<slug> (story page + Article JSON-LD)
src/pages/admin/stories/       owner story list and write/edit form (paste an approved interview draft)
src/components/StoryCard.astro story card (stories index, home page)
src/pages/sitemap.xml.ts       sitemap (only pages with published listings, plus live stories)
src/pages/robots.txt.ts        robots.txt
public/og-default.png          1200×630 default social card (regenerate with PIL if the brand changes)
scripts/seed-outscraper.ts     Outscraper import (.xlsx or .csv)
scripts/deploy.mjs             production deploy (npm run deploy, and every push to main): pull, npm ci, then deploy-steps.ts
scripts/wrangler.ts            runs wrangler through Node (works on Windows)
scripts/seed-categories.ts     writes src/data/taxonomy.ts to D1 (adds only)
scripts/outscraper-queries.ts  prints Outscraper queries (search terms × service towns)
```
