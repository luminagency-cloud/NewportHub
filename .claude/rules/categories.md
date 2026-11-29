---
paths:
  - "src/lib/categor*"
  - "src/lib/admin-taxonomy.ts"
  - "src/data/taxonomy*"
  - "src/pages/[[]slug]/**"
  - "src/pages/admin/categories/**"
  - "src/pages/admin/towns/**"
  - "src/components/Categor*"
  - "scripts/**"
---

## Categories

- Two levels. **Parents** (`parent_id` null) always have a page. **Subcategories** belong to one
  parent. A listing points at a subcategory, or at a parent ("Other <parent>", no label).
- A subcategory gets its own page (`broken_out = 1`) at `BREAKOUT_AT` (5) published listings and
  loses it below `COLLAPSE_BELOW` (3); in between it keeps its state. While not broken out, its URL
  301-redirects to the parent (and `/sub/town/` to `/parent/town/`), it is not in the sitemap, and
  its listings show on the parent page with the subcategory as the card label.
- **Run `refreshBreakouts()` after anything that publishes, unpublishes, or re-categorises a
  listing** (admin approvals do; the import runs the same SQL). Forgetting it leaves pages stale.
- Slugs are flat and share one namespace with towns (slug-clash triggers). Nested URLs would clash
  with `/category/town/`.
- **Imports file on the parent only** (a subcategory alias hit files on its parent). Choosing a
  subcategory is a Plus/Featured feature (LA-190). The Basic owner form lists parents, and the
  listing's current subcategory when it already has one. A Basic save cannot move onto a different
  subcategory; a new Basic listing that submits one is filed on that subcategory's parent. Downgrading
  does not clear the subcategory.
- **The owner picker only offers categories with published listings** (a parent counts its
  subcategories), plus the listing's current one. New categories come in through "suggest a new
  category"; the admin approval picker shows the full tree.
- Import mapping lives in `category_aliases` (lower-cased source name → category). Unknown source
  categories are not imported; they are recorded in `import_unmapped` and shown on
  `/admin/categories`.
- **Admin changes** (`/admin/categories`, `/admin/towns`) go live at once. A slug that stops being
  used (rename, merge, delete) goes into `retired_slugs` with its target category or town: the old
  URL (and `/old/town/`) 301s to the target's current slug; no target (a deleted parent or town) is
  a 404. Creating a category or town with a retired slug drops the retired row. Merge moves listings,
  aliases, open owner edits, and old URLs; delete needs no listings, no subcategories, and no open
  owner edit using it. Merges do not write `listing_changes` (that would stop imports refreshing them).
- The category seed and the importer never re-create a retired slug: aliases resolve to where the
  category went, and import rows for a merged service town go to the target town (deleted: skipped).
- **Icons:** `categories.icon` holds a key from `CATEGORY_ICONS` (picked in admin). A subcategory
  without one shows its parent's. The seed fills a parent's icon from `taxonomy.ts` only while it is
  null. New icons: add them to `CATEGORY_ICONS` (Lucide names).
- `src/data/taxonomy.ts` seeds a fresh database (`npm run seed:categories:*`, add-only). Its tests
  check that no alias maps twice and no slug clashes with a town or reserved route.
