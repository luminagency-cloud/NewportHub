import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isAdminPath, isOwnerPath, normalizeEmail, rateKey, safeNext } from './auth-routes';

test('which pages need an owner or an admin', () => {
  for (const p of ['/admin', '/admin/', '/admin/listings/3']) assert.equal(isAdminPath(p), true, p);
  for (const p of ['/account', '/account/billing', '/listing/x/claim', '/listing/x/claim/']) assert.equal(isOwnerPath(p), true, p);
  for (const p of ['/', '/events/', '/listing/x', '/login', '/newport', '/accounting', '/administrators', '/api/stripe/webhook']) {
    assert.equal(isAdminPath(p) || isOwnerPath(p), false, p);
  }
});

test('after sign-in, only pages on this site', () => {
  assert.equal(safeNext('/listing/x/claim?a=1'), '/listing/x/claim?a=1');
  for (const bad of [null, '', 'https://evil.com', '//evil.com', '/\\evil.com', '/\t/evil.com', '/.//evil.com', '/x/..//evil.com', 'javascript:alert(1)', '/login', '/login?next=/login']) {
    assert.equal(safeNext(bad), '/account', String(bad));
  }
});

test('email addresses', () => {
  assert.equal(normalizeEmail('  Joe@HarborLight.com '), 'joe@harborlight.com');
  for (const bad of [null, '', 'joe', 'joe@', 'joe@x', 'a@b.com, c@d.com', 'a b@c.com', 'Joe <joe@x.com>', 'a@b.com\nbcc:c@d.com', `${'a'.repeat(250)}@x.com`]) {
    assert.equal(normalizeEmail(bad), null, String(bad));
  }
});

test('one IPv6 network counts as one visitor', () => {
  assert.equal(rateKey('203.0.113.9'), '203.0.113.9');
  assert.equal(rateKey('2001:db8:1:2::1'), rateKey('2001:0DB8:1:2:aaaa:bbbb:cccc:dddd'));
  assert.equal(rateKey('2001:db8::1'), '2001:db8:0:0');
  assert.notEqual(rateKey('2001:db8:1:2::1'), rateKey('2001:db8:1:3::1'));
});
