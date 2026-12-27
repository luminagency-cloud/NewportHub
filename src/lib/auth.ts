// Looking up accounts. Signing in is in signin.ts (owners) and access.ts (admins).
import { eq, inArray } from 'drizzle-orm';
import { users } from '../db/schema';
import { normalizeEmail } from './auth-routes';
import { db } from './db';

/**
 * The account for an admin-entered owner: a user id (user_…) or an email address. Null when the
 * field is empty; an error when there is no such account (the owner must have signed in once).
 */
export async function resolveOwner(raw: string): Promise<{ id: string | null } | { error: string }> {
  if (!raw) return { id: null };
  const where = raw.startsWith('user_') ? eq(users.id, raw) : eq(users.email, normalizeEmail(raw) ?? '');
  const [user] = await db().select({ id: users.id }).from(users).where(where).limit(1);
  return user ?? { error: `No NewportHub account uses ${raw}. The owner needs to sign in once first.` };
}

/** user id → email, for the ids that have an account. */
export async function userEmails(ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter((v): v is string => !!v))];
  const found = new Map<string, string>();
  // D1 takes at most 100 values per query.
  for (let i = 0; i < wanted.length; i += 90) {
    for (const u of await db().select({ id: users.id, email: users.email }).from(users).where(inArray(users.id, wanted.slice(i, i + 90)))) found.set(u.id, u.email);
  }
  return found;
}
