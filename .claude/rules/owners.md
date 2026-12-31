---
paths:
  - "src/lib/owner.ts"
  - "src/lib/admin*.ts"
  - "src/lib/verify*"
  - "src/lib/auth*.ts"
  - "src/lib/signin.ts"
  - "src/lib/access.ts"
  - "src/lib/media.ts"
  - "src/pages/account/**"
  - "src/pages/admin/**"
  - "src/pages/listing/**"
  - "src/middleware.ts"
---

## Owners and moderation

- **Claim** (`claims`): only published, unowned listings. If the user's
  email (verified by the sign-in code) is at the listing website's domain (or a parent of it), the claim is approved on creation
  and the user becomes owner. Free-mail domains and shared hosts (facebook.com, wixsite.com, …) never
  match — lists in `src/lib/verify.ts`. Otherwise the claim waits for an admin. Approving one claim
  rejects the other open claims on that listing. Ownership is set with a conditional update
  (`owner_user_id IS NULL`), so two claims cannot both win.
- **New listing:** `status = 'pending'`, owner = submitter. The submitter may suggest a new category
  or town (`suggested_category`/`suggested_town`, with `category_id`/`town_id` null); the admin
  maps it to an existing one or creates it on approval (slug-clash triggers still apply).
- **Edits:** unpublished listings (own pending/rejected submissions) change directly and go back to
  pending. Published listings never change from the owner form: the diff goes to `pending_edits`
  (one open edit per listing; saving again replaces it) and is applied on admin approval.
  Slug, tier, status, and ownership are never owner-editable.
- **Logos:** a new R2 key per upload (`logos/<listingId>/<uuid>.<ext>`), so a pending logo never
  replaces the live one. Replaced or rejected logo objects are deleted from R2.
- **Daily limits** (spam protection): an account can make 5 claims and submit 3 new businesses per
  24 hours (`DAILY_LIMITS` in `src/lib/owner.ts`), counted from its own rows. Sign-in codes have
  their own limits (`src/lib/signin.ts`).
- **Notices:** the admin gets an email when something needs review, the owner gets the decision
  (`notifyAdmin`, `notifyOwner` in `src/lib/email.ts`). A new kind of review needs both; `notices.test.ts`.
- **Admin:** whoever the Cloudflare Access policy "Admin emails" lets in (`docs/environment.md`). The Worker
  checks the Access token too and answers 404 without one. Admins are logged by email address.
- **Admin edits** (`/admin/listings/<id>`) change every field at once, no review: status, plan, slug,
  owner (email; the person must have signed in once), logo. Status `hidden` takes a
  listing off the site (the normal alternative to deleting); owners of hidden listings still edit
  through review. A slug change keeps the old URL as a 301 (`slug_redirects`). Admin edits and
  approved owner edits are logged in `listing_changes` (no FK, so the log outlives a deleted
  listing). Delete is refused while a Stripe subscription is live. A plan set by hand is
  overwritten by the next Stripe event if the listing has a subscription.
