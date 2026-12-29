// Who is who: their Google account and a cookie.
import { createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { Refused } from '../tree.js';

const DAYS = 60;
export class Out extends Error { constructor() { super('Come in first.'); this.code = 'enter'; } }

export function door({ db, secret }) {
  const signing = Buffer.from(hkdfSync('sha256', secret, '', 'bisnonno sign', 32));
  const hash = (...x) => createHmac('sha256', signing).update(JSON.stringify(x)).digest('hex');
  const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
  const clean = (email) => { const e = String(email ?? '').trim().toLowerCase(); if (e.length > 200 || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]{2,}$/.test(e)) throw Object.assign(new Refused('That email doesn\'t look right.'), { code: 'email' }); return e; };

  /** Counts in the database, so every copy of the server sees the same number. per: 'hour' or 'day'. Gives back a way to take this one off again, for when nothing came of it. */
  async function limit(key, max, per = 'hour') {
    const row = [hash('limit', key), per], { rows } = await db.query('insert into limits (key, hour, n) values ($1, date_trunc($2, now()), 1) on conflict (key, hour) do update set n = limits.n + 1 returning n', row);
    if (rows[0].n === 1 && Math.random() < 0.05) await db.query("delete from limits where hour < now() - interval '1 day'");
    if (rows[0].n > max) throw Object.assign(new Refused('Too many in an hour. Try again later.'), { code: 'many' });
    return () => db.query('update limits set n = n - 1 where key = $1 and hour = date_trunc($2, now())', row);
  }

  async function session(id) {
    const token = randomBytes(32).toString('base64url');
    await db.query('delete from sessions where until < now()');
    await db.query(`insert into sessions (hash, user_id, until) values ($1, $2, now() + interval '${DAYS} days')`, [hash('session', token), id]);
    return token;
  }
  const fresh = () => randomBytes(12).toString('base64url');

  return {
    limit, hash, same, clean,
    /** sub is Google's own number for the person. An email can end up with somebody else, and that number can't. */
    async enterGoogle({ sub, email }) {
      const { rows: known } = await db.query('select id from users where google = $1', [sub]);
      if (known.length) return { token: await session(known[0].id), id: known[0].id, fresh: false };
      const { rows } = await db.query('insert into users (id, email, google) values ($1, $2, $3) on conflict (email) do update set google = excluded.google where users.google is null returning id, made > now() - interval \'1 minute\' as fresh', [fresh(), clean(email), sub]);
      if (!rows.length) throw Object.assign(new Refused('That email belongs to another account.'), { code: 'other' });
      return { token: await session(rows[0].id), id: rows[0].id, fresh: rows[0].fresh };
    },
    /** A link that works once, made with scripts/link.mjs. */
    async link(email) { const who = clean(email), token = randomBytes(32).toString('base64url'); await db.query("insert into codes (who, hash, until) values ($1, $2, now() + interval '7 days')", [`link ${hash('link', token)}`, who]); return token; },
    async enterLink(token) {
      const { rows } = await db.query('delete from codes where who = $1 and until > now() returning hash', [`link ${hash('link', String(token ?? ''))}`]);
      if (!rows.length) throw Object.assign(new Refused('That link was used already, or it has expired.'), { code: 'link' });
      const { rows: user } = await db.query('insert into users (id, email) values ($1, $2) on conflict (email) do update set email = excluded.email returning id', [fresh(), rows[0].hash]);
      return session(user[0].id);
    },
    async who(token) {
      if (!token) throw new Out();
      const { rows } = await db.query('select u.id, u.email from sessions s join users u on u.id = s.user_id where s.hash = $1 and s.until > now()', [hash('session', token)]);
      if (!rows.length) throw new Out();
      return rows[0];
    },
    leave: (token) => db.query('delete from sessions where hash = $1', [hash('session', token)]),
  };
}
