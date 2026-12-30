// What's behind the website, for trying it on this computer: a database in memory, files in a map, and nobody real.
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import next from 'next';
import { door as makeDoor } from '../lib/server/door.js';

/** The finished app, ready to answer ("Continue with Google" comes in as try@example.com, without asking Google), with stand-ins where lib/server/wired.ts looks for them. */
export async function standIn() {
  const pg = await PGlite.create(), secret = randomBytes(32).toString('hex');
  await pg.exec(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  const db = { query: (t, v) => pg.query(t, v), tx: (fn) => pg.transaction((x) => fn((t, v) => x.query(t, v))) }, files = new Map(), kept = new Map();
  let n = 0;
  const blobs = { get: async (p) => files.get(p) ?? null, put: async (p, b) => { files.set(p, Buffer.from(b)); }, del: async (l) => { for (const p of l) files.delete(p); }, clear: async (x) => { for (const k of files.keys()) if (k.startsWith(x)) files.delete(k); } };
  const store = { get: async (p) => kept.get(p) ?? null, put: async (p, text) => { kept.set(p, { text, tag: String(++n) }); }, del: async (l) => { for (const p of l) kept.delete(p); } };
  globalThis.bisnonnoTries = { secret, db, blobs, shared: store, pictures: store, google: { go: (back) => ({ to: `${back}?code=x`, trip: 'x' }), back: async () => ({ sub: 'try', email: 'try@example.com' }) }, post: async (email) => { console.log(`\nAn email to ${email.to}: ${email.subject}\n${email.text}\n`); } };
  process.env.NODE_ENV = 'production';
  const app = next({ dev: false, dir: new URL('../', import.meta.url).pathname });
  await app.prepare();
  return { answer: app.getRequestHandler(), door: makeDoor({ db, secret }), close: async () => { await app.close(); await pg.close(); } };
}
