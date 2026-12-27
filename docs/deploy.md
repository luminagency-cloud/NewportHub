## Deploy (Cloudflare Workers)

Production is the Worker `newporthub` with Custom Domain newporthub.com (`routes` in
`wrangler.toml`; deploy creates the DNS record and certificate). D1 `newporthub`, R2
`newporthub-media`, and the adapter's `SESSION` KV already exist.

**Every push to `main` deploys by itself.** Cloudflare Workers Builds (Worker `newporthub` → Settings →
Build) runs `npm run deploy` on the pushed commit, with every step below, migrations included. A failed
check, test, or migration stops it and the live site stays as it was. Build logs are in the same place
in the Cloudflare dashboard. The footer shows the live version and commit.

To deploy by hand instead, use a machine with `npx wrangler login` done:

```sh
npm run deploy      # scripts/deploy.mjs: git pull, npm ci, then scripts/deploy-steps.ts
```

`scripts/deploy-steps.ts` stops at the first failing step: Cloudflare login check → `npm run check` →
`npm test` → remote migrations → remote category seed (add-only) → build → `wrangler deploy` →
smoke test (`/`, `/sitemap.xml`, `/robots.txt` must return 200). Checks and tests run before
anything remote changes. Stop `npm run dev`/`preview` first: on Windows `npm ci` cannot replace
files they hold open. Secrets are not part of it (`npx wrangler secret list` shows names).

- Migrations go first. Keep them additive (new tables/columns with constant defaults), so the code
  still running during the deploy keeps working. SQLite cannot add a column whose default is an
  expression such as `unixepoch()`.
- Rollback: `npx wrangler rollback` restores the previous Worker version (code only). Migrations are
  not rolled back, which is why they must be additive.
- Logs: `npx wrangler tail --format pretty`.
- Secret changes redeploy the Worker by themselves; no build needed.
- The importer refuses `data/sample-outscraper.csv` with `--remote` (fictional data).
- First-ever setup (done 2026-10-18, kept for rebuilding from scratch): `npx wrangler d1 create
  newporthub` → id into `wrangler.toml`; `npx wrangler r2 bucket create newporthub-media`.

`npm run preview` passes `--local-upstream 127.0.0.1:8787`: without it, wrangler dev rewrites the
request host to the custom domain in `routes`, and the site treats local requests as live ones
(no local sign-in codes, no `DEV_ADMIN_EMAIL`).

## Deploying and rolling back across migration 0017 (plan rename)

0017 renames stored plan values, so it is the one migration that is not purely additive: older code
does not know `basic`. Deploy it at a quiet time.

- Before the first deploy that includes it, back up:
  `npx wrangler d1 export DB --remote --output <file outside the repo>.sql`.
- To roll back to code older than 2.15.0: `npx wrangler rollback`, then
  `npx wrangler d1 execute DB --remote --file drizzle/rollback/0017_down.sql`.
- Before deploying the new code again:
  `npx wrangler d1 execute DB --remote --file drizzle/rollback/0017_up_again.sql`.
