# NewportHub

Local business directory for Newport County, Rhode Island. Domain: newporthub.com.

**Unfinished work lives in Linear only**: project **NewportHub** (P-LA-12) in team Luminagency
(key `LA`), https://linear.app/luminagency/project/newporthub-be4355a41506. Current umbrella issue: LA-187.
New NewportHub issues go in that project. Read the relevant issues before starting work.
Do not keep a to-do list, roadmap, or "not built yet" notes in this repository. When work is done,
update or close the Linear issue; when new work is found, add it there. If Linear cannot be reached,
say so loudly and do not fall back to a file in the repo.

## Where the details are
Rules for one area live in `.claude/rules/` and load when you work on matching files: billing, plans
(and free community Plus), events and deals (posts), categories, owners and moderation, ads and
traffic, stories and social links, SEO, import. Read the one you need if you are planning before
opening files. Read these when relevant: `docs/layout.md` (what each file does),
`docs/environment.md` (variables, testing sign-in), `docs/testing-billing.md`, `docs/deploy.md`.
Put new detail in those files, not here: keep this file under about 100 lines.

## Stack

- **Astro 7** with `@astrojs/cloudflare` (v14). `output: 'server'`; a page opts into static output
  with `export const prerender = true` (only `404.astro` today — data pages read D1 per request so
  approvals show up without a rebuild).
- **Cloudflare Workers** runtime. Bindings in `wrangler.toml`:
  - `DB` — D1 (SQLite), accessed through **Drizzle ORM**.
  - `MEDIA` — R2 bucket for logos and banner images, served by `src/pages/media/[...key].ts`.
  - `SESSION` — KV, added automatically by the adapter (Astro sessions). Unused so far; the
    adapter provisions it on first deploy.
- **Sign-in** is our own: owners get a code by email (`src/lib/signin.ts`, sent through Resend); admins
  come through Cloudflare Access (`src/lib/access.ts`). `src/middleware.ts` sets `Astro.locals.user` and
  `Astro.locals.admin` and guards the routes. See `docs/environment.md`.
- **Tailwind CSS 4** via `@tailwindcss/vite` (`src/styles/global.css`).
- **TypeScript 6, strict** (`astro/tsconfigs/strict` + `noUncheckedIndexedAccess`). Not TS 7:
  `astro check` refuses TS 7.0, and Astro's TS 7 path (`@astrojs/ts-content-mapper`) needs TS 7.1+.

## Conventions

- **Every commit bumps the version** in `package.json` (at least a patch:
  `npm version patch --no-git-tag-version`, which also updates `package-lock.json`). Minor for new
  features, major for breaking changes. Include the bump in the same commit as the change.
  If the version is higher than expected, the owner bumped it by hand: bump from there, no comment.

- **Bindings:** `import { env } from 'cloudflare:workers'`. `Astro.locals.runtime.env` no longer
  exists (removed in Astro 6). Run `npm run cf-typegen` after editing `wrangler.toml`.
- **Category and town slugs share one URL level.** A slug must not exist in both tables, and must
  not be a reserved route. Migration `0001_slug_guards.sql` enforces this with triggers; the
  reserved list there must match `RESERVED_SLUGS` in `src/lib/slug.ts`. Adding a new top-level
  route (e.g. `/pricing`) → add it to both places (new migration for the triggers).
- **Public queries only show `status = 'published'`.** Sort order is tier (featured, plus,
  basic) then name — keep the `tierRank` expression in `queries.ts` as the one place for this.
  Category pages are the exception: a Featured row (all Featured in that category, shuffled
  per view), then Plus and Featured cards, then Basic rows. See `categoryPageListings`.
- **Not found:** `return new Response(null, { status: 404 })` from the page frontmatter. Do not use
  `Astro.rewrite('/404')` — the 404 page is prerendered and the rewrite fails at runtime.
- **Hours** are stored as JSON: `{ "Monday": [{ "open": "09:00", "close": "17:00" }], "Sunday": [] }`.
  Empty array = closed. Missing day = unknown. 24-hour = `00:00`–`23:59`.
- **Timestamps** are unix seconds (`integer` with `mode: 'timestamp'`).
- **Schema changes:** edit `src/db/schema.ts` → `npm run db:generate` → review the SQL →
  `npm run db:migrate:local`. Hand-written SQL (triggers etc.): `npx drizzle-kit generate --custom --name <name>`.
- Scripts run in Node and have their own `scripts/tsconfig.json`; app code must not import `node:*`.
- **Tests:** `npm test` runs `src/lib/*.test.ts` with Node's test runner (pure functions only).
- **D1 enforces foreign keys.** drizzle-kit's table-rebuild migrations emit `PRAGMA foreign_keys=OFF`,
  which does not work on D1. `PRAGMA defer_foreign_keys = on` does not stop `ON DELETE CASCADE`
  either: dropping a parent still deletes `slug_redirects` and `listing_stats`, and a `claims` or
  `pending_edits` row fails the commit. Add columns in place when those rows must survive
  (`0017_plan_tiers.sql` does). Check a generated `INSERT … SELECT` (in 0002 it selected new
  columns from the old table). Test a rebuild migration on a seeded local DB before applying it remotely.

## Commands

```sh
npm install
npm run db:migrate:local                  # create/upgrade local D1 (.wrangler/state)
npm run seed:local                        # import data/sample-outscraper.csv
npm run seed:categories:local            # category tree + aliases from src/data/taxonomy.ts (run before importing)
npm run import:local -- path/to/export.xlsx   # import a real Outscraper export (.xlsx or .csv); import:remote for production
npm run outscraper:queries                # Outscraper query list (add -- --test for the 4-query test)

npm run dev                               # astro dev, http://localhost:4321 (uses local D1/R2)
npm run preview                           # astro build + wrangler dev, http://127.0.0.1:8787 (production-like)
npm test                                  # unit tests
npm run check                             # astro check + typecheck scripts

npx wrangler d1 execute DB --local --command "SELECT count(*) FROM listings"
npx wrangler r2 object put newporthub-media/logos/x.png --local --file ./x.png
```

**A push to `main` deploys to production**, remote migrations first (read `docs/deploy.md`). `npm run deploy` does the same by hand.
