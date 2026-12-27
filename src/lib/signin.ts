// Owner sign-in with a one-time code sent by email. An account is an email address that entered a code.
import { and, eq, gt, lt, lte, sql } from 'drizzle-orm';
import { loginCodes, sessions, users } from '../db/schema';
import { rateKey } from './auth-routes';
import { db } from './db';

export const CODE_MINUTES = 10;
export const SESSION_DAYS = 30;
/** Wrong guesses allowed per code. */
const MAX_ATTEMPTS = 5;
/** Codes sent. The email limits also cap how many guesses anyone gets at one account. */
const LIMITS = { emailHour: 5, emailDay: 10, ipHour: 20 };

/** The cookie naming the sign-in in progress, so a code only works in the browser that asked for it. */
export const LOGIN_COOKIE = 'nh_login';
export const SESSION_COOKIE = 'nh_session';

export interface SessionUser {
  id: string;
  /** Verified: the person entered a code sent there. */
  email: string;
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const randomToken = (bytes = 32) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
/** Only hashes are stored, so a copy of the database cannot be used to sign in. */
const hash = async (value: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));

/** Six digits, each code equally likely. */
function randomCode(): string {
  const n = new Uint32Array(1);
  do crypto.getRandomValues(n);
  while (n[0]! >= 4_294_000_000); // the largest multiple of 1,000,000 that fits, so no code is favored
  return String(n[0]! % 1_000_000).padStart(6, '0');
}

/** Make a code for an email address. Null when too many were asked for. */
export async function startSignIn(email: string, ip: string): Promise<{ token: string; code: string } | null> {
  const token = randomToken();
  const code = randomCode();
  const ipHash = await hash(rateKey(ip));
  const sent = (column: string, value: string, seconds: number) =>
    sql`(SELECT count(*) FROM login_codes WHERE ${sql.raw(column)} = ${value} AND created_at > unixepoch() - ${seconds})`;
  // One statement, so requests at the same moment cannot slip past the limits.
  const made = await db().all(sql`INSERT INTO login_codes (id, email, ip_hash, code_hash)
    SELECT ${await hash(token)}, ${email}, ${ipHash}, ${await hash(`${token}:${code}`)}
    WHERE ${sent('email', email, 3600)} < ${LIMITS.emailHour}
      AND ${sent('email', email, 86400)} < ${LIMITS.emailDay}
      AND ${sent('ip_hash', ipHash, 3600)} < ${LIMITS.ipHour}
    RETURNING id`);
  return made.length ? { token, code } : null;
}

/** The email a sign-in in progress was sent to, or null when it has expired. */
export async function pendingEmail(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  const [row] = await db().select({ email: loginCodes.email }).from(loginCodes)
    .where(and(eq(loginCodes.id, await hash(token)), usable())).limit(1);
  return row?.email ?? null;
}

const usable = () => and(lt(loginCodes.attempts, MAX_ATTEMPTS), gt(loginCodes.createdAt, new Date(Date.now() - CODE_MINUTES * 60_000)));

/** Check a code. The right one opens a session (creating the account on first use) and cannot be used again. */
export async function finishSignIn(token: string | undefined, rawCode: string): Promise<{ session: string } | { error: 'wrong' | 'expired' }> {
  if (!token) return { error: 'expired' };
  const id = await hash(token);
  // Count the guess before checking it, so guesses sent at once are all counted.
  const [row] = await db().update(loginCodes).set({ attempts: sql`${loginCodes.attempts} + 1` })
    .where(and(eq(loginCodes.id, id), usable())).returning();
  if (!row) return { error: 'expired' };
  if (row.codeHash !== (await hash(`${token}:${rawCode.replace(/\D/g, '')}`))) return { error: row.attempts >= MAX_ATTEMPTS ? 'expired' : 'wrong' };
  // Used up, but kept: the row still counts toward the sending limits.
  await db().update(loginCodes).set({ attempts: MAX_ATTEMPTS }).where(eq(loginCodes.id, id));

  const now = new Date();
  const [user] = await db().insert(users).values({ id: `user_${randomToken(12)}`, email: row.email, lastSignInAt: now })
    .onConflictDoUpdate({ target: users.email, set: { lastSignInAt: now } }).returning({ id: users.id });
  const session = randomToken();
  await db().insert(sessions).values({ id: await hash(session), userId: user!.id, expiresAt: new Date(now.getTime() + SESSION_DAYS * 86_400_000) });
  return { session };
}

export async function sessionUser(token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  const [row] = await db().select({ id: users.id, email: users.email }).from(sessions).innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, await hash(token)), gt(sessions.expiresAt, new Date()))).limit(1);
  return row ?? null;
}

export async function endSession(token: string | undefined): Promise<void> {
  if (token) await db().delete(sessions).where(eq(sessions.id, await hash(token)));
}

/** Daily cleanup (src/worker.ts): old codes and ended sessions. */
export async function purgeSignIns(): Promise<void> {
  const now = Date.now();
  await db().delete(loginCodes).where(lt(loginCodes.createdAt, new Date(now - 86_400_000)));
  await db().delete(sessions).where(lte(sessions.expiresAt, new Date(now)));
}
