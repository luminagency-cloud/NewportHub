/**
 * Test helper: run the real server code against an in-memory SQLite database built from the
 * migrations. Call setupTestEnv() first, then import the code under test with `await import()`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

const dir = new URL('../../drizzle/migrations/', import.meta.url);

function migrated(): DatabaseSync {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  for (const name of readdirSync(dir).filter((n) => /^\d{4}_.*\.sql$/.test(n)).sort()) {
    for (const part of readFileSync(new URL(name, dir), 'utf8').split('--> statement-breakpoint')) {
      if (part.trim()) sqlite.exec(part);
    }
  }
  return sqlite;
}

/** The part of the D1 API that Drizzle uses. */
function d1(sqlite: DatabaseSync) {
  const prepare = (query: string, params: never[] = []) => {
    const statement = (arrays: boolean) => {
      const s = sqlite.prepare(query);
      s.setReturnArrays(arrays);
      return s;
    };
    return {
      bind: (...values: never[]) => prepare(query, values),
      all: async () => ({ results: statement(false).all(...params), success: true, meta: {} }),
      run: async () => ({ results: statement(false).all(...params), success: true, meta: {} }),
      raw: async () => statement(true).all(...params),
    };
  };
  return { prepare, batch: async (list: ReturnType<typeof prepare>[]) => Promise.all(list.map((s) => s.all())) };
}

export interface SentEmail {
  to: string;
  from: { email: string; name: string };
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
}

export function setupTestEnv(vars: Record<string, string> = {}) {
  const sqlite = migrated();
  const deleted: string[] = [];
  const sent: SentEmail[] = [];
  const env = { ...vars, DB: d1(sqlite), EMAIL: { send: async (m: SentEmail) => void sent.push(m) }, MEDIA: { delete: async (key: string) => void deleted.push(key), put: async () => {} } };
  (globalThis as { __testEnv?: unknown }).__testEnv = env;
  registerHooks({
    resolve: (specifier, context, next) =>
      specifier === 'cloudflare:workers'
        ? { url: 'data:text/javascript,export const env = globalThis.__testEnv; export const waitUntil = () => {};', shortCircuit: true }
        : next(specifier, context),
  });
  sqlite.exec(`
    INSERT INTO towns (id, slug, name, state) VALUES (1, 'newport', 'Newport', 'RI');
    INSERT INTO categories (id, slug, name) VALUES (1, 'restaurants', 'Restaurants');
  `);
  return { sqlite, deleted, sent, env: env as Record<string, unknown> };
}
