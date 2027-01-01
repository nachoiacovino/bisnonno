// The real services behind the online app: Neon, Cloudflare R2 and Google.
import { attachDatabasePool, waitUntil } from '@vercel/functions';
import pg from 'pg';
import { Web, readJsonAt } from '../web.js';
import { SITE } from '../config';
import { admin as makeAdmin } from './admin.js';
import { Conflict, trees, type Store } from '../trees';
import { door as makeDoor } from './door.js';
import { google } from './google.js';
import { grant as makeGrant } from './grant.js';
import { mail, resend } from './mail.js';
import { outside as makeOutside } from './mcp.js';
import { online as makeOnline } from './online.js';
import { page } from './page.js';
import { r2 } from './r2.js';
import { desk as makeOffice, research as makeResearch } from './research.js';
import { start } from './start.js';
import { usage } from './usage.js';

const env = process.env;
let pool: pg.Pool;
const open = () => { if (!pool) { pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 5, idleTimeoutMillis: 5000 }); attachDatabasePool(pool); } return pool; };
const db = {
  query: (text: string, values?: unknown[]) => open().query(text, values),
  async tx(work: (query: (text: string, values?: unknown[]) => Promise<pg.QueryResult>) => Promise<unknown>) {
    const c = await open().connect();
    try { await c.query('begin'); const out = await work((t, v) => c.query(t, v)); await c.query('commit'); return out; } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
  },
};

const blobs = r2({ endpoint: env.R2_ENDPOINT, bucket: env.R2_BUCKET, id: env.R2_ACCESS_KEY_ID, secret: env.R2_SECRET_ACCESS_KEY });

/** Shared trees and comments: many small writes, so they live in the database. */
const shared: Store = {
  async get(path) { const { rows } = await db.query('select body, tag from shared where path = $1', [path]); return rows.length ? { text: rows[0].body, tag: String(rows[0].tag) } : null; },
  async put(path, text, tag) {
    if (!tag) return void await db.query('insert into shared (path, body) values ($1, $2) on conflict (path) do update set body = excluded.body, tag = shared.tag + 1', [path, text]);
    if (!(await db.query('update shared set body = $2, tag = tag + 1 where path = $1 and tag = $3', [path, text, tag])).rowCount) throw new Conflict();
  },
  del: async (paths) => { await db.query('delete from shared where path = any($1)', [paths]); },
};
/** Their photos are bigger and never change: each one has a name nobody used before. */
const pictures: Store = {
  async get(path) { const b = await blobs.get(path); return b && { text: b.toString('utf8'), tag: '' }; },
  put: (path, text) => blobs.put(path, text, 'text/plain'),
  del: blobs.del,
  link: (path) => blobs.link(path, { type: 'text/plain' }),
  room: blobs.room,
};

let made: ReturnType<typeof makeOnline>, guard: ReturnType<typeof makeDoor>, door: ReturnType<typeof makeOutside>, counts: ReturnType<typeof usage>, post: ReturnType<typeof mail>, begin: ReturnType<typeof start>, sheet: ReturnType<typeof page>, desk: ReturnType<typeof makeAdmin>, office: ReturnType<typeof makeOffice>;
/** scripts/try.mjs puts stand-ins here, so the real app runs on this computer without touching anything real. */
interface Tries { secret: string; db: typeof db; blobs: typeof blobs; shared: Store; pictures: Store; google: ReturnType<typeof google>; post: ReturnType<typeof resend> }
const tries = () => (globalThis as { bisnonnoTries?: Tries }).bisnonnoTries;
export const stores = () => ({ shared: tries()?.shared ?? shared, pictures: tries()?.pictures ?? pictures });
export function app() {
  if (made) return made;
  const t = tries(), secret = t?.secret ?? env.APP_SECRET ?? '', real = { db: t?.db ?? db, blobs: t?.blobs ?? blobs }, s = stores();
  if (secret.length < 32) throw new Error('APP_SECRET is missing');
  guard = makeDoor({ db: real.db, secret });
  const grant = makeGrant({ db: real.db, door: guard, read: readJsonAt }), research = makeResearch({ db: real.db, door: guard }), web = new Web();
  counts = usage({ id: env.OPENPANEL_CLIENT_ID, secret: env.OPENPANEL_CLIENT_SECRET, site: SITE, db: real.db, hash: guard.hash, later: waitUntil });
  const sends = t?.post ?? resend({ key: env.RESEND_API_KEY, from: env.ASK_FROM });
  post = mail({ db: real.db, door: guard, site: SITE, post: sends, later: waitUntil });
  begin = start({ door: guard, site: SITE, post: sends });
  made = makeOnline({ ...real, door: guard, grant, research, count: counts.count, google: t?.google ?? google({ id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET }) });
  desk = makeAdmin({ ...real, who: made.userOf, email: env.ADMIN_EMAIL, ours: env.ADMIN_OURS });
  office = makeOffice({ research, allowed: desk.allowed });
  sheet = page({ db: real.db, trees: trees(s.shared, s.pictures) });
  door = makeOutside({ ...real, door: guard, grant, research, online: made, page: sheet, web, count: counts.count, later: (work: () => Promise<unknown>) => { waitUntil(work()); } });
  return made;
}
/** What gets counted, and nothing else. */
export const counter = () => { app(); return counts; };
/** Emails to whoever keeps a tree. */
export const mailer = () => { app(); return post; };
/** What the family sees. */
export const familyPage = () => { app(); return sheet; };
/** The link to start, by email. */
export const starter = () => { app(); return begin; };
/** The page only for whoever runs the website. null when nobody was chosen, and then nothing else is even looked at. */
export const admin = () => { if (!env.ADMIN_EMAIL) return null; app(); return desk; };
/** The one thing that page can change: whether we may add to somebody's tree. */
export const researchDesk = () => { if (!env.ADMIN_EMAIL) return null; app(); return office; };
/** Agents from outside. */
export const outside = () => { app(); return door; };
