import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasSessionCookie, isTestKeyOnLiveSite, needsAuth } from './auth-routes';

test('only account, admin, claim and sign-in pages need Clerk', () => {
  for (const p of ['/admin', '/admin/listings/3', '/account', '/account/billing', '/login', '/signup/', '/listing/x/claim', '/listing/x/claim/']) {
    assert.equal(needsAuth(p), true, p);
  }
  for (const p of ['/', '/events/', '/listing/x', '/restaurants', '/newport', '/accounting', '/administrators', '/api/stripe/webhook']) {
    assert.equal(needsAuth(p), false, p);
  }
});

test('session cookie detection', () => {
  for (const c of ['__session=abc', 'a=1; __session=abc', '__session_X1-_y=abc']) assert.equal(hasSessionCookie(c), true, c);
  for (const c of [null, '', '__session=', '__client_uat=0', 'my__session=abc', '__clerk_db_jwt=dvb_1']) assert.equal(hasSessionCookie(c), false, String(c));
});

test('test keys are refused on the live host only', () => {
  assert.equal(isTestKeyOnLiveSite('pk_test_x', 'newporthub.com'), true);
  assert.equal(isTestKeyOnLiveSite('pk_live_x', 'newporthub.com'), false);
  assert.equal(isTestKeyOnLiveSite('pk_test_x', 'localhost'), false);
});
