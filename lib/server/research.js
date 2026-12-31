// Bisnonno research: we search for somebody and add what we found to their tree, only while a setting of theirs is on.
// They can turn it on, and so can we when they ask us for a search. They can turn it off at any moment, and then only they can turn it on again.
// Nobody signs in as anybody: whoever runs the website gets a code for one account (admin.js says who that is). It works once, and it opens the MCP for an hour, in that account and no other.
import { randomBytes } from 'node:crypto';
import { Refused } from '../tree.js';

/** What their history calls us, and the mark on what we changed. Agents have a random one of the same length. */
export const NAME = 'Bisnonno research', MARK = 'bis-research';
/** What our agent may do. Not the family's page, and not marking a parent as proven. */
const CAN = ['write'];
const CODE = 10, ACCESS = 60, WHY = 200;
/** An agent that somebody connects can't come in with our name. */
export const isOurs = (name) => /bisnonnoresearch/i.test(String(name ?? '').normalize('NFKC').replace(/[^\p{L}]/gu, ''));

const HEADERS = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow' };
const NOW = 'select id, is_on, ours, why, at from research where user_id = $1 order by id desc limit 1';

export function research({ db, door }) {
  const random = () => randomBytes(32).toString('base64url'), hashed = (kind, x) => door.hash(`research ${kind}`, String(x ?? ''));
  const shown = (r) => (r ? { on: r.is_on, ours: r.ours, why: r.why, at: r.at } : { on: false });

  /** On or off, one at a time for each account, with who did it and why. Turning it off also ends whatever was open. */
  const turn = (user, on, ours, why = '') => db.tx(async (q) => {
    if (!(await q('select 1 from users where id = $1 for update', [user])).rows.length) throw new Refused('That account is gone.');
    const { rows: [was] } = await q(NOW, [user]);
    if (ours && on && was && !was.is_on && !was.ours) throw new Refused('They turned it off, so only they can turn it on again.');
    // Their no is always written down, also when it was off already. Anything else that changes nothing isn't.
    const no = !on && !ours;
    if (no) await q('update research set told = now() where user_id = $1 and told is null', [user]);
    if ((was?.is_on ?? false) === on && !(no && (!was || was.ours))) return shown(was);
    if (!on) await q('delete from research_keys where user_id = $1 and used is null', [user]);
    if (!on) await q('update research_keys set until = least(until, now()) where user_id = $1', [user]);
    return shown((await q('insert into research (user_id, is_on, ours, why) values ($1, $2, $3, $4) returning is_on, ours, why, at', [user, on, ours, why])).rows[0]);
  });
  /** A key that still opens: not expired, and the setting is on and is the same one it was made for. */
  const LIVE = 'k.until > now() and r.is_on and r.id = (select max(id) from research where user_id = k.user_id)';

  return {
    /** How it is now, for them. news: we turned it on and they haven't been told. last: when we last went in. */
    async state(user) {
      const { rows: [r] } = await db.query(NOW, [user]);
      if (!r) return { on: false };
      const { rows: [more] } = await db.query("select (select json_build_object('why', why, 'at', at) from research where user_id = $1 and is_on and ours and told is null order by id desc limit 1) as news, (select max(used) from research_keys where user_id = $1 and kind = 'access') as last", [user]);
      return { ...shown(r), ...(more.news && { news: more.news }), ...(more.last && { last: more.last }) };
    },
    /** Everything about it, for the file with all we keep about them. */
    all: async (user) => (await db.query('select is_on as on, ours, why, at from research where user_id = $1 order by id', [user])).rows,
    told: (user) => db.query('update research set told = now() where user_id = $1 and is_on and ours and told is null', [user]),
    /** They choose. */
    choose: (user, on) => turn(user, on, false),
    /** We do. why: they read it. */
    async ours(user, on, why) {
      const said = String(why ?? '').replace(/\p{C}/gu, ' ').trim();
      if (on && (said.length < 3 || said.length > WHY)) throw new Refused(`Say why, in 3 to ${WHY} letters.`);
      return turn(user, on, true, on ? said : '');
    },
    /** A code for our agent. The last one is the only one that works. */
    code: (user) => db.tx(async (q) => {
      // The same turn as switching it off, so a code can't be made for something that is ending.
      await q('select 1 from users where id = $1 for update', [user]);
      const { rows: [r] } = await q(NOW, [user]), code = random();
      if (!r?.is_on) throw new Refused('It\'s off in that account.');
      await q("delete from research_keys where user_id = $1 and kind = 'code'", [user]);
      await q("insert into research_keys (hash, user_id, research_id, kind, until) values ($1, $2, $3, 'code', now() + make_interval(mins => $4))", [hashed('code', code), user, r.id, CODE]);
      return { code, minutes: CODE };
    }),
    /** The code in, an hour out. null when it doesn't work: used, too old, or the setting changed. */
    swap: (code) => db.tx(async (q) => {
      const { rows: [k] } = await q(`delete from research_keys k using research r where k.hash = $1 and k.kind = 'code' and r.id = k.research_id and ${LIVE} returning k.user_id, k.research_id`, [hashed('code', code)]);
      if (!k) return null;
      const token = random();
      await q("insert into research_keys (hash, user_id, research_id, kind, until, used) values ($1, $2, $3, 'access', now() + make_interval(mins => $4), now())", [hashed('access', token), k.user_id, k.research_id, ACCESS]);
      return { access_token: token, token_type: 'Bearer', expires_in: ACCESS * 60 };
    }),
    /** Whose tree this opens, or null. Asked on every call, so it ends the moment they turn it off. */
    async who(token) {
      if (!/^[\w-]{43}$/.test(token ?? '')) return null;
      const { rows: [k] } = await db.query(`select k.hash, k.user_id, k.used < now() - interval '1 minute' as old from research_keys k join research r on r.id = k.research_id where k.hash = $1 and k.kind = 'access' and ${LIVE}`, [hashed('access', token)]);
      if (!k) return null;
      if (k.old) await db.query('update research_keys set used = now() where hash = $1', [k.hash]);
      return { id: MARK, user: k.user_id, name: NAME, can: CAN, ours: true, key: k.hash };
    },
    /** The same question about a tree, for the addresses we were given while it was open. */
    still: async (tree) => (await db.query(`select 1 from research_keys k join research r on r.id = k.research_id join trees t on t.user_id = k.user_id where t.id = $1 and k.kind = 'access' and ${LIVE} limit 1`, [tree])).rows.length > 0,
    /** Asked again while a change is being saved, in the same breath. Turning it off waits for that, or this finds it off and nothing is saved. */
    async holds(q, key) {
      await q('select 1 from users where id = (select user_id from research_keys where hash = $1) for share', [key]);
      if (!(await q(`select 1 from research_keys k join research r on r.id = k.research_id where k.hash = $1 and ${LIVE}`, [key])).rows.length) throw new Refused('They turned this off, or the hour is over. Nothing was saved.');
    },
    /** Our agent is done before the hour is. */
    leave: (token) => db.query('update research_keys set until = least(until, now()) where hash = $1', [hashed('access', token)]),
  };
}

/**
 * The one thing that the admin's page can change, apart from admin.js, which only looks. allowed: admin.js, which asks who it is.
 * For everybody else, and for another site that uses their browser, it doesn't exist.
 * @param {any} how
 */
export function desk({ research: r, allowed }) {
  const json = (body, status = 200) => Response.json(body, { status, headers: HEADERS });
  return async function handle(request, url = new URL(request.url)) {
    try {
      const own = request.method === 'POST' && request.headers.get('origin') === url.origin && request.headers.get('content-type')?.startsWith('application/json');
      if (!own || !(await allowed(request, url))) return new Response(null, { status: 404, headers: HEADERS });
      const { id, what, why } = (await request.json().catch(() => null)) ?? {};
      if (typeof id !== 'string') throw new Refused('Which account?');
      if (what === 'on') return json(await r.ours(id, true, why));
      if (what === 'off') return json(await r.ours(id, false));
      if (what === 'code') return json(await r.code(id));
      throw new Refused('Nothing to do.');
    } catch (e) {
      if (e instanceof Refused) return json({ message: e.message }, 400);
      console.error('research:', e);
      return json({ message: 'Something broke on our side. Nothing changed.' }, 500);
    }
  };
}
