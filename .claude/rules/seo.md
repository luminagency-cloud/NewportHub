---
paths:
  - "src/layouts/**"
  - "src/pages/sitemap.xml.ts"
  - "src/pages/robots.txt.ts"
  - "src/lib/queries.ts"
---

## SEO

- `Base.astro` emits canonical, description (trimmed to ~160 chars), Open Graph, and Twitter card
  tags. `canonicalPath` drops query strings except `?page=N` for N > 1 (each page of a list is its
  own canonical). `ogImage` defaults to `/og-default.png`; listing pages pass their logo.
- `/sitemap.xml` lists home, categories, towns, category+town pairs, and listings — only those with
  published listings, so empty combinations and pending listings never appear. One file is fine up
  to 50,000 URLs; switch to a sitemap index before that.
- `/robots.txt` disallows account, admin, api, go, login, signup, and claim pages, and points to the
  sitemap. Private pages also send `noindex`.
