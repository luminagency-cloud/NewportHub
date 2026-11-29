/** The real billing, admin, and post code against a test database (see test-d1.ts). */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, test } from 'node:test';
import { setupTestEnv } from './test-d1.ts';

// A stand-in for Stripe's API: every subscription read returns one that is past due.
const stripeStub = createServer((req, res) => {
  const id = req.url!.split('/').pop()!.split('?')[0];
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ id, object: 'subscription', status: 'past_due', customer: 'cus_1', metadata: {}, cancel_at_period_end: false, items: { data: [] } }));
});
await new Promise<void>((done) => stripeStub.listen(0, '127.0.0.1', done));
after(() => void stripeStub.close());

const { sqlite, deleted } = setupTestEnv({
  STRIPE_SECRET_KEY: 'sk_test_x',
  STRIPE_API_BASE: `http://127.0.0.1:${(stripeStub.address() as { port: number }).port}`,
});
const one = (q: string) => sqlite.prepare(q).get() as Record<string, unknown>;

test('a failed payment drops to the free community plan, or Basic without one', async () => {
  const { handleEvent } = await import('./billing.ts');
  sqlite.exec(`
    INSERT INTO listings (id, slug, name, category_id, town_id, status, tier, comp_tier, stripe_subscription_id, subscription_status)
      VALUES (1, 'grant', 'Grant', 1, 1, 'published', 'featured', 'plus', 'sub_grant', 'active'),
             (2, 'paying', 'Paying', 1, 1, 'published', 'featured', NULL, 'sub_paying', 'active');
  `);
  for (const sub of ['sub_grant', 'sub_paying']) {
    await handleEvent({ type: 'invoice.payment_failed', data: { object: { parent: { subscription_details: { subscription: sub } } } } } as never);
  }
  assert.equal(one('SELECT tier FROM listings WHERE id = 1').tier, 'plus');
  assert.equal(one('SELECT tier FROM listings WHERE id = 2').tier, 'basic');
});

test('an admin photo change carries into a waiting owner edit', async () => {
  const { saveAdminListing } = await import('./admin-listings.ts');
  const { approveEdit } = await import('./admin.ts');
  sqlite.exec(`
    INSERT INTO listings (id, slug, name, category_id, town_id, status, tier, logo_r2_key, photos)
      VALUES (3, 'pics', 'Pics', 1, 1, 'published', 'plus', 'cover', '["a","b"]');
    INSERT INTO pending_edits (id, listing_id, user_id, user_email, changes, status)
      VALUES (1, 3, 'user_o', 'o@example.com', '{"photos":["a","b","c"]}', 'pending');
  `);
  const form = new FormData();
  form.append('removePhoto', 'a');
  const values = { name: 'Pics', categoryId: 1, townId: 1, suggestedCategory: null, suggestedTown: null, address: null, phone: null, website: null, email: null, description: null, hours: null, socialUrl: null, menuUrl: null, bookingUrl: null };
  const admin = { status: 'published' as const, tier: 'plus' as const, slug: 'pics', owner: '', featuredUntil: '', compPlus: false, ownerUserId: null, social: null };
  await saveAdminListing(3, values, admin, form, { id: 'admin', email: 'admin@example.com' });
  await approveEdit(1, 'admin');
  assert.equal(one('SELECT photos FROM listings WHERE id = 3').photos, '["b","c"]');
  assert.deepEqual(deleted, ['a']);
});
