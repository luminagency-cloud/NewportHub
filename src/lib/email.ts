// Sending email through Resend. newporthub.com is verified there.
import { env } from 'cloudflare:workers';

const FROM = 'NewportHub <signin@newporthub.com>';

const isLocal = (hostname: string) => ['localhost', '127.0.0.1'].includes(hostname);

/** Without a key, codes can only be read from the local dev log, so the live site must not offer sign-in. */
export const canSendCodes = (hostname: string) => !!env.RESEND_API_KEY || isLocal(hostname);

/** Email a sign-in code. False when it could not be sent. */
export async function sendCode(to: string, code: string, hostname: string): Promise<boolean> {
  const key = env.RESEND_API_KEY;
  if (!key) {
    if (!isLocal(hostname)) return false;
    console.log(`Sign-in code for ${to}: ${code}`);
    return true;
  }
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        from: FROM,
        to: [to],
        subject: `${code} is your NewportHub sign-in code`,
        text: `Your NewportHub sign-in code is ${code}\n\nIt works for 10 minutes. If you did not ask for it, ignore this email.\n`,
        html:
          '<div style="font-family:system-ui,sans-serif;max-width:28rem;color:#1c2b39">' +
          '<p>Your NewportHub sign-in code is</p>' +
          `<p style="font-size:2rem;font-weight:700;letter-spacing:.1em;margin:.5rem 0">${spaced}</p>` +
          '<p>It works for 10 minutes. If you did not ask for it, ignore this email.</p></div>',
      }),
    });
    if (!res.ok) console.error(`Sign-in email failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
    return res.ok;
  } catch (err) {
    console.error('Sign-in email failed', err);
    return false;
  }
}
