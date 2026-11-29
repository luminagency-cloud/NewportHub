---
paths:
  - "src/lib/billing*"
  - "src/lib/featured*"
  - "src/pages/api/stripe/**"
  - "src/pages/account/**"
  - "src/worker.ts"
  - "wrangler.toml"
---

## Billing (Stripe)

- Plus and Featured are Stripe subscriptions, one per listing. Price amounts are fixed on the
  plan page (Plus $15/$149, Featured $39/$350). The live price ids are plain `[vars]` in
  `wrangler.toml` (NewportHub account `acct_1UVVEACQlLtUg0Tw`): `STRIPE_PRICE_PLUS_MONTHLY`,
  `STRIPE_PRICE_PLUS_YEARLY`, `STRIPE_PRICE_FEATURED_MONTHLY`, and `STRIPE_PRICE_FEATURED_YEARLY`.
  A value may instead be a product id (`prod_…`), which uses that product's active price for the
  same interval. A plan/interval with no id is not offered. Local `.dev.vars` overrides the live ids.
- **Choose plan** (published listings only) → Checkout in subscription mode for the selected
  interval. `metadata` and `subscription_data.metadata` carry `listing_id`, so every later
  subscription event names its listing. A listing that already has a live subscription goes to the
  portal instead. One Stripe customer per owner (reused across their listings), so one portal
  shows all plans.
- **One open checkout per listing.** `listings.checkout_session_id` holds the last Checkout session.
  Starting a checkout reuses it while it is open for the same tier (two tabs or a double click land
  on the same session, which completes once), expires it if it is open for another tier, and claims
  the column with a conditional update so two simultaneous requests can't both start one
  (`checkoutAction` in `billing-tier.ts`).
- **Webhook** `/api/stripe/webhook` verifies the signature on the raw body. Handled:
  `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`,
  `invoice.payment_failed`. Every handler re-reads the subscription from Stripe and derives the tier
  (`tierForSubscription`): `active`/`trialing` on a configured price → that tier (Featured wins
  over Plus; month and year are the same tier), anything else → `basic`. So late, duplicate, or
  out-of-order events still end correct. `invoice.payment_failed`
  downgrades at once; a successful retry restores the tier through `customer.subscription.updated`.
- **Free Featured** (owners whose story is approved, LA-325): the admin sets plan `featured` by hand on
  a listing with no Stripe subscription. `featured_until` is its last day (YYYY-MM-DD, New York,
  inclusive); left empty on save it becomes six months from today (`FREE_FEATURED_MONTHS`). The
  Cron Trigger in `wrangler.toml` (daily 10:00 UTC) runs `src/worker.ts` → `endFreeFeatured()`,
  which sets the plan back to `basic` the morning after and logs it in `listing_changes` as user
  `system`. A live subscription means Stripe owns the plan: no end date, never reset by the job, and
  every Stripe sync clears `featured_until`. Run the job locally after a build: `npx wrangler dev
  --test-scheduled`, then `curl -X POST -H 'content-type: application/json' -d '{"cron":"0 10 * * *"}'
  'http://127.0.0.1:8787/cdn-cgi/local/explorer/api/local/scheduled?worker=newporthub'`.
- **Never delete or unpublish a listing for billing reasons.** Billing only changes `tier` and the
  `stripe_*` / `subscription_status` / `current_period_end` / `cancel_at_period_end` columns.
- Response codes: 400 bad signature, 500 handler error (Stripe retries), 200 applied or ignored,
  503 billing not configured.
- **Stripe dashboard setup (production, NewportHub's own Stripe account `acct_1UVVEACQlLtUg0Tw`):**
  the four live prices are already created and their ids are the `[vars]` in `wrangler.toml`
  (Plus $15/month, Plus $149/year, Featured $39/month, Featured $350/year). Still set by hand:
  `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` on the Worker, Customer portal
  (Settings → Billing → Customer portal) allowing cancel and switching between Plus and Featured
  and between monthly and yearly, and a webhook endpoint `https://newporthub.com/api/stripe/webhook`
  with the four events above — its signing secret is `STRIPE_WEBHOOK_SECRET`. Use the same API
  version as the SDK (`stripe` v23 → `2026-09-30.endive`); the code reads invoice → subscription
  from `invoice.parent.subscription_details` and period end from subscription items.
