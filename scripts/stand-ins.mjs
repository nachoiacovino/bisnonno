// What's behind the website, for trying it on this computer: a database in memory, files in a map, and nobody real.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import next from 'next';
import { door as makeDoor } from '../lib/server/door.js';

/** The finished app, ready to answer ("Continue with Google" comes in as try@example.com, without asking Google), with stand-ins where lib/server/wired.ts looks for them. */
export async function standIn({ storage = 'http://localhost:4332', allow = 'http://localhost:4331' } = {}) {
  const pg = await PGlite.create(), secret = randomBytes(32).toString('hex');
  await pg.exec(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  const db = { query: (t, v) => pg.query(t, v), tx: (fn) => pg.transaction((x) => fn((t, v) => x.query(t, v))) }, files = new Map();
  const blobs = { get: async (p) => files.get(p) ?? null, put: async (p, b) => { files.set(p, Buffer.from(b)); }, del: async (l) => { for (const p of l) files.delete(p); }, clear: async (x) => { for (const k of files.keys()) if (k.startsWith(x)) files.delete(k); }, origin: storage, link: async (p, { type = '' } = {}) => `${storage}/${p}?type=${encodeURIComponent(type)}`, room: async (p, size) => `${storage}/${p}?room=${size}` };
  /** The storage, which the browser reaches by itself. allow: the page it lets in, or nothing, to see what happens when it can't be reached. */
  const shelf = createServer(async (req, res) => {
    const u = new URL(req.url, storage), p = u.pathname.slice(1), parts = [];
    if (allow) res.setHeader('Access-Control-Allow-Origin', allow);
    if (req.method === 'OPTIONS') return res.writeHead(allow ? 204 : 403, { 'Access-Control-Allow-Methods': 'GET, PUT', 'Access-Control-Allow-Headers': '*, content-type' }).end();
    for await (const c of req) parts.push(c);
    const b = Buffer.concat(parts);
    if (req.method === 'PUT') { const fits = Number(u.searchParams.get('room')) === b.length; if (fits) files.set(p, b); return res.writeHead(fits ? 200 : 403).end(); }
    return files.has(p) ? res.writeHead(200, { 'Content-Type': u.searchParams.get('type') || 'application/octet-stream' }).end(files.get(p)) : res.writeHead(404).end();
  }).listen(Number(new URL(storage).port), '127.0.0.1');
  const pictures = { get: async (p) => (files.has(p) ? { text: files.get(p).toString(), tag: '' } : null), put: blobs.put, del: blobs.del, link: blobs.link, room: blobs.room };
  // In the same table as on the website, so whatever counts the links finds them.
  const shared = { get: async (p) => { const [r] = (await pg.query('select body, tag from shared where path = $1', [p])).rows; return r ? { text: r.body, tag: String(r.tag) } : null; }, put: async (p, text) => { await pg.query('insert into shared (path, body) values ($1, $2) on conflict (path) do update set body = excluded.body, tag = shared.tag + 1', [p, text]); }, del: async (l) => { await pg.query('delete from shared where path = any($1)', [l]); } };
  globalThis.bisnonnoTries = { secret, db, blobs, shared, pictures, google: { go: (back) => ({ to: `${back}?code=x`, trip: 'x' }), back: async () => ({ sub: 'try', email: 'try@example.com' }) }, post: async (email) => { console.log(`\nAn email to ${email.to}: ${email.subject}\n${email.text}\n`); } };
  process.env.NODE_ENV = 'production';
  const app = next({ dev: false, dir: new URL('../', import.meta.url).pathname });
  await app.prepare();
  return { answer: app.getRequestHandler(), db, blobs, door: makeDoor({ db, secret }), close: async () => { shelf.close(); await app.close(); await pg.close(); } };
}
