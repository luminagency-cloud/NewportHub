import type { APIRoute } from 'astro';

/** Signing in with a new email address creates the account, so there is one form for both. */
export const GET: APIRoute = (ctx) => ctx.redirect('/login', 301);
