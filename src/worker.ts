// Worker entry (`main` in wrangler.toml): Astro's request handler plus the daily Cron Trigger.
// The adapter's default entry is `{ fetch: handle }`; this adds `scheduled` next to it.
import { handle } from '@astrojs/cloudflare/handler';
import { endFreeFeatured } from './lib/featured';
import { purgeSignIns } from './lib/signin';

export default {
  fetch: handle,
  async scheduled(_controller, _env, ctx) {
    ctx.waitUntil(endFreeFeatured().then((n) => console.log(`Free Featured: ${n} listing(s) back on free`)));
    ctx.waitUntil(purgeSignIns());
  },
} satisfies ExportedHandler<Env>;
