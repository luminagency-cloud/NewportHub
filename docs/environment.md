## Environment

| Variable | Where | Notes |
|---|---|---|
| `PUBLIC_CLERK_PUBLISHABLE_KEY` | `.dev.vars` locally; Worker var/secret in production | public |
| `CLERK_SECRET_KEY` | `.dev.vars`; `npx wrangler secret put CLERK_SECRET_KEY` | secret |
| `ADMIN_USER_IDS` | `.dev.vars`; `npx wrangler secret put ADMIN_USER_IDS` | Clerk user ids |
| `STRIPE_SECRET_KEY` | `.dev.vars`; `npx wrangler secret put STRIPE_SECRET_KEY` | secret; `sk_test_…` locally |
| `STRIPE_WEBHOOK_SECRET` | `.dev.vars` (from `stripe listen`); secret in production (from the dashboard endpoint) | secret |
| `STRIPE_PRICE_PLUS_MONTHLY`, `STRIPE_PRICE_PLUS_YEARLY` | `wrangler.toml` `[vars]`; `.dev.vars` overrides locally | Live Plus $15/month and $149/year price ids |
| `STRIPE_PRICE_FEATURED_MONTHLY`, `STRIPE_PRICE_FEATURED_YEARLY` | `wrangler.toml` `[vars]`; `.dev.vars` overrides locally | Live Featured $39/month and $350/year price ids |
| `STRIPE_COUPON_COMMUNITY` | optional Worker var | coupon id: Featured discount for free community Plus |
| `STRIPE_API_BASE` | `.dev.vars` only | test-only mock API base; ignored for live keys |

The names are Astro's: `PUBLIC_CLERK_PUBLISHABLE_KEY`, not the `NEXT_PUBLIC_…` name the Clerk
dashboard shows for Next.js (a key under that name is ignored). See `.dev.vars.example`. `.dev.vars` is gitignored. Run `npm run cf-typegen` after adding variables.

**Live keys only in production.** The live site needs a Clerk production instance (`pk_live_…`, `sk_live_…`).
It ignores `pk_test_…` keys: public pages load signed out, and sign-in pages show "temporarily unavailable".
The site ran on a test instance until that instance disappeared in December 2026 (LA-418).

**Testing auth locally:** Clerk sign-up shows a bot check (Cloudflare Turnstile) in headless
browsers. Do not try to get past it. Create test users with the Clerk Backend API instead
(`POST https://api.clerk.com/v1/users` with `email_address` and `skip_password_requirement` —
emails created this way are verified) and sign in with a sign-in token
(`POST /v1/sign_in_tokens`, then open `/login?__clerk_ticket=<token>`). Use a dev instance only.
