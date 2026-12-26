// When a request needs Clerk. Pure functions, used by src/middleware.ts.

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

export const isAdminPath = (path: string) => under(path, '/admin');
/** Pages for signed-in owners. */
export const isOwnerPath = (path: string) => under(path, '/account') || /^\/listing\/[^/]+\/claim\/?$/.test(path);
/** Pages that cannot work without Clerk. Everything else is public and must load even when Clerk is down. */
export const needsAuth = (path: string) => isAdminPath(path) || isOwnerPath(path) || under(path, '/login') || under(path, '/signup');

/** True when the browser sent a Clerk session cookie (`__session`, or `__session_<suffix>`). */
export const hasSessionCookie = (cookies: string | null) => /(?:^|;\s*)__session(?:_[\w-]+)?=[^;\s]/.test(cookies ?? '');

/** Clerk test keys must not run the live site: the test instance can be deleted, and it was in December 2026. */
export const isTestKeyOnLiveSite = (key: string, hostname: string) => key.startsWith('pk_test_') && hostname === 'newporthub.com';
