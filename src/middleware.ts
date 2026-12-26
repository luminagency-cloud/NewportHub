import type { APIContext, MiddlewareNext } from 'astro';
import { defineMiddleware } from 'astro:middleware';
import { env } from 'cloudflare:workers';
import { clerkMiddleware } from '@clerk/astro/server';
import { isAdmin } from './lib/auth';
import { hasSessionCookie, isAdminPath, isOwnerPath, isTestKeyOnLiveSite, needsAuth } from './lib/auth-routes';

const clerk = clerkMiddleware((auth, context, next) => {
  const path = context.url.pathname;
  const { userId, redirectToSignIn } = auth();

  if (isAdminPath(path)) {
    // Not found for everyone else, so the admin area is not advertised.
    if (!isAdmin(userId)) return new Response(null, { status: 404 });
  } else if (isOwnerPath(path)) {
    if (!userId) return redirectToSignIn({ returnBackUrl: context.url.href });
  }
  return next();
});

const clerkConfigured = (hostname: string) => {
  const e = env as { PUBLIC_CLERK_PUBLISHABLE_KEY?: string; CLERK_SECRET_KEY?: string };
  const key = e.PUBLIC_CLERK_PUBLISHABLE_KEY;
  return !!key && !!e.CLERK_SECRET_KEY && !isTestKeyOnLiveSite(key, hostname);
};

/**
 * Serve the request as signed out, without Clerk. Public pages render normally (header shows
 * "sign in"); pages that need auth answer 503 instead of crashing the whole site.
 */
function withoutClerk(context: APIContext, next: MiddlewareNext) {
  if (needsAuth(context.url.pathname)) {
    return new Response(
      '<!doctype html><meta charset="utf-8"><title>Sign-in unavailable | NewportHub</title>' +
        '<p style="font-family:system-ui;max-width:32rem;margin:4rem auto">Sign-in is temporarily unavailable. ' +
        'Please try again later. <a href="/">Back to NewportHub</a></p>',
      { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'retry-after': '300' } },
    );
  }
  const signedOut = { userId: null, sessionId: null, has: () => false, redirectToSignIn: () => new Response(null, { status: 503 }) };
  context.locals.auth = (() => signedOut) as unknown as App.Locals['auth'];
  context.locals.currentUser = async () => null;
  return next();
}

let warnedKeys = false;

export const onRequest = defineMiddleware(async (context, next) => {
  if (!clerkConfigured(context.url.hostname)) {
    if (!warnedKeys) {
      warnedKeys = true; // once per isolate, not per request
      console.error('Clerk keys missing, or test keys on the live site (PUBLIC_CLERK_PUBLISHABLE_KEY / CLERK_SECRET_KEY): serving public pages without auth');
    }
    return withoutClerk(context, next);
  }
  // A visitor with no session is signed out: public pages do not need to ask Clerk.
  const publicPage = !needsAuth(context.url.pathname);
  if (publicPage && !hasSessionCookie(context.request.headers.get('cookie'))) return withoutClerk(context, next);

  // Fall back only if Clerk fails before the page runs; an error from the page itself is rethrown.
  let pageStarted = false;
  const trackedNext: MiddlewareNext = (...args) => {
    pageStarted = true;
    return next(...args);
  };
  try {
    const response = (await clerk(context, trackedNext)) as Response;
    // Clerk answered before the page ran: a redirect to its own domain to refresh a session. Never send
    // a public page there, because if Clerk is down the visitor is stranded on its error.
    if (publicPage && !pageStarted) return withoutClerk(context, next);
    return response;
  } catch (err) {
    if (pageStarted) throw err;
    console.error('Clerk failed; serving public pages without auth', err);
    return withoutClerk(context, next);
  }
});
