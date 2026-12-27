// Admin sign-in. Cloudflare Access asks for a login in front of /admin and passes on a signed token.
import { env } from 'cloudflare:workers';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

export interface Admin {
  /** The email address; it is what gets logged as "who did this". */
  id: string;
  email: string;
}

let keys: JWTVerifyGetKey | undefined;

/** The Access token on a request: the header on /admin, or the cookie Access leaves for the rest of the site. */
export const accessToken = (headers: Headers) =>
  headers.get('cf-access-jwt-assertion') ?? /(?:^|;\s*)CF_Authorization=([^;\s]+)/.exec(headers.get('cookie') ?? '')?.[1] ?? null;

/**
 * The admin making this request, or null. The token is checked here too, so the admin area stays
 * closed if the Access rule is ever removed or the Worker is reached some other way.
 */
export async function adminFromRequest(request: Request, getKey?: JWTVerifyGetKey): Promise<Admin | null> {
  const { ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: audience, DEV_ADMIN_EMAIL: dev } = env as Partial<Env>;
  // Local development has no Access in front of it.
  if (dev && ['localhost', '127.0.0.1'].includes(new URL(request.url).hostname)) return { id: dev, email: dev };

  const token = accessToken(request.headers);
  if (!token || !team || !audience) return null;
  const issuer = `https://${team}`;
  try {
    const { payload } = await jwtVerify(token, getKey ?? (keys ??= createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`))), {
      issuer,
      audience,
      algorithms: ['RS256'],
      requiredClaims: ['exp'],
    });
    const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : '';
    return email ? { id: email, email } : null;
  } catch {
    return null;
  }
}
