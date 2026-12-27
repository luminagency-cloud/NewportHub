/** Set in astro.config.mjs at build time, e.g. "2.5.3 (b70ecdc)". */
declare const __SITE_VERSION__: string;

declare namespace App {
  interface Locals {
    /** The signed-in business owner. Set by src/middleware.ts; never null on /account and claim pages. */
    user: import('./lib/signin').SessionUser | null;
    /** The admin, signed in through Cloudflare Access. Never null on /admin pages. */
    admin: import('./lib/access').Admin | null;
  }
}
