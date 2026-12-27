import type { APIRoute } from 'astro';
import { endSession, SESSION_COOKIE } from '../../lib/signin';

export const POST: APIRoute = async (ctx) => {
  await endSession(ctx.cookies.get(SESSION_COOKIE)?.value);
  ctx.cookies.delete(SESSION_COOKIE, { path: '/' });
  return ctx.redirect('/', 303);
};
