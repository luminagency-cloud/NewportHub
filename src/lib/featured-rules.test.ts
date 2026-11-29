import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, featuredUntilOnSave, freeFeaturedEnded, freeFeaturedUntil, isDay } from './featured-rules.ts';

test('isDay accepts real dates only', () => {
  assert.equal(isDay('2026-11-28'), true);
  assert.equal(isDay('2028-02-29'), true);
  assert.equal(isDay('2027-02-29'), false);
  assert.equal(isDay('2026-13-01'), false);
  assert.equal(isDay('11/28/2026'), false);
  assert.equal(isDay(''), false);
});

test('six months from a grant date, clamped to short months', () => {
  assert.equal(freeFeaturedUntil('2026-11-28'), '2027-05-28');
  assert.equal(addMonths('2026-08-31', 6), '2027-02-28');
  assert.equal(addMonths('2027-08-31', 6), '2028-02-29');
  assert.equal(addMonths('2026-12-15', 1), '2027-01-15');
});

test('admin save: date only on a free Featured plan', () => {
  const today = '2026-11-28';
  assert.equal(featuredUntilOnSave({ tier: 'featured', liveSubscription: false, input: '', today }), '2027-05-28');
  assert.equal(featuredUntilOnSave({ tier: 'featured', liveSubscription: false, input: '2027-01-31', today }), '2027-01-31');
  assert.equal(featuredUntilOnSave({ tier: 'featured', liveSubscription: true, input: '2027-01-31', today }), null);
  assert.equal(featuredUntilOnSave({ tier: 'free', liveSubscription: false, input: '2027-01-31', today }), null);
  assert.equal(featuredUntilOnSave({ tier: 'premium', liveSubscription: false, input: '', today }), null);
});

test('daily job ends a free Featured plan the day after its last day', () => {
  const l = { tier: 'featured' as const, featuredUntil: '2027-05-28', liveSubscription: false };
  assert.equal(freeFeaturedEnded(l, '2027-05-28'), false);
  assert.equal(freeFeaturedEnded(l, '2027-05-29'), true);
  assert.equal(freeFeaturedEnded({ ...l, liveSubscription: true }, '2027-06-01'), false);
  assert.equal(freeFeaturedEnded({ ...l, featuredUntil: null }, '2027-06-01'), false);
  assert.equal(freeFeaturedEnded({ ...l, tier: 'free' }, '2027-06-01'), false);
});
