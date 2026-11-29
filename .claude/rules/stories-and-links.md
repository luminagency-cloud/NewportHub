---
paths:
  - "src/lib/stor*"
  - "src/lib/social*"
  - "src/pages/stories/**"
  - "src/pages/admin/stories/**"
  - "src/pages/listing/**"
  - "src/components/StoryCard.astro"
---

## Owner stories

- Editorial pieces about one business each, written from an AI Interviewer conversation with the
  owner (Linear LA-325). The admin pastes the approved draft at `/admin/stories/new` (or "Write a
  story about this business" on the admin listing page). No automatic publishing.
- **A story is live only when** its status is `published`, `owner_approved_at` is set (the form
  refuses to publish without it: the promise to owners is that nothing goes live until they
  approve it), and its listing is published. Unpublishing the listing hides the story.
- Body is plain text; blank lines separate paragraphs. The pull quote shows after the second
  paragraph. `published_at` is set the first time a story goes live and kept after that.
- URL `/stories/<slug>`, slug from the business name by default. A story slug change has no
  redirect (unlike listings): the admin form warns. `stories` is a reserved top-level slug
  (migration 0012).
- **About blurb** (`stories.about`, optional, LA-361): the owner-approved About text. When a save makes
  the story live, or changes the blurb while it is live, it replaces the listing description on an
  unclaimed listing, logged in `listing_changes` as "story about blurb" (so imports stop refreshing
  that listing). Re-saving with the same blurb never touches the description again. Claimed listings
  keep their owner's text; the admin page says so. The rule is `aboutUpdate()` in `story-form.ts`.
- The story footer does not say the interviewer is an AI: the interview entry flow already tells the
  owner (David, 2026-11-29).
- Deleting a listing deletes its stories (FK cascade). `series` is free text until the series is named.

## Social and Google links

- `listings.social` (JSON) holds Facebook, Instagram, TikTok, YouTube, LinkedIn, and X links, set by
  the admin on `/admin/listings/<id>` or by a Plus or Featured owner on the listing form (owner changes
  to a published listing wait for review). It is the only set of social links: `social_url` is unused
  since migration 0021. Basic hides the links and keeps them. Each link must be on that network's hosts
  (`src/lib/social.ts`). An admin save writes `listing_changes`, so later imports stop refreshing that
  listing's source fields.
- The Google link is built from `source_place_id` (Google Maps URLs, `query_place_id`). Rows whose
  id is Outscraper's `google_id` (`0x…:0x…`) get no Google link.
- Clicks on these links count as traffic kind `social`.
