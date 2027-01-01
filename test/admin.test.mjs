import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { admin } from '../lib/server/admin.js';
import { follower } from '../lib/server/follow.js';
import { pack } from '../lib/server/packed.js';
import { page } from '../lib/server/page.js';
import { desk as office } from '../lib/server/research.js';
import { trees } from '../lib/trees.ts';
import { Shared, secret } from '../lib/vault.js';
import { world } from './world.mjs';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const ged = Buffer.from('0 HEAD\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME Rosa /Prova/\n1 BIRT\n2 DATE 3 MAR 1881\n1 DEAT\n0 @I2@ INDI\n1 NAME Antonio /Prova/\n1 DEAT\n0 @I3@ INDI\n1 NAME Lucia /Prova/\n1 BIRT\n2 DATE 4 APR 1999\n0 @I4@ INDI\n1 NAME Carlo /Prova/\n1 DEAT\n0 @F@ FAM\n1 HUSB @I2@\n1 CHIL @I1@\n0 TRLR\n').toString('base64');
const BOSS = 'boss@example.com';

async function start(t, how = {}) {
  const w = await world(); t.after(w.close);
  const desk = admin({ db: w.db, blobs: { get: async (p) => w.files.get(p) ?? null }, who: w.app.userOf, email: BOSS, ours: 'other@example.com', ...how });
  // Shared trees where the website keeps them.
  const store = { get: async (p) => { const [r] = (await w.db.query('select body, tag from shared where path = $1', [p])).rows; return r ? { text: r.body, tag: String(r.tag) } : null; }, put: async (p, x) => { await w.db.query('insert into shared (path, body) values ($1, $2) on conflict (path) do update set body = excluded.body', [p, x]); }, del: async (l) => { await w.db.query('delete from shared where path = any($1)', [l]); } }, api = trees(store);
  // The clock of this database only counts milliseconds, and two can come in within one. Whoever was here gets older, so the order is always known.
  const come = async (email) => { await w.db.query("update users set made = made - interval '1 second'"); const { cookie } = await w.trip({ email, sub: `g ${email}` }); return { cookie, post: (p, b = {}) => w.call(p, b, { cookie }), state: async () => (await w.call('state', undefined, { cookie })).body }; };
  const ask = (path, { cookie = '', method = 'GET', headers } = {}) => desk.handle(new Request(`${w.origin}/api/admin/${path}`, { method, headers: { cookie, ...headers } }), path);
  const into = (cookie, headers) => desk.allowed(new Request(`${w.origin}/admin/`, { headers: { ...(cookie && { cookie }), ...headers } }));
  /** A family's page for an account, and its link. */
  const share = async (me, made = {}) => {
    const s = new Shared({ key: secret(), owner: secret(), via: async (what, b) => api[what](b, { id: 'x' }) });
    // The browser's own way in talks to the internet, so the first copy goes up by hand.
    const { gate } = await keys(s.key); s.id = (await api.create({ tree: 'x', gate, owner: s.owner }, { id: 'x' })).id;
    await me?.post('share', { share: { id: s.id, key: s.key, owner: s.owner, title: 'Provas', version: 1, pics: {}, ...made } });
    return s;
  };
  const id = async (email) => (await w.db.query('select id from users where email = $1', [email])).rows[0].id, row = async (email) => (await desk.accounts()).list.find((x) => x.email === email);
  /** What a button on the page sends. */
  const press = async (body, cookie) => { const r = await office({ research: w.research, allowed: desk.allowed, send: follower({ db: w.db, online: w.app, page: page({ db: w.db, trees: api }) }).send })(new Request(`${w.origin}/api/admin/research/`, { method: 'POST', headers: { cookie, origin: w.origin, 'content-type': 'application/json' }, body: JSON.stringify(body) })); return { status: r.status, body: await r.json().catch(() => null) }; };
  return { ...w, desk, come, ask, into, share, id, row, press };
}
async function keys(key) {
  const base = await crypto.subtle.importKey('raw', Buffer.from(key, 'base64url'), 'HKDF', false, ['deriveBits']), bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: new TextEncoder().encode('bisnonno gate') }, base, 256);
  return { gate: Buffer.from(bits).toString('base64url') };
}
const everything = async (db) => { const out = {}; for (const { table_name: n } of (await db.query("select table_name from information_schema.tables where table_schema = 'public' order by 1")).rows) out[n] = (await db.query(`select x::text from "${n}" x order by 1`)).rows; return JSON.stringify(out); };

test('only one account gets in, and only with Google', async (t) => {
  const w = await start(t), boss = await w.come(BOSS), other = await w.come('other@example.com'), ana = await w.come('ana@example.com');
  assert.equal(await w.into(boss.cookie), true);
  for (const c of [other.cookie, ana.cookie, '', '__Host-bisnonno=made-up', boss.cookie.replace('__Host-', '')]) assert.equal(await w.into(c), false, c);
  // An agent of that same account has a token, not a session. Neither the token nor the token in the cookie's place opens it.
  const me = await w.person(BOSS), agent = await me.agent({ can: ['write', 'family'] }), { access_token: token } = agent.tokens;
  assert.equal(await w.into('', { authorization: `Bearer ${token}` }), false);
  assert.equal(await w.into(`__Host-bisnonno=${token}`), false);
  await boss.post('leave');
  assert.equal(await w.into(boss.cookie), false);
});

test('a link made by hand for that address isn\'t enough', async (t) => {
  const w = await start(t), me = await w.person(BOSS);
  assert.equal(await w.into(me.cookie), false);
});

test('without the setting nobody gets in', async (t) => {
  for (const email of [undefined, '', '  ']) { const w = await start(t, { email }), boss = await w.come(BOSS); assert.equal(await w.into(boss.cookie), false); assert.equal((await w.ask('tree/x', { cookie: boss.cookie })).status, 404); }
});

test('what the page asks for is checked again, and there is only looking', async (t) => {
  const w = await start(t), boss = await w.come(BOSS), ana = await w.come('ana@example.com'), id = await w.id('ana@example.com');
  await ana.post('import', { file: ged, name: 'x.ged' });
  const [page] = (await ana.post('pages', { files: [PNG] })).body.pages, path = `picture/${id}/${page.replace('.', '-')}`;
  for (const p of [`tree/${id}`, path]) {
    const r = await w.ask(p, { cookie: boss.cookie });
    assert.equal(r.status, 200, p); assert.match(r.headers.get('cache-control'), /no-store/); assert.match(r.headers.get('x-robots-tag'), /noindex/);
    for (const how of [{ cookie: ana.cookie }, {}, { cookie: boss.cookie, method: 'POST' }, { cookie: boss.cookie, method: 'DELETE' }]) assert.equal((await w.ask(p, how)).status, 404, JSON.stringify(how));
  }
  for (const p of ['tree/nobody', `picture/${id}/g99-png`, `picture/${id}/..-x`, `picture/${await w.id(BOSS)}/${page.replace('.', '-')}`, '', 'state', `tree/${id}/more`]) assert.equal((await w.ask(p, { cookie: boss.cookie })).status, 404, p);
});

test('looking changes nothing, and it doesn\'t show who may be alive', async (t) => {
  const w = await start(t), boss = await w.come(BOSS), ana = await w.come('ana@example.com'), id = await w.id('ana@example.com');
  await ana.post('import', { file: ged, name: 'x.ged' });
  const lucia = Object.values((await ana.state()).family.people).find((p) => p.name === 'Lucia Prova');
  await ana.post('photo', { id: Object.values((await ana.state()).family.people).find((p) => p.name === 'Rosa Prova').id, file: PNG });
  const s = await w.share(ana); await s.note({ name: 'Bea', text: 'Hello', person: null }, secret());
  await w.counted(); const counted = w.counts && (await w.counted()).length, before = await everything(w.db), mails = (await w.mailed()).length;
  await w.desk.accounts(); assert.equal((await w.desk.about(id)).email, 'ana@example.com');
  const tree = await (await w.ask(`tree/${id}`, { cookie: boss.cookie })).json(), rosa = Object.values(tree.people).find((p) => p.name === 'Rosa Prova');
  await w.ask(`picture/${id}/${rosa.photo.replace('.', '-')}`, { cookie: boss.cookie });
  assert.equal(await everything(w.db), before);
  assert.equal((await w.counted()).length, counted); assert.equal((await w.mailed()).length, mails);
  assert.equal(rosa.birth.date.includes('1881'), true);
  assert.deepEqual([tree.people[lucia.id].living, tree.people[lucia.id].birth], [true, undefined]);
  // The database itself says no.
  await assert.rejects(w.db.tx(async (q) => { await q('set transaction read only'); await q('update users set seen = now()'); }), /read-only/);
});

test('what each account got done', async (t) => {
  const w = await start(t), boss = await w.come(BOSS); await w.come('other@example.com'); await w.come('empty@example.com');
  const ana = await w.come('ana@example.com'), person = await w.person('ana@example.com');
  assert.deepEqual([(await w.row('empty@example.com')).stuck, (await w.row('ana@example.com')).link], ['empty', null]);
  await ana.post('import', { file: ged, name: 'x.ged' });
  assert.equal((await w.row('ana@example.com')).stuck, 'no agent');
  const agent = await person.agent({ name: 'Claude', can: ['write'] });
  await agent.use('add_source', { kind: 'memory', title: 'Ana', says: 'Her aunt was Pia', told_by: 'Ana' });
  await agent.use('save_person', { name: 'Pia Prova', living: false, sources: Object.values((await ana.state()).family.sources).filter((s) => s.kind === 'memory').map((s) => s.id) });
  // Somebody the file brought, taken away and put back, wasn't added after it.
  const carlo = Object.values((await ana.state()).family.people).find((p) => p.name === 'Carlo Prova'), seen = await agent.see('show_person', { id: carlo.id });
  const { rev } = seen.person ?? seen;
  await agent.use('remove', { what: 'person', id: carlo.id, why: 'A test', rev });
  assert.equal((await w.row('ana@example.com')).people, 4);
  const { changes } = (await w.call('changes', undefined, { cookie: ana.cookie })).body;
  assert.equal((await ana.post('undo', { id: changes[0].id })).status, 200);
  const a = await w.row('ana@example.com');
  assert.deepEqual([a.people, a.file.added, a.stuck, a.agents.map((x) => [x.name, x.can]), a.agentDid.changes, a.did.changes, a.ours], [5, 1, null, [['Claude', ['write']]], 3, 1, false]);
  assert.ok(a.agents[0].used && a.agentDid.last && a.seen);
  const { list, totals } = await w.desk.accounts();
  assert.deepEqual(list.map((x) => x.email), ['ana@example.com', 'empty@example.com', 'other@example.com', BOSS]);
  assert.deepEqual(list.filter((x) => x.ours).map((x) => x.email), ['other@example.com', BOSS]);
  assert.deepEqual(totals, { accounts: 2, quiet: 0, trees: 1, files: 1, shared: 0, joined: 0, agents: 1, empty: 1, alone: 0 });
  assert.ok(boss);
});

test('a tree so big that it\'s packed counts the same', async (t) => {
  const w = await start(t), boss = await w.come(BOSS), ana = await w.come('ana@example.com'), id = await w.id('ana@example.com'); await ana.post('import', { file: ged, name: 'x.ged' });
  const { family } = await ana.state(), { chat: _, ...data } = family;
  for (let i = 0; i < 9000; i++) data.people[`x${i}`] = { id: `x${i}`, name: `Somebody ${i}`, sex: 'F', living: false, sources: [], notes: 'n'.repeat(90) };
  await w.db.query('update trees set data = $1 where user_id = $2', [pack(JSON.stringify(data)), id]);
  await w.db.query("insert into changes (tree_id, what, patch) select id, 'save_many', null from trees where user_id = $1", [id]);
  const a = await w.row('ana@example.com');
  // One change was too big to keep what was in it, so how many came after the file isn't known.
  assert.deepEqual([a.people, a.file.added, a.stuck], [9004, null, 'no agent']);
  assert.equal((await w.desk.about(id)).email, 'ana@example.com');
  const r = await w.ask(`tree/${id}`, { cookie: boss.cookie, headers: { 'x-unpacks': 'gzip' } });
  assert.equal(r.headers.get('x-packed'), 'gzip');
  assert.equal(Object.keys(JSON.parse(gunzipSync(Buffer.from(await r.arrayBuffer()))).people).length, 9004);
});

test('who joined from a link, without opening what they wrote', async (t) => {
  const w = await start(t), ana = await w.come('ana@example.com'), eva = await w.come('eva@example.com'); await ana.post('import', { file: ged, name: 'x.ged' });
  const s = await w.share(ana), family = new Shared({ id: s.id, key: s.key, via: s.via }), bea = secret(), leo = secret();
  await w.share(null);
  assert.deepEqual((({ gone, relatives, notes }) => ({ gone, relatives, notes }))((await w.row('ana@example.com')).link), { gone: false, relatives: 0, notes: 0 });
  await family.note({ name: 'Bea Prova', text: '', person: null, is: 'me' }, bea); await family.note({ name: 'Bea Prova', text: 'That is my aunt', person: null }, bea); await family.note({ name: 'Leo', text: '', person: null, is: 'me' }, leo);
  await s.note({ name: 'Ana', text: 'Thanks', person: null }, secret());
  const r = await w.desk.accounts(), { link } = r.list.find((x) => x.email === 'ana@example.com');
  assert.deepEqual([link.relatives, link.notes, r.totals.joined, r.loose], [2, 3, 1, 1]);
  assert.doesNotMatch(JSON.stringify(r), /Bea|Leo|aunt|Prova/); assert.ok(!JSON.stringify(r).includes(s.key) && !JSON.stringify(r).includes(s.owner));
  // Somebody else's link in one's own account says nothing about it.
  await eva.post('share', { share: { id: s.id, key: s.key, owner: secret(), title: 'x', version: 1, pics: {} } });
  assert.deepEqual([(await w.row('eva@example.com')).link.relatives, (await w.row('eva@example.com')).link.made], [null, null]);
  await s.remove();
  assert.deepEqual([(await w.row('ana@example.com')).link.gone, (await w.row('ana@example.com')).link.relatives], [true, null]);
});

test('whoever turned counting off is only an account', async (t) => {
  const w = await start(t), boss = await w.come(BOSS), ana = await w.come('ana@example.com'), id = await w.id('ana@example.com');
  await ana.post('import', { file: ged, name: 'x.ged' }); await w.share(ana); await ana.post('counted', { on: false });
  const { list, totals } = await w.desk.accounts();
  assert.deepEqual(Object.keys(list.find((x) => x.email === 'ana@example.com')).sort(), ['email', 'google', 'id', 'made', 'ours', 'quiet']);
  assert.deepEqual([totals.accounts, totals.quiet, totals.trees, totals.shared], [1, 1, 0, 0]);
  assert.equal(await w.desk.about(id), null);
  assert.equal((await w.ask(`tree/${id}`, { cookie: boss.cookie })).status, 404);
});

test('a link that was left behind goes out again, and nothing else changes', async (t) => {
  const w = await start(t), boss = await w.come(BOSS), ana = await w.come('ana@example.com'), id = await w.id('ana@example.com'), send = (cookie = boss.cookie, who = id) => w.press({ id: who, what: 'link' }, cookie), behind = async () => (await w.row('ana@example.com')).link?.behind;
  await ana.post('import', { file: ged, name: 'x.ged' });
  assert.deepEqual(await send(), { status: 400, body: { message: 'There is no family link to send.' } });
  const now = (await ana.state()).version, s = await w.share(ana, { whole: true, version: now });
  await s.replace({ title: 'Provas', data: { people: {} } }); await s.note({ name: 'Bea', text: 'Hello', person: null }, secret());
  assert.equal(await behind(), false);
  await ana.post('photo', { id: Object.values((await ana.state()).family.people).find((p) => p.name === 'Rosa Prova').id, file: PNG });
  assert.equal(await behind(), true);
  // Only whoever runs the website.
  for (const c of [ana.cookie, '']) assert.equal((await send(c)).status, 404);
  const tree = async () => JSON.stringify((await w.db.query('select data, version from trees where user_id = $1', [id])).rows), was = await tree();
  const { status, body } = await send(), { value, notes } = await s.open();
  assert.equal(status, 200); assert.match(body.said, /^The family's page is up to date\./);
  assert.deepEqual([Object.keys(value.data.people).length, notes.map((n) => n.text), await behind(), await tree() === was], [4, ['Hello'], false, true]);
  assert.match(await s.picture(Object.values(value.data.people).find((p) => p.name === 'Rosa Prova').photo), /^data:image\/png/);
  // Again, there is nothing to do.
  assert.match((await send()).body.said, /^There was nothing to send/);
  // One with a file put there by hand stays as it is.
  await s.replace({ title: 'By hand', kept: true, data: { people: {} } });
  await ana.post('photo', { id: Object.values((await ana.state()).family.people).find((p) => p.name === 'Carlo Prova').id, file: PNG });
  assert.match((await send()).body.said, /by hand/);
  assert.deepEqual([(await s.open()).value.title, await behind()], ['By hand', false]);
  // Whoever turned counting off is only an account here.
  await w.db.query('update users set uncounted = true where id = $1', [id]);
  assert.equal((await send()).status, 400);
});
