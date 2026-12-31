// All email the site sends, through Cloudflare Email Service (the EMAIL binding in wrangler.toml).
import { env, waitUntil } from 'cloudflare:workers';

const SITE = 'https://newporthub.com';
const isLocal = (hostname: string) => ['localhost', '127.0.0.1'].includes(hostname);
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const wrap = (html: string) => `<div style="font-family:system-ui,sans-serif;max-width:32rem;color:#1c2b39">${html}</div>`;

/** False when it could not be sent. The caller decides whether that matters. */
async function send(message: { from: string; to: string; subject: string; text: string; html: string }): Promise<boolean> {
  try {
    const { from, ...rest } = message;
    await env.EMAIL.send({
      ...rest,
      subject: rest.subject.replace(/\s+/g, ' ').trim().slice(0, 150),
      from: { email: from, name: 'NewportHub' },
      ...(env.REPLY_TO ? { replyTo: env.REPLY_TO } : {}),
    });
    return true;
  } catch (err) {
    console.error(`Email not sent (${(err as { code?: string }).code ?? 'no code'})`, err);
    return false;
  }
}

/** Email a sign-in code. On localhost it is only printed in the dev server's log. */
export async function sendCode(to: string, code: string, hostname: string): Promise<boolean> {
  if (isLocal(hostname)) {
    console.log(`Sign-in code for ${to}: ${code}`);
    return true;
  }
  return send({
    from: 'signin@newporthub.com',
    to,
    subject: `${code} is your NewportHub sign-in code`,
    text: `Your NewportHub sign-in code is ${code}\n\nIt works for 10 minutes. If you did not ask for it, ignore this email.\n`,
    html: wrap(
      '<p>Your NewportHub sign-in code is</p>' +
        `<p style="font-size:2rem;font-weight:700;letter-spacing:.1em;margin:.5rem 0">${code}</p>` +
        '<p>It works for 10 minutes. If you did not ask for it, ignore this email.</p>',
    ),
  });
}

export interface Notice {
  subject: string;
  /** Paragraphs. Empty ones are left out. */
  lines: (string | null | undefined | false)[];
  /** The one thing to do next: link text and a path on the site. */
  link: [label: string, path: string];
}

/** Send after the response, so a slow or failed email never holds up or undoes what was saved. */
function sendNotice(to: string | null | undefined, { subject, lines, link: [label, path] }: Notice) {
  if (!to) return;
  const paras = lines.filter((l): l is string => !!l);
  const url = SITE + path;
  waitUntil(
    send({
      from: 'notices@newporthub.com',
      to,
      subject,
      text: `${[...paras, `${label}: ${url}`].join('\n\n')}\n`,
      html: wrap(paras.map((p) => `<p>${escape(p).replace(/\n/g, '<br>')}</p>`).join('') + `<p><a href="${escape(url)}">${escape(label)}</a></p>`),
    }),
  );
}

/** Tell the admin (the NOTIFY_TO secret) that something came in. */
export const notifyAdmin = (notice: Notice) => sendNotice(env.NOTIFY_TO, notice);
/** Tell an owner about a decision on something they sent. */
export const notifyOwner = (email: string | null | undefined, notice: Notice) => sendNotice(email, notice);
