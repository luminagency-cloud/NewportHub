// Small rules for sign-in. Pure functions, used by src/middleware.ts and the login page.

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

export const isAdminPath = (path: string) => under(path, '/admin');
/** Pages for signed-in owners. */
export const isOwnerPath = (path: string) => under(path, '/account') || /^\/listing\/[^/]+\/claim\/?$/.test(path);

/** Where to go after signing in: a path on this site, or /account. Never another site. */
export function safeNext(raw: string | null | undefined): string {
  // The URL parser reads "\" as "/" and drops tabs and newlines, so those could hide a "//other-site".
  if (!raw || !raw.startsWith('/') || /[\\\u0000-\u001f]/.test(raw)) return '/account';
  const url = new URL(raw, 'https://newporthub.com');
  if (url.origin !== 'https://newporthub.com' || under(url.pathname, '/login')) return '/account';
  // "/.//evil.com" resolves to the path "//evil.com", which a browser would read as another site.
  return url.pathname.startsWith('//') ? '/account' : url.pathname + url.search;
}

/** A lower-cased email address, or null when it does not look like one. */
export function normalizeEmail(raw: unknown): string | null {
  const email = String(raw ?? '').trim().toLowerCase();
  return email.length <= 254 && /^[^\s@<>,;:"()[\]\\]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email) ? email : null;
}

/** Who a request counts against for rate limits. An IPv6 user controls a whole /64, so count that. */
export function rateKey(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [head = '', tail] = ip.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':');
}
