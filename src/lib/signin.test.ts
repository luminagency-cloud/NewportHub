/** The real sign-in and admin code against a test database (see test-d1.ts). */
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { setupTestEnv } from './test-d1.ts';

const { sqlite, sent, env } = setupTestEnv({ ACCESS_TEAM_DOMAIN: 'team.example.com', ACCESS_AUD: 'aud-1', DEV_ADMIN_EMAIL: 'dev@example.com' });
const { endSession, finishSignIn, pendingEmail, purgeSignIns, sessionUser, startSignIn } = await import('./signin.ts');
const { adminFromRequest } = await import('./access.ts');
const { resolveOwner, userEmails } = await import('./auth.ts');
const { sendCode } = await import('./email.ts');

const start = async (email = 'joe@x.com', ip = '1.1.1.1') => (await startSignIn(email, ip))!;
const wrong = (code: string) => (code === '000000' ? '111111' : '000000');
beforeEach(() => sqlite.exec('DELETE FROM sessions; DELETE FROM login_codes; DELETE FROM users;'));

test('the right code signs in once, and the same email keeps the same account', async () => {
  const a = await start();
  assert.match(a.code, /^\d{6}$/);
  assert.equal(await pendingEmail(a.token), 'joe@x.com');
  const r = await finishSignIn(a.token, ` ${a.code.slice(0, 3)} ${a.code.slice(3)} `);
  assert.ok('session' in r);
  const user = await sessionUser(r.session);
  assert.equal(user?.email, 'joe@x.com');
  assert.deepEqual(await finishSignIn(a.token, a.code), { error: 'expired' });

  const b = await start();
  const again = await finishSignIn(b.token, b.code);
  assert.ok('session' in again);
  assert.equal((await sessionUser(again.session))?.id, user!.id);

  await endSession(r.session);
  assert.equal(await sessionUser(r.session), null);
  assert.ok(await sessionUser(again.session), 'signing out of one browser leaves the other signed in');
});

test('five wrong guesses end a code, even when sent at once', async () => {
  const a = await start();
  const bad = await Promise.all(Array.from({ length: 5 }, () => finishSignIn(a.token, wrong(a.code))));
  assert.ok(bad.every((r) => 'error' in r));
  assert.deepEqual(await finishSignIn(a.token, a.code), { error: 'expired' });
  assert.equal(sqlite.prepare('SELECT count(*) n FROM users').get()!.n, 0);
});

test('a code does not work with another sign-in, or after ten minutes', async () => {
  const a = await start();
  const b = await start('eve@x.com');
  if (a.code !== b.code) assert.deepEqual(await finishSignIn(b.token, a.code), { error: 'wrong' });
  assert.deepEqual(await finishSignIn(undefined, a.code), { error: 'expired' });
  sqlite.exec('UPDATE login_codes SET created_at = created_at - 601');
  assert.deepEqual(await finishSignIn(a.token, a.code), { error: 'expired' });
});

test('codes sent are limited per email and per visitor, and used codes still count', async () => {
  for (let i = 0; i < 5; i++) {
    const s = await start('joe@x.com', `1.1.1.${i}`);
    await finishSignIn(s.token, s.code);
  }
  assert.equal(await startSignIn('joe@x.com', '9.9.9.9'), null);
  assert.ok(await startSignIn('ann@x.com', '9.9.9.9'));
  for (let i = 0; i < 20; i++) assert.ok(await startSignIn(`p${i}@x.com`, '2.2.2.2'));
  assert.equal(await startSignIn('p99@x.com', '2.2.2.2'), null);
});

test('only hashes are stored', async () => {
  const a = await start();
  const r = await finishSignIn(a.token, a.code);
  const stored = JSON.stringify([sqlite.prepare('SELECT * FROM login_codes').all(), sqlite.prepare('SELECT * FROM sessions').all()]);
  for (const secret of [a.token, (r as { session: string }).session]) assert.equal(stored.includes(secret), false);
  assert.equal(stored.includes(`"${a.code}"`), false);
});

test('ended sessions stop working and are cleaned up', async () => {
  const a = await start();
  const r = (await finishSignIn(a.token, a.code)) as { session: string };
  sqlite.exec('UPDATE sessions SET expires_at = unixepoch() - 1; UPDATE login_codes SET created_at = created_at - 90000');
  assert.equal(await sessionUser(r.session), null);
  await purgeSignIns();
  assert.equal(sqlite.prepare('SELECT (SELECT count(*) FROM sessions) + (SELECT count(*) FROM login_codes) n').get()!.n, 0);
});

test('admin owner lookup by email or id', async () => {
  const a = await start();
  await finishSignIn(a.token, a.code);
  const found = (await resolveOwner('JOE@x.com')) as { id: string };
  assert.deepEqual(await resolveOwner(found.id), { id: found.id });
  assert.deepEqual(await resolveOwner(''), { id: null });
  assert.ok('error' in (await resolveOwner('nobody@x.com')));
  assert.deepEqual([...(await userEmails([found.id, null, 'user_gone']))], [[found.id, 'joe@x.com']]);
});

test('admin needs a token signed by our Access team, for this site, that has not run out', async () => {
  const good = await generateKeyPair('RS256');
  const other = await generateKeyPair('RS256');
  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(good.publicKey)), alg: 'RS256' }] });
  const token = (o: { key?: CryptoKey; aud?: string; iss?: string; exp?: string; email?: string } = {}) =>
    new SignJWT({ email: 'email' in o ? o.email : 'Admin@Example.com' }).setProtectedHeader({ alg: 'RS256' })
      .setAudience(o.aud ?? 'aud-1').setIssuer(o.iss ?? 'https://team.example.com').setExpirationTime(o.exp ?? '1h').sign(o.key ?? good.privateKey);
  const ask = (headers: Record<string, string>, host = 'newporthub.com') => adminFromRequest(new Request(`https://${host}/admin`, { headers }), keys);

  const t = await token();
  assert.equal((await ask({ 'cf-access-jwt-assertion': t }))?.email, 'admin@example.com');
  assert.equal((await ask({ cookie: `a=1; CF_Authorization=${t}` }))?.email, 'admin@example.com');
  assert.equal(await ask({}), null, 'the local dev admin does not exist on the live host');
  assert.equal((await ask({}, 'localhost'))?.email, 'dev@example.com');
  for (const bad of [{ key: other.privateKey }, { aud: 'aud-2' }, { iss: 'https://evil.example.com' }, { exp: '-1h' }, { email: undefined }]) {
    assert.equal(await ask({ 'cf-access-jwt-assertion': await token(bad) }), null, Object.keys(bad)[0]);
  }
  assert.equal(await ask({ 'cf-access-jwt-assertion': 'junk' }), null);
});

test('codes go out by email on the live site and only to the log on localhost', async () => {
  sent.length = 0;
  assert.equal(await sendCode('joe@x.com', '123456', 'localhost'), true);
  assert.equal(sent.length, 0);
  assert.equal(await sendCode('joe@x.com', '123456', 'newporthub.com'), true);
  assert.equal(sent[0]!.to, 'joe@x.com');
  assert.equal(sent[0]!.from.email, 'signin@newporthub.com');
  assert.ok(sent[0]!.text.includes('123456') && sent[0]!.html.includes('123456'));
  const working = env.EMAIL;
  env.EMAIL = { send: async () => { throw Object.assign(new Error('limit'), { code: 'E_DAILY_LIMIT_EXCEEDED' }); } };
  assert.equal(await sendCode('joe@x.com', '123456', 'newporthub.com'), false);
  env.EMAIL = working;
});
