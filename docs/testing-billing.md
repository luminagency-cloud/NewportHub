### Testing billing locally with the Stripe CLI

The steps follow the Stripe CLI docs.

1. Test-mode keys in `.dev.vars`: `STRIPE_SECRET_KEY=sk_test_…`, and the four
   `STRIPE_PRICE_PLUS_MONTHLY`, `STRIPE_PRICE_PLUS_YEARLY`, `STRIPE_PRICE_FEATURED_MONTHLY`,
   `STRIPE_PRICE_FEATURED_YEARLY` (test-mode price or product ids). `.dev.vars` overrides the live
   ids in `wrangler.toml`. Leave `STRIPE_API_BASE` unset.
2. `stripe login`, then `stripe listen --forward-to http://127.0.0.1:8787/api/stripe/webhook`.
   It prints a `whsec_…` secret: put it in `.dev.vars` as `STRIPE_WEBHOOK_SECRET`.
3. In another terminal: `npm run preview` (rebuilds and serves http://127.0.0.1:8787).
4. Sign in as the owner of a published listing → My listings → Upgrade. Pay with card
   `4242 4242 4242 4242`, any future expiry, any CVC. The `stripe listen` window should show
   `checkout.session.completed` → `[200]`, and the dashboard shows the new plan.
5. Manage billing → switch plan or cancel → `customer.subscription.updated` / `.deleted` → tier
   follows. Immediate cancel from the CLI: `stripe subscriptions cancel sub_…`.
6. Failed payment: in the portal set card `4000 0000 0000 0341` (attaches, then every charge fails)
   and let the next invoice be charged (a Stripe test clock advances time) → `invoice.payment_failed`
   → listing drops to Basic, dashboard says "Payment failed".
7. `stripe trigger <event>` makes its own unrelated objects: expect `200 … no listing found` in the
   logs. Useful to check plumbing, not tier changes.

Without a Stripe account, `STRIPE_API_BASE=http://127.0.0.1:12111` (honoured only with an
`sk_test_` key) points the SDK at a local mock API, and events can be signed by hand:
`Stripe-Signature: t=<unix>,v1=<hex HMAC-SHA256 of "<t>.<raw body>" keyed with STRIPE_WEBHOOK_SECRET>`.
