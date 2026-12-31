## Environment

| Variable | Where | Notes |
|---|---|---|
| `NOTIFY_TO` | `npx wrangler secret put NOTIFY_TO` | where admin notices go. Empty: none are sent |
| `REPLY_TO` | `npx wrangler secret put REPLY_TO` | the mailbox replies go to. Empty: replies go to the sending address, which nobody reads |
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
`signin@newporthub.com`, and enters it at `/login`. The first time creates the account
(`users`). A code works for 10 minutes, for 5 guesses, only in the browser that asked for it. Limits:
5 codes an hour and 10 a day per email, 20 an hour per visitor. A session lasts 30 days. The database holds only
hashes of codes and session cookies. The daily Cron Trigger deletes old codes and ended sessions.

**Admin sign-in** (`src/lib/access.ts`): Cloudflare Access guards `newporthub.com/admin` (Zero Trust →
Access → Applications → "NewportHub admin"). Who gets in is the "Admin emails" policy there, shared with the
interviewer's admin. The Worker checks the Access token itself as well, so `/admin` is a 404 if the
application is removed. Deleting and re-creating the application changes its audience tag: update `ACCESS_AUD`.

**Email** (`src/lib/email.ts`): everything goes out through Cloudflare Email Service, the `EMAIL` binding in
`wrangler.toml`. Sending needs no key: newporthub.com is set up for it in Cloudflare (Email Service → Email
Sending), with its records on `cf-bounce.newporthub.com`. Receiving is separate: the domain's MX is Stackmail,
where the mailboxes are. Email Routing must stay off, because it would replace that MX. The account has a daily
sending limit shared by all sites; mail to a destination address verified in Cloudflare does not count.

- To the admin (`NOTIFY_TO`): a claim, a new business, changes to review, an event or deal, a request for the
  free community plan. One email per item, not one per edit while it waits.
- To the owner: the decision on each of those.
- Notices go out after the page answers. One that fails is logged and nothing else changes.

**Locally:** the sign-in code is printed in the dev server's log, and other email is written to files that
`wrangler dev` names in its log. Set `DEV_ADMIN_EMAIL` to open `/admin`.
