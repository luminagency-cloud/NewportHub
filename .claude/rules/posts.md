---
paths:
  - "src/lib/post*"
  - "src/pages/events/**"
  - "src/pages/deals/**"
  - "src/pages/account/posts/**"
  - "src/pages/admin/posts/**"
  - "src/components/PostForm.astro"
  - "src/components/EventRow.astro"
  - "src/components/DealItem.astro"
  - "src/lib/admin-taxonomy.ts"
  - "src/pages/index.astro"
---

## Events and deals (LA-194, LA-364)
- One `posts` table, `kind` = `event` | `deal`. An event is one day (`end_date = start_date`);
  multi-day and recurring events are not modelled.
- **Visibility is `livePost()` in `src/lib/posts.ts`** (keep it the one place): approved, not over,
  any linked business published. An owner's post (`owner_user_id` set) also needs that person to still
  own the business and the business to be Plus or Featured. A downgrade hides posts; it never deletes
  them. Admin posts (`owner_user_id` null) need neither.
- Every owner save returns the post to review. Admin saves are live at once. An approval names the
  version it saw (`updated_at`, which every save moves forward), so a later edit is never approved unseen.
- Owners: 10 new posts a day, counted in `post_submissions` (one insert that checks and records), so
  deleting posts does not reset it.
- `/events/` shows 50 per page; the sitemap lists every event. Tests: `server-rules.test.ts` runs the
  real code on a migrated in-memory database (`test-d1.ts`); extend it for server rules.
- Home page: at most 4 events from the next 7 days (admin picks first, then soonest) and 3 deals. Empty
  sections are hidden, and the "this week" headline shows only when there are events. The home page
  teases; `/events/` is the calendar.
- Outside event sources need the publisher's permission first. Do not scrape their calendars.
- `posts.town_id` is a foreign key: town merge moves posts, town delete is refused while any use it.
- Images: R2 `posts/<uuid>.<ext>`, 2 MB.
