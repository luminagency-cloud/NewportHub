import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aboutUpdate, dateToDay, dayToDate, paragraphs, parseListingRef, parseStoryForm } from './story-form.ts';

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};
const base = { listing: 'corner-cafe-newport', title: 'Coffee at the corner', summary: 'Twenty years of mornings.', body: 'One.\r\n\r\nTwo.' };

test('parseStoryForm accepts a draft without owner approval', () => {
  const r = parseStoryForm(form({ ...base, status: 'draft' }));
  assert.deepEqual(r.errors, []);
  assert.equal(r.values.body, 'One.\n\nTwo.');
  assert.equal(r.values.slug, '');
  assert.equal(r.values.pullQuote, null);
});

test('parseStoryForm will not publish without the owner approval date', () => {
  const r = parseStoryForm(form({ ...base, status: 'published' }));
  assert.ok(r.errors.some((e) => /owner has approved/.test(e)));
  const ok = parseStoryForm(form({ ...base, status: 'published', ownerApprovedOn: '2026-11-20' }));
  assert.deepEqual(ok.errors, []);
});

test('parseStoryForm requires the main fields and checks the date and status', () => {
  const r = parseStoryForm(form({ status: 'live', ownerApprovedOn: '2026-13-45' }));
  assert.equal(r.errors.length, 6);
  assert.equal(r.values.ownerApprovedOn, null);
});

test('parseStoryForm slugifies the URL name', () => {
  assert.equal(parseStoryForm(form({ ...base, slug: 'Coffee & Corners!' })).values.slug, 'coffee-and-corners');
});

test('parseListingRef reads ids, slugs, and listing links', () => {
  assert.deepEqual(parseListingRef('42'), { id: 42 });
  assert.deepEqual(parseListingRef('Corner-Cafe-Newport'), { slug: 'corner-cafe-newport' });
  assert.deepEqual(parseListingRef('https://newporthub.com/listing/corner-cafe-newport?x=1'), { slug: 'corner-cafe-newport' });
  assert.equal(parseListingRef('0'), null);
  assert.equal(parseListingRef('not a slug'), null);
});

test('paragraphs splits on blank lines only', () => {
  assert.deepEqual(paragraphs('A\nstill A\n\n\nB\r\n\r\n  \n'), ['A\nstill A', 'B']);
});

test('approval day round-trips without shifting', () => {
  assert.equal(dateToDay(dayToDate('2026-11-20')), '2026-11-20');
  assert.equal(dateToDay(null), null);
});

test('parseStoryForm keeps the About blurb, empty as null', () => {
  assert.equal(parseStoryForm(form({ ...base, status: 'draft' })).values.about, null);
  assert.equal(parseStoryForm(form({ ...base, status: 'draft', about: ' Family bakery since 1987. ' })).values.about, 'Family bakery since 1987.');
});

test('aboutUpdate: the blurb replaces an unclaimed description when the story goes live or the blurb changes', () => {
  const unclaimed = { claimed: false, description: 'Old text' };
  const live = (about: string | null) => ({ live: true, about });
  // Goes live with a blurb.
  assert.equal(aboutUpdate({ before: null, after: live('New'), listing: unclaimed }), 'replace');
  assert.equal(aboutUpdate({ before: { live: false, about: 'New' }, after: live('New'), listing: unclaimed }), 'replace');
  // Blurb changed on a live story.
  assert.equal(aboutUpdate({ before: live('Old blurb'), after: live('New'), listing: unclaimed }), 'replace');
  // Re-saved with the same blurb: a later edit of the description stays.
  assert.equal(aboutUpdate({ before: live('New'), after: live('New'), listing: unclaimed }), null);
  // Not live, no blurb, or already the description.
  assert.equal(aboutUpdate({ before: null, after: { live: false, about: 'New' }, listing: unclaimed }), null);
  assert.equal(aboutUpdate({ before: null, after: live(null), listing: unclaimed }), null);
  assert.equal(aboutUpdate({ before: null, after: live('Old text'), listing: unclaimed }), null);
  // Claimed listings keep the owner's text.
  assert.equal(aboutUpdate({ before: null, after: live('New'), listing: { claimed: true, description: 'Owner text' } }), 'claimed');
});
