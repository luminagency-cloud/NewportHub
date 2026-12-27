import { defineMiddleware } from 'astro:middleware';
import { accessToken, adminFromRequest } from './lib/access';
import { isAdminPath, isOwnerPath } from './lib/auth-routes';
import { SESSION_COOKIE, sessionUser } from './lib/signin';

/** Sets `locals.user` (signed-in owner) and `locals.admin`, and guards the pages that need them. */
export const onRequest = defineMiddleware(async (context, next) => {
  const { locals, url } = context;
  locals.user = null;
  locals.admin = null;
  if (context.isPrerendered) return next();

  const path = url.pathname;
  if (isAdminPath(path) || accessToken(context.request.headers)) locals.admin = await adminFromRequest(context.request);
  // Not found for everyone else, so the admin area is not advertised.
  if (isAdminPath(path) && !locals.admin) return new Response(null, { status: 404 });

  const session = context.cookies.get(SESSION_COOKIE)?.value;
  if (session) {
    try {
      locals.user = await sessionUser(session);
    } catch (err) {
      // A public page still loads, signed out. An owner page goes to sign in below.
      console.error('Session lookup failed', err);
    }
  }
  if (isOwnerPath(path) && !locals.user) return context.redirect(`/login?next=${encodeURIComponent(path + url.search)}`, 303);
  return next();
});
