import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canPost, dateWindow, facebookText, formatPostDay, parsePostForm, timeRange } from './post-rules.ts';

const f = (o: Record<string, string>) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(o)) form.set(k, v);
  return form;
};
const today = '2026-11-29'; // a Sunday
const event = { title: 'Open house', details: 'Come by.', startDate: '2026-12-05', startTime: '18:00', venue: 'Hall', townId: '1' };

test('only paid plans can post', () => {
  assert.deepEqual(['basic', 'plus', 'featured'].map(canPost), [false, true, true]);
});

test('a valid event is one day and ignores deal fields', () => {
  const r = parsePostForm(f({ ...event, endDate: '2027-01-01', code: 'X', link: 'example.com/t' }), 'event', today);
  assert.deepEqual(r.errors, []);
  assert.equal(r.values.endDate, '2026-12-05');
  assert.equal(r.values.code, null);
  assert.equal(r.values.link, 'https://example.com/t');
});

test('events need a venue and time, and cannot be in the past', () => {
  assert.equal(parsePostForm(f({ ...event, venue: '', startTime: '' }), 'event', today).errors.length, 2);
  assert.equal(parsePostForm(f({ ...event, startDate: '2026-11-28' }), 'event', today).errors.length, 1);
});

test('a deal starts today by default and needs an end date', () => {
  const base = { title: '10% off', details: 'All week.', townId: '1' };
  assert.equal(parsePostForm(f(base), 'deal', today).errors.length, 1);
  const r = parsePostForm(f({ ...base, endDate: '2026-12-01' }), 'deal', today);
  assert.deepEqual(r.errors, []);
  assert.equal(r.values.startDate, today);
});

test('unsafe links are refused', () => {
  assert.equal(parsePostForm(f({ ...event, link: 'javascript:alert(1)' }), 'event', today).errors.length, 1);
});

test('date windows', () => {
  assert.deepEqual(dateWindow('week', today), { from: today, to: '2026-12-05' });
  assert.deepEqual(dateWindow('weekend', today), { from: today, to: today }); // Sunday: today only
  assert.deepEqual(dateWindow('weekend', '2026-12-01'), { from: '2026-12-04', to: '2026-12-06' });
  assert.deepEqual(dateWindow('weekend', '2026-12-05'), { from: '2026-12-05', to: '2026-12-06' });
});

test('formatting', () => {
  assert.equal(formatPostDay('2026-12-05'), 'Sat, Dec 5');
  assert.equal(timeRange('00:00', '13:30'), '12 AM to 1:30 PM');
  assert.match(facebookText({ ...event, startTime: '18:00', endTime: null, townName: 'Newport' }, 'https://x.test/e'), /Sat, Dec 5, 6 PM\nHall, Newport/);
});
