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

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const values = (title: string) => ({ kind: 'event' as const, title, details: 'd', startDate: day(1), endDate: day(1), startTime: '18:00', endTime: null, venue: 'v', address: null, townId: 1, link: null, code: null });
const input = (title: string, listingId: number | null) => ({ values: values(title), listingId, image: null, removeImage: false });
const titles = async () => (await (await import('./posts.ts')).liveEvents()).rows.map((r) => r.post.title).sort();

test('which events show', async () => {
  sqlite.exec(`
    DELETE FROM posts;
    INSERT INTO listings (id, slug, name, category_id, town_id, status, tier, owner_user_id) VALUES
      (10, 'paid', 'Paid', 1, 1, 'published', 'plus', 'user_a'),
      (11, 'basic', 'Basic', 1, 1, 'published', 'basic', 'user_a'),
      (12, 'hidden', 'Hidden', 1, 1, 'hidden', 'plus', 'user_a');
  `);
  const add = (title: string, listing: number | null, owner: string | null, status = 'approved', offset = 1) =>
    sqlite.prepare("INSERT INTO posts (kind, title, details, start_date, end_date, town_id, listing_id, owner_user_id, status) VALUES ('event', ?, 'd', ?, ?, 1, ?, ?, ?)").run(title, day(offset), day(offset), listing, owner, status);
  add('admin', null, null);
  add('paid owner', 10, 'user_a');
  add('basic owner', 11, 'user_a');
  add('former owner', 10, 'user_b');
  add('hidden business', 12, null);
  add('pending', null, null, 'pending');
  add('over', null, null, 'approved', -2);
  assert.deepEqual(await titles(), ['admin', 'paid owner']);
});

test('an approval only applies to the version the admin saw', async () => {
  const { getPost, postVersion, reviewPost, savePost } = await import('./posts.ts');
  const made = await savePost(undefined, input('first', 10), { admin: false, userId: 'user_a' });
  assert.ok('id' in made);
  const seen = (await getPost(made.id))!.post;
  await savePost(seen, input('changed', 10), { admin: false, userId: 'user_a' });
  assert.equal(await reviewPost(made.id, postVersion(seen), 'approved', null), false);
  assert.equal(await reviewPost(made.id, postVersion((await getPost(made.id))!.post), 'approved', null), true);
});

test('deleting posts does not reset the daily limit', async () => {
  const { deletePost, getPost, savePost } = await import('./posts.ts');
  sqlite.exec('DELETE FROM post_submissions');
  const results = [];
  for (let i = 0; i < 11; i++) {
    const r = await savePost(undefined, input(`n${i}`, 10), { admin: false, userId: 'user_a' });
    if ('id' in r) await deletePost((await getPost(r.id))!.post);
    results.push('id' in r);
  }
  assert.deepEqual(results, [...Array(10).fill(true), false]);
});

test('deleting a business deletes its event pictures', async () => {
  const { deleteAdminListing } = await import('./admin-listings.ts');
  sqlite.exec("UPDATE posts SET image_r2_key = 'posts/pic' WHERE title = 'paid owner'");
  await deleteAdminListing(10, { id: 'admin', email: 'a@example.com' });
  assert.ok(deleted.includes('posts/pic'));
});
