// The app on the website: the same rules and page as on a computer, with the family in a database.
// No AI works in here. People connect their own agent, and it comes in through mcp.js.
import { randomBytes } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { toGedcom } from '../gedcom.js';
import { hang, readTree } from '../import.js';
import { apart, merge } from '../merge.js';
import { isLang } from '../langs.js';
import { MAX_PICS } from '../limits.js';
import { FAMILY_LANGS } from '../mail.js';
import { gather } from '../more.js';
import { EDITS } from '../edits.js';
import { EMPTY, MIME, Refused } from '../tree.js';
import { HEADERS, picture } from './answers.js';
import { CloudTree, Conflict } from './cloud.js';
import { Out } from './door.js';
import { at, away, readBlob, readPatch, wantsAt } from './packed.js';
import { size, whyNot } from '../programs.js';
import { agentOf, allowed, EVENTS } from './usage.js';

/** The browser asks for a picture to show it, and it can go and get it somewhere else. */
const SHOWS = ['image', 'document', 'iframe', 'embed', 'object'];
const SPOT = /^[\w-]{24}$/, MAX_IN = 3_200_000;
const problem = (e) => ({ code: e.code ?? 'failed', message: e.message });
const known = (e) => e instanceof Refused || e instanceof Out;

/** Where the last copy of the whole tree for one agent waits. Each new one takes the place of the one before. */
export const copyAt = (tree, agent) => `answers/${tree}/copy-${agent}.json`;

export function online({ db, blobs, door, grant, research, google, count = () => {} }) {
  const load = (id, opts) => CloudTree.load(db, blobs, id, opts);
  async function treeOf(user) {
    const { rows } = await db.query('select id from trees where user_id = $1', [user.id]);
    if (rows.length) return rows[0].id;
    await db.query('insert into trees (id, user_id, data) values ($1, $2, $3) on conflict (user_id) do nothing', [randomBytes(12).toString('base64url'), user.id, JSON.stringify(EMPTY)]);
    return (await db.query('select id from trees where user_id = $1', [user.id])).rows[0].id;
  }

  /** Opens the tree, changes it and saves it. If somebody got there first, it starts over. */
  async function change(id, fn, hand, opts) {
    for (let i = 0; ; i++) {
      const t = await load(id, opts);
      if (hand) t.hand = hand;
      const out = await fn(t);
      // Only a trial: it was worked out and nothing is kept.
      if (t.dry) return out;
      try { await t.flush(async (q) => { await t.also?.(q); await hand?.holds?.(q); }); return out; } catch (e) {
        if (!(e instanceof Conflict) || i >= 8) throw e;
        await new Promise((r) => { setTimeout(r, 30 + Math.random() * 90 * (i + 1)); });
      }
    }
  }

  /** What somebody did to the tree before it came here. One that the rules don't let through is left out: they can still do it here. */
  function again(t, root, did) {
    for (const x of Array.isArray(did) ? did.slice(0, 500) : []) try { if (x?.what === 'merge') merge(t, { keep: x.a, drop: x.b }); else if (x?.what === 'apart') apart(t, { a: x.a, b: x.b }); } catch (e) { if (!(e instanceof Refused)) throw e; }
    if (typeof root === 'string' && Object.hasOwn(t.data.people, root)) t.setRoot(root);
  }

  const bytes = (data, max) => { if (typeof data !== 'string' || data.length > max * 1.4) throw new Refused('That file is too big.'); return Buffer.from(data, 'base64'); };
  // Files don't come through here if they can go straight to the storage. They wait in incoming/, and the tree takes them from there by the name they were given.
  const spot = (id, name) => { if (typeof name !== 'string' || !SPOT.test(name)) throw new Refused('Those files didn\'t arrive. Try again.'); return `incoming/${id}/${name}`; };
  /** A place for one file of this size. Nothing of it is in the tree yet. */
  async function room(id, size) {
    const name = randomBytes(18).toString('base64url');
    if (!Number.isSafeInteger(size) || size < 1) throw new Refused('Say how big the file is.');
    if (size > MAX_IN) throw new Refused('That file is too big.');
    return { name, at: await blobs.room(spot(id, name), size) };
  }
  /** Does something with the files that arrived. They go from there whatever happens: what the tree keeps, it keeps in its own place. */
  async function taken(id, names, work) {
    const paths = names.map((n) => spot(id, n));
    try {
      const all = await Promise.all(paths.map((p) => blobs.get(p)));
      if (all.some((b) => !b)) throw new Refused('Those files didn\'t arrive. Try again.');
      return await work(all);
    } finally { await blobs.del(paths).catch((e) => console.error('incoming:', e)); }
  }
  /** One file, wherever it is: in the message, or waiting in the storage. */
  const came = (id, { file, left }, work) => (left === undefined ? work(bytes(file, MAX_IN)) : taken(id, [left], ([b]) => work(b)));
  /** A change the person makes. */
  const mine = (what) => ({ who: null, agent: null, what });
  /** What changed in a tree and who did it, newest first. by: the agent that asks. Never transfers full patch bodies from Postgres. */
  const changes = async (id, by) => {
    if (by === undefined) {
      const { rows } = await db.query('select id, at, who, agent, what, about, patch is not null and undone is null as can, undone from changes where tree_id = $1 order by id desc limit 300', [id]);
      return rows.map((c) => ({ id: Number(c.id), at: c.at, by: c.who ?? 'the person', what: c.what, about: c.about, ...(c.undone && { undone: c.undone }), can: c.can }));
    }
    const { rows } = await db.query(`select id, at, who, agent, what, about, undone,
      case when jsonb_typeof(patch) = 'object' then coalesce(patch->'touched', '[]'::jsonb)
           when jsonb_typeof(patch) = 'array' then (select coalesce(jsonb_agg(concat(x->>'part', ' ', x->>'key')), '[]'::jsonb) from (select x from jsonb_array_elements(patch) x limit 20) y)
           else '[]'::jsonb end as touched
      from changes where tree_id = $1 order by id desc limit 300`, [id]);
    return rows.map((c) => ({ id: Number(c.id), at: c.at, by: c.who ?? 'the person', what: c.what, about: c.about, ...(c.undone && { undone: c.undone }), yours: c.agent === by, touched: c.touched ?? [] }));
  };

  const routes = {
    async 'GET state'(id, _, user) {
      const t = await load(id, { chat: true, log: true }), { readings, ...family } = t.data, { rows: [{ n, uncounted, unmailed }] } = await db.query('update users set seen = now() where id = $1 returning uncounted, unmailed, (select count(*)::int from agents where user_id = $1) as n', [user.id]);
      return { demo: false, agents: n, account: { mode: null, email: user.email, counted: !uncounted, mailed: !unmailed, research: await research.state(user.id) }, busy: false, family, chat: t.chat, log: t.rows.filter((x) => x.type === 'search' || x.type === 'second').slice(-200), share: t.share, version: t.version };
    },
    /** The page looks now and then, to see what an agent changed. */
    'GET live': async (id, _, user) => ({ ...(process.env.NEXT_PUBLIC_BUILD && { build: process.env.NEXT_PUBLIC_BUILD }), ...(await db.query('select version, (select count(*)::int from agents where user_id = $2) as agents from trees where id = $1', [id, user.id])).rows[0] }),
    /** Many at once, in one go: a page at a time means saving the whole tree for each one. */
    async 'POST pages'(id, { files, left }, user) {
      const list = left ?? files;
      if (!Array.isArray(list) || !list.length || list.length > 40) throw new Refused('Send between 1 and 40 pictures at a time.');
      await door.limit(`pages ${user.id}`, 300);
      const add = (all) => change(id, (t) => all.map((b) => t.addPage(b)));
      return { pages: await (left ? taken(id, left, add) : add(files.map((f) => bytes(f, MAX_IN)))) };
    },
    /** Where to leave files. Each address takes one, of the size that was said. */
    async 'POST room'(id, { sizes }, user) {
      if (!Array.isArray(sizes) || !sizes.length || sizes.length > 40) throw new Refused('Send between 1 and 40 files at a time.');
      await door.limit(`room ${user.id}`, 400);
      return { rooms: await Promise.all(sizes.map((n) => room(id, n))) };
    },
    async 'POST page'(id, body, user) { await door.limit(`page ${user.id}`, 700); return { page: await came(id, body, (b) => change(id, (t) => t.addPage(b))) }; },
    // The agents this person connected, and what everybody changed
    'GET agents': async (_, __, user) => ({ agents: await grant.list(user.id) }),
    async 'POST disconnect'(id, { id: agent }, user) { await grant.drop(user.id, String(agent)); await blobs.del([copyAt(id, String(agent))]); return {}; },
    /** Whether an agent may mark a parent as proven when they say so. */
    async 'POST allow'(_, { id: agent, prove }, user) { return { can: await grant.allow(user.id, String(agent), prove === true) }; },
    'GET changes': async (id) => ({ changes: await changes(id) }),
    async 'POST undo'(id, { id: n }) {
      const { rows: [c] } = await db.query('select patch from changes where id = $1 and tree_id = $2 and undone is null', [Number.isSafeInteger(n) ? n : 0, id]);
      const patch = c?.patch ? await readPatch(blobs, c.patch) : null;
      if (!patch) throw new Refused('That change can\'t be undone here.');
      await change(id, (t) => t.undo(n, patch), mine('undo'));
      return {};
    },
    /** Everything the family's link has and this account doesn't. The browser opens it, and its pictures are pages here by now. */
    async 'POST gather'(id, { pages, ...body }, user) {
      await door.limit(`import ${user.id}`, 30);
      let from;
      try { from = await came(id, body, (b) => JSON.parse(gunzipSync(b, { maxOutputLength: 60_000_000 }))); } catch { throw new Refused('That tree is too big.'); }
      return change(id, (t) => { t.snapshot(); return gather(t, from, new Map(Object.entries(pages ?? {}).filter(([, p]) => t.pages.has(p)))); }, mine('gather'));
    },
    /** root and did: who the tree starts from, and what the person put right, when they had it open on the tree's page before (lib/waiting.ts). A file gives everybody the same number here and there. */
    async 'POST import'(id, { file, left, name, replace, pages, root, did }, user) {
      await door.limit(`import ${user.id}`, 30);
      let raw = await came(id, { file, left }, async (b) => b);
      if (raw[0] === 0x1f && raw[1] === 0x8b) try { raw = gunzipSync(raw, { maxOutputLength: 60_000_000 }); } catch { throw new Refused('That tree is too big.'); }
      const { data, report, pictures } = await readTree(raw, String(name ?? 'tree.ged').slice(0, 200)), at = new Map(Object.entries(pages ?? {}));
      // The browser already sent the pictures of the zip. A scan goes with its document, and the rest in the album.
      hang(data, pictures, (path) => { const page = at.get(path.split(/[\\/]/).pop()); return page && String(page); });
      const kept = await change(id, (t) => { if (Object.keys(t.data.people).length && replace !== true) throw new Refused('There is already a family here.'); for (const page of [...Object.values(data.sources), ...(data.pictures ?? [])].map((p) => p.page).concat(Object.values(data.people).map((p) => p.photo))) if (page && !t.pages.has(page)) throw new Refused('Those pictures didn\'t arrive. Try again.'); const old = t.replace(structuredClone(data)); again(t, root, did); return old; }, mine('import'));
      return { ...report, kept };
    },
    /** Starts an empty tree right in the browser with the person and optionally their parents. */
    async 'POST begin'(id, { me, sex, mother, father, motherLiving, fatherLiving }) {
      const who = typeof me === 'string' ? me.trim().slice(0, 200) : '';
      if (!who) throw new Refused('Write your name first.');
      const mom = typeof mother === 'string' ? mother.trim().slice(0, 200) : '', dad = typeof father === 'string' ? father.trim().slice(0, 200) : '';
      await change(id, (t) => {
        if (Object.keys(t.data.people).length) throw new Refused('There is already a family here.');
        const self = t.savePerson({ name: who, sex: sex === 'M' || sex === 'F' ? sex : undefined, living: true, is_root: true });
        if (mom || dad) {
          const src = t.addSource({ kind: 'memory', title: 'Starting the tree', says: 'Entered when starting the tree.', told_by: who });
          const addParent = (name, pSex, living) => {
            const p = { id: t.newId('p'), name, sex: pSex, living, sources: [src.id] };
            t.data.people[p.id] = p;
            t.save();
            t.saveLink({ child: self.id, parent: p.id, grade: 'family', why: 'Entered when starting the tree', sources: [src.id] });
          };
          if (mom) addParent(mom, 'F', motherLiving !== false);
          if (dad) addParent(dad, 'M', fatherLiving !== false);
        }
      }, mine('begin'));
      return {};
    },
    async 'POST photo'(id, { id: person, ...body }) { const put = (b) => change(id, (t) => { t.person(person); t.setPhoto(person, b && t.addPage(b)); }); await (body.file || body.left ? came(id, body, put) : put(null)); return {}; },
    ...Object.fromEntries(Object.entries(EDITS).map(([what, work]) => [`POST ${what}`, async (id, body) => { await change(id, (t) => { work(t, body); }, mine(what)); return {}; }])),
    /** Two people who are one. It's in the history, so it can be undone. */
    async 'POST merge'(id, { keep, drop }) { await change(id, (t) => { merge(t, { keep, drop }); }, mine('merge')); return {}; },
    /** Where the copy for the family is. It opens with a link, so we could read that one too. */
    async 'POST share'(id, { share }, _, tell) {
      const s = share && { id: String(share.id).slice(0, 40), key: String(share.key).slice(0, 60), owner: String(share.owner).slice(0, 60), title: String(share.title ?? '').slice(0, 80), version: Number(share.version) || 0, ...(FAMILY_LANGS.includes(share.lang) && { lang: share.lang }), ...(isLang(share.reads) && { reads: share.reads }), ...(share.whole === true && { whole: true }), ...(share.hand === true && { hand: true }), pics: Object.fromEntries(Object.entries(share.pics ?? {}).slice(0, MAX_PICS).map(([a, b]) => [String(a).slice(0, 40), String(b).slice(0, 40)])) };
      const { rows: [was] } = await db.query('update trees t set share = $2 from (select id, share from trees where id = $1) o where t.id = o.id returning o.share', [id, s ? JSON.stringify(s) : null]);
      if (s && was?.share?.id !== s.id) tell('family_link_made', { where: 'app' });
      return {};
    },
    /** They choose whether what they use is counted. */
    async 'POST counted'(_, { on }, user) { await db.query('update users set uncounted = $2 where id = $1', [user.id, on !== true]); return {}; },
    /** They choose whether they get an email when their family writes. */
    async 'POST mailed'(_, { on }, user) { await db.query('update users set unmailed = $2 where id = $1', [user.id, on !== true]); return {}; },
    /** Whether we may add to their tree (research.js), and that they saw that we turned it on. */
    async 'POST research'(_, { on }, user) { await research.choose(user.id, on === true); return { research: await research.state(user.id) }; },
    async 'POST research-told'(_, __, user) { await research.told(user.id); return {}; },
    async 'POST forget'(id, { sure }, user) {
      if (sure !== true) throw new Refused('Say you\'re sure.');
      for (const of of ['pages', 'incoming', 'answers', 'trees', 'history', 'changes']) await blobs.clear(`${of}/${id}/`);
      await db.query('delete from users where id = $1', [user.id]);
      return { gone: true };
    },
  };

  /** What each of these says when it worked. Whoever deletes their account is counted as nobody. */
  const COUNTED = {
    'POST import': (_, r) => ['tree_imported', { where: 'app', people: size(r.people), program: r.program }],
    'POST gather': () => ['family_link_joined', { where: 'app' }],
    'POST check': (b) => ['parent_checked', { answer: b.ok === true ? 'proven' : 'taken back' }],
    'POST merge': () => ['people_joined', { where: 'app' }],
    'POST photo': (b) => (b.file || b.left) && ['picture_added', { where: 'app' }],
    'POST undo': () => ['change_undone'], 'POST disconnect': () => ['agent_disconnected'],
  };

  const answer = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { ...HEADERS, ...headers } });
  const NAME = (url, what = '') => `${url.protocol === 'https:' ? '__Host-' : ''}bisnonno${what}`;
  const bake = (url, what, value, age) => `${NAME(url, what)}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${url.protocol === 'https:' ? '; Secure' : ''}`;
  const cookie = (url, value, age) => ({ 'Set-Cookie': bake(url, '', value, age) });
  const jar = (request, name) => new RegExp(`(?:^|; )${name}=([\\w.-]+)`).exec(request.headers.get('cookie') ?? '')?.[1];
  const send = (to, ...cookies) => { const h = new Headers({ ...HEADERS, Location: to }); for (const c of cookies) h.append('Set-Cookie', c); return new Response(null, { status: 302, headers: h }); };

  /** To Google and back. Whatever happens, the person ends up on the app's page. */
  async function withGoogle(request, name, ip, url) {
    const back = `${url.origin}/api/app/google-back/`, forget = bake(url, '-google', '', 0);
    try {
      if (name === 'GET google') { const { to, trip } = google.go(back); return send(to, bake(url, '-google', trip, 600)); }
      await door.limit(`enter ${ip}`, 40);
      const { token, id, fresh } = await door.enterGoogle(await google.back(url.searchParams, jar(request, NAME(url, '-google')), back));
      count(fresh ? 'signed_up' : 'signed_in', {}, { user: id, request, ip });
      return send(jar(request, NAME(url, '-ask')) ? '/connect/' : '/app/', forget, bake(url, '', token, 60 * 86400));
    } catch (e) {
      if (!known(e)) console.error('google:', e.message);
      return send(`/app/#sorry=${known(e) && e.code ? e.code : 'google'}`, forget);
    }
  }

  /** Who is asking, or null when nobody has come in. */
  async function userOf(request, url = new URL(request.url)) { try { return await door.who(jar(request, NAME(url))); } catch (e) { if (!(e instanceof Out)) throw e; return null; } }

  /** request: a normal Request. path: what comes after /api/app/. */
  async function handle(request, path, ip, url = new URL(request.url)) {
    const name = `${request.method} ${path.replace(/\/$/, '')}`;
    const token = jar(request, NAME(url));
    if (name === 'GET google' || name === 'GET google-back') return withGoogle(request, name, ip, url);
    try {
      let body = {};
      if (request.method === 'POST') {
        if (request.headers.get('origin') !== url.origin || !request.headers.get('content-type')?.startsWith('application/json')) return answer({ message: 'Not from here.' }, 403);
        body = await request.json().catch(() => null);
        if (!body || typeof body !== 'object') throw new Refused('That message was broken.');
      } else if (request.method !== 'GET') return answer({ message: 'Not here.' }, 404);
      if (name === 'POST enter') { await door.limit(`enter ${ip}`, 40); return answer({}, 200, cookie(url, await door.enterLink(body.link), 60 * 86400)); }
      // An agent asks to come in. What it asked waits behind a cookie, so only this browser can answer.
      const ask = jar(request, NAME(url, '-ask'));
      if (name === 'GET ask') {
        const asked = ask ? await grant.asked(ask) : null, me = await userOf(request, url);
        const shared = !!me && (await db.query('select 1 from trees where user_id = $1 and share is not null', [me.id])).rows.length > 0;
        return answer({ asked, email: me?.email ?? null, shared });
      }
      // The tree's page wants to know what to offer: whether they came in, and whether their account has a tree already.
      if (name === 'GET me') {
        const me = await userOf(request, url);
        if (!me) return answer({ email: null, people: 0 });
        const { rows: [r] } = await db.query(`select data->>'n' as n, data->>'at' as at, data->>'packed' as packed, case when jsonb_typeof(data->'people') = 'object' then (select count(*)::int from jsonb_object_keys(data->'people')) end as people from trees where user_id = $1`, [me.id]);
        let people = 0;
        if (r?.n != null) people = Number(r.n);
        else if (r?.people != null) people = r.people;
        else if (r?.at || r?.packed) people = Object.keys(JSON.parse(await readBlob(blobs, r.at ? { at: r.at } : { packed: r.packed })).people ?? {}).length;
        return answer({ email: me.email, people });
      }
      const user = await door.who(token);
      // What they used in the app, which counts with their number like the rest. Only what the list lets a page say.
      if (name === 'POST used') { const { name: what, ...how } = body; if (Object.hasOwn(EVENTS, what ?? '') && EVENTS[what].pages && allowed(what, how)) count(what, how, { user: user.id, request, ip }); return answer({}); }
      if (name === 'POST ask') {
        const asked = ask ? await grant.asked(ask) : null, can = Array.isArray(body.can) ? body.can : [], to = await grant.decide(ask, user.id, { id: body.id, ok: body.ok, can }, url.origin), agent = agentOf(asked?.name), who = { user: user.id, request, ip };
        if (body.ok === true) count('agent_connected', { agent, can: can.includes('write') ? 'change' : 'read', family: can.includes('family') ? 'yes' : 'no' }, who); else count('agent_refused', { agent }, who);
        return answer({ to }, 200, { 'Set-Cookie': bake(url, '-ask', '', 0) });
      }
      if (name === 'POST leave') { await door.leave(token); return answer({}, 200, cookie(url, '', 0)); }
      const id = await treeOf(user), tell = (what, how) => count(what, how, { user: user.id, request, ip });
      if (name === 'GET tree-ged' || name === 'GET all-json') tell('tree_downloaded', { what: name === 'GET all-json' ? 'everything' : url.searchParams.get('pictures') === '1' ? 'with pictures' : 'tree' });
      if (name === 'GET tree-ged') return away(request, toGedcom((await load(id)).data, { pictures: url.searchParams.get('pictures') === '1' }), { ...HEADERS, 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': 'attachment; filename="family.ged"' }, { blobs, path: `answers/${id}/ged` });
      if (name === 'GET all-json') { const t = await load(id, { chat: true, log: true }); return away(request, JSON.stringify({ family: t.data, chat: t.chat, log: t.rows, research: await research.all(user.id) }, null, 2), { ...HEADERS, 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="bisnonno.json"' }, { blobs, path: `answers/${id}/all` }); }
      const page = /^GET pages\/(g\d+)-(\w+)$/.exec(name), file = page && `${page[1]}.${page[2]}`;
      if (page) {
        const { rows } = await db.query('select 1 from pages where tree_id = $1 and id = $2', [id, file]), shows = SHOWS.includes(request.headers.get('sec-fetch-dest'));
        // It's theirs, so they get an address that opens it for a while, and it doesn't come through here. A page open since before asks without saying that it can.
        if (rows.length && (shows || wantsAt(request))) {
          const there = await blobs.link(`pages/${id}/${file}`, { type: MIME[page[2]], steady: true });
          // Not kept: the page may ask for the same picture later to send it, and where the storage can't be read from a page it would end up there.
          return shows ? new Response(null, { status: 302, headers: { ...HEADERS, Location: there } }) : at(there, HEADERS);
        }
        const b = rows.length && await blobs.get(`pages/${id}/${file}`);
        return b ? picture(b, HEADERS, { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", 'Cache-Control': 'private, max-age=86400' }) : answer({ message: 'Not here.' }, 404);
      }
      if (!Object.hasOwn(routes, name)) return answer({ message: 'Not here.' }, 404);
      let out;
      try { out = await routes[name](id, body, user, tell); } catch (e) { if (name === 'POST import' && !/already a family/.test(e.message)) tell('tree_not_imported', { where: 'app', why: whyNot(e.message) }); throw e; }
      const said = Object.hasOwn(COUNTED, name) && COUNTED[name](body, out);
      if (said) tell(...said);
      if (out.gone) count('account_deleted', {}, { request, ip });
      if (name === 'GET state') return away(request, JSON.stringify(out), { ...HEADERS, 'Content-Type': 'application/json' }, { blobs, path: `answers/${id}/state` });
      return answer(out, 200, out.gone ? cookie(url, '', 0) : {});
    } catch (e) {
      if (e instanceof Out) return answer(problem(e), 401);
      if (e instanceof Conflict) return answer({ code: 'busy', message: 'Something else changed the tree. Try again.' }, 409);
      if (known(e)) return answer(problem(e), 400);
      console.error('online:', e);
      return answer({ code: 'failed', message: 'Something broke on our side. Try again in a minute.' }, 500);
    }
  }
  return { handle, userOf, load, change, treeOf, changes, bake, room, taken };
}
