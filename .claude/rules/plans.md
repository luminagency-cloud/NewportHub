---
paths:
  - "src/lib/plans*"
  - "src/lib/billing*"
  - "src/lib/featured*"
  - "src/lib/photos*"
  - "src/lib/listing-*"
  - "src/lib/owner.ts"
  - "src/lib/admin*.ts"
  - "src/pages/account/**"
  - "src/pages/admin/**"
  - "src/components/*Listing*"
---

## Plans

Basic (free) / Plus ($15/mo or $149/yr) / Featured ($39/mo or $350/yr). Internal keys are
`basic` / `plus` / `featured`. They used to be `free` / `featured` / `premium`; migration
`0017_plan_tiers.sql` renames them in that order so the old middle plan (`featured`) becomes
`plus` before the old top plan (`premium`) takes the name `featured`. It adds `social_url`,
`menu_url`, `booking_url`, and `photos` with `ALTER TABLE` and does not rebuild `listings`.
SQLite cannot change the column default without a rebuild, so a trigger rewrites an inserted
`tier` of `free` to `basic`.

- **Basic:** one cover photo, ~250-character public description, no hours, no social/menu/booking
  links, no extra photos. Compact rows at the bottom of category pages. Imports are
  Basic and never store `working_hours`, even when the export has it.
- **Plus:** larger card in the main list, longer description, hours, links, 4 photos (cover + 3).
  No promotion.
- **Featured:** everything in Plus, plus a Featured businesses row on that business's own category
  pages (parent and subcategory, including the town filter). Every Featured listing in the category
  is in the row, order shuffled per view, horizontal scroll-snap (~3 / 2 / 1). They also appear in
  the Plus list below.
- Extra photos are a strip on the listing page only. The owner picks the cover.
- Downgrading hides paid-only content. It does not delete it.
- Choose a plan at `/account/listings/<id>/plan`: after an approved claim, after a new submission,
  and from My businesses (“Change plan”). Basic does not open Stripe. A live subscription goes to
  the customer portal. Locked owner fields link here with “Available on Plus”.
- Plus and Featured can post events and deals; Basic cannot. Featured includes 2 Facebook
  shoutouts a month, which NewportHub posts for the business by hand.
- The home page does not promote a plan. A home spotlight was removed because it would have
  promoted Plus, and a Featured-only home row is not part of these plans.

## Free community Plus (LA-366)
- Community groups and some nonprofits ask on the plan page (`comp_requested_at`, `comp_request_note`).
  David approves each by hand in Moderation, or ticks "Free community Plus" on the admin listing page.
- `listings.comp_tier = 'plus'` is a floor (`withGrant()` in `plans.ts`): Stripe syncs, the daily free
  Featured job, and a failed payment never take the listing below it. A listing cannot buy the plan
  it has free.
- **The Basic card on the plan page never changes the plan.** A paid plan is cancelled in the Stripe
  portal; a plan without Stripe was given by the admin, and only the admin removes it.
- Admin photo changes are carried into a waiting owner edit (`rebaseEditPhotos`), so approving it
  cannot restore a deleted file.
- Optional Featured discount: `STRIPE_COUPON_COMMUNITY` (a Stripe coupon id; the size is set in
  Stripe) is applied at checkout when a listing with the grant chooses Featured. Unset = no discount.
