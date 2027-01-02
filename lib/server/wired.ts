// The real services behind the online app: Neon, Cloudflare R2 and Google.
import { attachDatabasePool, waitUntil } from '@vercel/functions';
import pg from 'pg';
import { Web, readJsonAt } from '../web.js';
import { SITE } from '../config';
import { admin as makeAdmin } from './admin.js';
import { Conflict, trees, type Store } from '../trees';
import { door as makeDoor } from './door.js';
import { follower } from './follow.js';
import { google } from './google.js';
import { grant as makeGrant } from './grant.js';
import { mail, resend } from './mail.js';
import { outside as makeOutside } from './mcp.js';
import { online as makeOnline } from './online.js';
import { page } from './page.js';
import { r2 } from './r2.js';
import { desk, research as makeResearch } from './research.js';
import { start } from './start.js';
import { usage } from './usage.js';

const env = process.env;
/** pg v8 treats prefer/require/verify-ca as verify-full and logs a warning each cold start; say verify-full explicitly when libpq compat wasn't requested. */
const dbUrl = (raw = '') => {
  if (!raw) return raw;
  try {
    const u = new URL(raw);
    if (['prefer', 'require', 'verify-ca'].includes(u.searchParams.get('sslmode') ?? '') && !u.searchParams.has('uselibpqcompat')) {
      u.searchParams.set('sslmode', 'verify-full');
      return u.toString();
    }
  } catch { /* let pg parse non-URL strings */ }
  return raw;
};
let pool: pg.Pool;
const open = () => { if (!pool) { pool = new pg.Pool({ connectionString: dbUrl(env.DATABASE_URL), max: 5, idleTimeoutMillis: 1000 }); attachDatabasePool(pool); } return pool; };
const db = {
  query: (text: string, values?: unknown[]) => open().query(text, values),
  async tx(work: (query: (text: string, values?: unknown[]) => Promise<pg.QueryResult>) => Promise<unknown>) {
    const c = await open().connect();
    try { await c.query('begin'); const out = await work((t, v) => c.query(t, v)); await c.query('commit'); return out; } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
  },
};

const blobs = r2({ endpoint: env.R2_ENDPOINT, bucket: env.R2_BUCKET, id: env.R2_ACCESS_KEY_ID, secret: env.R2_SECRET_ACCESS_KEY });

/** Shared trees: tiny metadata & comments (with optimistic lock) live in Postgres; large encrypted tree blobs (.txt) live in Cloudflare R2 (zero egress) with fallback to legacy Postgres rows. */
const shared: Store = {
  async get(path) {
    if (path.endsWith('.txt')) {
      const b = await blobs.get(`shared/${path}`);
      if (b) return { text: b.toString('utf8'), tag: '' };
    }
    const { rows } = await db.query('select body, tag from shared where path = $1', [path]);
    return rows.length ? { text: rows[0].body, tag: String(rows[0].tag) } : null;
  },
  async put(path, text, tag) {
    if (path.endsWith('.txt') && !tag) {
      await blobs.put(`shared/${path}`, text, 'text/plain');
      await db.query('delete from shared where path = $1', [path]);
      return;
    }
    if (!tag) return void await db.query('insert into shared (path, body) values ($1, $2) on conflict (path) do update set body = excluded.body, tag = shared.tag + 1', [path, text]);
    if (!(await db.query('update shared set body = $2, tag = tag + 1 where path = $1 and tag = $3', [path, text, tag])).rowCount) throw new Conflict();
  },
  del: async (paths) => {
    const txts = paths.filter((p) => p.endsWith('.txt'));
    if (txts.length) await blobs.del(txts.map((p) => `shared/${p}`));
    await db.query('delete from shared where path = any($1)', [paths]);
  },
};
/** Their photos are bigger and never change: each one has a name nobody used before. */
const pictures: Store = {
  async get(path) { const b = await blobs.get(path); return b && { text: b.toString('utf8'), tag: '' }; },
  put: (path, text) => blobs.put(path, text, 'text/plain'),
  del: blobs.del,
  link: (path) => blobs.link(path, { type: 'text/plain', steady: true }),
  room: blobs.room,
};

/** scripts/try.mjs puts stand-ins here, so the real app runs on this computer without touching anything real. */
interface Tries { secret: string; db: typeof db; blobs: typeof blobs; shared: Store; pictures: Store; google: ReturnType<typeof google>; post: ReturnType<typeof resend> }
const tries = () => (globalThis as { bisnonnoTries?: Tries }).bisnonnoTries;
export const stores = () => ({ shared: tries()?.shared ?? shared, pictures: tries()?.pictures ?? pictures });
function build() {
  const t = tries(), secret = t?.secret ?? env.APP_SECRET ?? '', real = { db: t?.db ?? db, blobs: t?.blobs ?? blobs }, s = stores();
  if (secret.length < 32) throw new Error('APP_SECRET is missing');
  const door = makeDoor({ db: real.db, secret }), grant = makeGrant({ db: real.db, door, read: readJsonAt }), research = makeResearch({ db: real.db, door });
  const counter = usage({ id: env.OPENPANEL_CLIENT_ID, secret: env.OPENPANEL_CLIENT_SECRET, site: SITE, db: real.db, hash: door.hash, later: waitUntil }), { count } = counter;
  const post = t?.post ?? resend({ key: env.RESEND_API_KEY, from: env.ASK_FROM });
  const app = makeOnline({ ...real, door, grant, research, count, google: t?.google ?? google({ id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET }) });
  const admin = makeAdmin({ ...real, who: app.userOf, email: env.ADMIN_EMAIL, ours: env.ADMIN_OURS });
  const sheet = page({ db: real.db, trees: trees(s.shared, s.pictures) });
  return {
    app, counter, admin, sheet, researchDesk: desk({ research, allowed: admin.allowed, send: follower({ db: real.db, online: app, page: sheet }).send }), starter: start({ door, site: SITE, post }),
    mailer: mail({ db: real.db, door, site: SITE, post, later: waitUntil }),
    outside: makeOutside({ ...real, door, grant, research, online: app, page: sheet, web: new Web(), count, later: (work: () => Promise<unknown>) => { waitUntil(work()); } }),
  };
}
let made: ReturnType<typeof build> | undefined;
const all = () => (made ??= build());
export const app = () => all().app;
/** What gets counted, and nothing else. */
export const counter = () => all().counter;
/** Emails to whoever keeps a tree. */
export const mailer = () => all().mailer;
/** What the family sees. */
export const familyPage = () => all().sheet;
/** The link to start, by email. */
export const starter = () => all().starter;
/** Agents from outside. */
export const outside = () => all().outside;
/** The page only for whoever runs the website. null when nobody was chosen, and then nothing else is even looked at. */
export const admin = () => (env.ADMIN_EMAIL ? all().admin : null);
/** What that page can change: whether we may add to somebody's tree, and a family link that was left behind goes out again. */
export const researchDesk = () => (env.ADMIN_EMAIL ? all().researchDesk : null);
