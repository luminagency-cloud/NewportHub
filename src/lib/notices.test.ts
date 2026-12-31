/** Who gets an email when, from the real claim, review and post code (see test-d1.ts). */
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { setupTestEnv } from './test-d1.ts';

const { sqlite, sent } = setupTestEnv({ NOTIFY_TO: 'admin@example.com', REPLY_TO: 'box@example.com' });
const { createClaim, getListing } = await import('./owner.ts');
const { approveClaim, approveListing, rejectClaim, rejectListing } = await import('./admin.ts');
const { getPost, postVersion, reviewPost, savePost } = await import('./posts.ts');

const joe = { id: 'user_joe', email: 'joe@gmail.com' };
const ann = { id: 'user_ann', email: 'ann@gmail.com' };
const mail = () => sent.splice(0).map((m) => `${m.to}: ${m.subject}`);
sqlite.exec(`
  INSERT INTO users (id, email) VALUES ('user_joe', 'joe@gmail.com'), ('user_ann', 'ann@gmail.com');
  INSERT INTO listings (id, slug, name, category_id, town_id, status, tier, website, owner_user_id) VALUES
    (1, 'cafe', 'Cafe <One>', 1, 1, 'published', 'plus', 'https://cafe.example.com', NULL),
    (2, 'shop', 'Shop', 1, 1, 'pending', 'basic', NULL, 'user_joe'),
    (3, 'inn', 'Inn', 1, 1, 'pending', 'basic', NULL, 'user_joe');
`);
beforeEach(() => void sent.splice(0));

test('a claim tells the admin, and the decision tells everyone who claimed', async () => {
  const cafe = (await getListing(1))!;
  await createClaim(joe, cafe, 'I am\nthe <b>owner</b>');
  const [first] = sent;
  assert.equal(first!.to, 'admin@example.com');
  assert.equal(first!.replyTo, 'box@example.com');
  assert.ok(first!.html.includes('the &lt;b&gt;owner&lt;/b&gt;') && !first!.html.includes('<b>owner'), 'what people type is escaped');
  assert.ok(first!.text.includes('https://newporthub.com/admin'));
  await createClaim(ann, cafe, null);
  mail();

  await rejectClaim(2, 'a');
  assert.deepEqual(mail(), ['ann@gmail.com: Your claim on Cafe <One>']);
  sqlite.exec("UPDATE claims SET status = 'pending' WHERE id = 2");
  await approveClaim(1, 'a');
  assert.deepEqual(mail(), ['joe@gmail.com: Cafe <One> is yours to manage', 'ann@gmail.com: Your claim on Cafe <One>']);
  await approveClaim(1, 'a');
  assert.deepEqual(mail(), [], 'a second click sends nothing');
});

test('a new listing: the owner hears the answer', async () => {
  const form = new FormData();
  form.set('categoryId', '1');
  form.set('townId', '1');
  await approveListing(2, form);
  await rejectListing(3);
  assert.deepEqual(mail(), ['joe@gmail.com: Shop is on NewportHub', 'joe@gmail.com: Your listing for Inn']);
});

test('an event: one email to the admin however often it is edited, then the answer to the owner', async () => {
  const day = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
  const input = (title: string) => ({
    values: { kind: 'event', title, details: 'd', startDate: day, endDate: day, startTime: null, endTime: null, venue: null, address: null, townId: 1, link: null, code: null },
    listingId: 1, image: null, removeImage: false,
  }) as never;
  const made = (await savePost(undefined, input('Jazz'), { admin: false, userId: 'user_joe' })) as { id: number };
  await savePost((await getPost(made.id))!.post, input('Jazz night'), { admin: false, userId: 'user_joe' });
  assert.deepEqual(mail(), ['admin@example.com: Event to review: Jazz']);
  const seen = (await getPost(made.id))!.post;
  await reviewPost(made.id, postVersion(seen), 'rejected', 'Add a start time');
  assert.ok(sent[0]!.text.includes('Add a start time'));
  assert.deepEqual(mail(), ['joe@gmail.com: About “Jazz night”']);
});
