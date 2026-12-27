## Environment

| Variable | Where | Notes |
|---|---|---|
| `RESEND_API_KEY` | `npx wrangler secret put RESEND_API_KEY`; optional in `.dev.vars` | secret. Sends sign-in codes. Missing in production: `/login` says sign-in is not available (503) and the rest of the site works |
| `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` | `wrangler.toml` `[vars]` | the Cloudflare Access application in front of `/admin` |
| `DEV_ADMIN_EMAIL` | `.dev.vars` only | makes you this admin on localhost; ignored on any other host |
| `STRIPE_SECRET_KEY` | `.dev.vars`; `npx wrangler secret put STRIPE_SECRET_KEY` | secret; `sk_test_…` locally |
| `STRIPE_WEBHOOK_SECRET` | `.dev.vars` (from `stripe listen`); secret in production (from the dashboard endpoint) | secret |
| `STRIPE_PRICE_PLUS_MONTHLY`, `STRIPE_PRICE_PLUS_YEARLY` | `wrangler.toml` `[vars]`; `.dev.vars` overrides locally | Live Plus $15/month and $149/year price ids |
| `STRIPE_PRICE_FEATURED_MONTHLY`, `STRIPE_PRICE_FEATURED_YEARLY` | `wrangler.toml` `[vars]`; `.dev.vars` overrides locally | Live Featured $39/month and $350/year price ids |
| `STRIPE_COUPON_COMMUNITY` | optional Worker var | coupon id: Featured discount for free community Plus |
| `STRIPE_API_BASE` | `.dev.vars` only | test-only mock API base; ignored for live keys |

See `.dev.vars.example`. `.dev.vars` is gitignored. Run `npm run cf-typegen` after adding variables.

**Owner sign-in** (`src/lib/signin.ts`): the owner enters an email, gets a six-digit code from
`signin@newporthub.com` through Resend, and enters it at `/login`. The first time creates the account
(`users`). A code works for 10 minutes, for 5 guesses, only in the browser that asked for it. Limits:
5 codes an hour and 10 a day per email, 20 an hour per visitor. A session lasts 30 days. The database holds only
hashes of codes and session cookies. The daily Cron Trigger deletes old codes and ended sessions.

**Admin sign-in** (`src/lib/access.ts`): Cloudflare Access guards `newporthub.com/admin` (Zero Trust →
Access → Applications → "NewportHub admin"). Who gets in is the "Admin emails" policy there, shared with the
interviewer's admin. The Worker checks the Access token itself as well, so `/admin` is a 404 if the
application is removed. Deleting and re-creating the application changes its audience tag: update `ACCESS_AUD`.

**Locally:** leave `RESEND_API_KEY` empty and the code is printed in the dev server's log. Set
`DEV_ADMIN_EMAIL` to open `/admin`.
