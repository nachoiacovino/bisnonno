import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { world } from './world.mjs';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const start = async (t) => { const w = await world(); t.after(w.close); return w; };

test('coming in with Google', async (t) => {
  const w = await start(t);
  assert.equal((await w.call('state')).status, 401);
  const a = await w.trip({ email: 'Ana@Example.com' });
  assert.equal(a.to.origin + a.to.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.deepEqual(['redirect_uri', 'scope', 'client_id', 'code_challenge_method'].map((k) => a.to.searchParams.get(k)), ['https://x.example/api/app/google-back/', 'openid email', 'client', 'S256']);
  assert.match(a.go.headers.get('set-cookie'), /^__Host-bisnonno-google=[\w.-]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=600; Secure$/);
  assert.equal(createHash('sha256').update(a.sent.code_verifier).digest('base64url'), a.to.searchParams.get('code_challenge'));
  assert.deepEqual([a.status, a.where], [302, '/app/']);
  assert.ok(a.set.some((c) => /^__Host-bisnonno-google=;.*Max-Age=0/.test(c)));
  assert.match(a.set.find((c) => c.startsWith('__Host-bisnonno=')), /HttpOnly.*SameSite=Lax.*Secure/);
  assert.equal((await w.call('state', undefined, { cookie: a.cookie })).body.account.email, 'ana@example.com');
  // Nothing in the database opens anything by itself.
  assert.ok(!JSON.stringify((await w.db.query('select * from sessions')).rows).includes(a.cookie.split('=')[1]));
  await w.call('leave', {}, { cookie: a.cookie });
  assert.equal((await w.call('state', undefined, { cookie: a.cookie })).status, 401);
  // The same person with a new address is still the same account.
  const again = await w.trip({ email: 'ana.new@example.com' });
  assert.equal((await w.call('state', undefined, { cookie: again.cookie })).body.account.email, 'ana@example.com');
  assert.equal((await w.db.query('select count(*)::int as n from users')).rows[0].n, 1);
});

test('Google finds the account a link opened before', async (t) => {
  const w = await start(t), ana = await w.person('ana@example.com');
  await ana.post('import', { name: 'f.ged', file: Buffer.from('0 HEAD\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME Rosa /Prova/\n0 TRLR\n').toString('base64') });
  const r = await w.trip({});
  assert.equal(Object.keys((await w.call('state', undefined, { cookie: r.cookie })).body.family.people).length, 1);
  // Somebody else who ends up with that address doesn't get the tree.
  const thief = await w.trip({ sub: 'g-2' });
  assert.deepEqual([thief.where, thief.cookie], ['/app/#sorry=other', undefined]);
});

test('only a real answer from Google opens the door', async (t) => {
  const w = await start(t);
  const cases = [
    [{}, { back: { state: 'x' } }], [{}, { cookie: 'a=b' }], [{}, { cookie: '__Host-bisnonno-google=x' }], [{ nonce: 'x' }], [{ aud: 'other' }], [{ iss: 'https://evil.example' }], [{ exp: 1 }], [{ sub: '' }],
    [{ email_verified: false }], [{ email_verified: 'false' }], [{}, { status: 400 }],
  ];
  for (const [claims, o] of cases) { const r = await w.trip(claims, o); assert.deepEqual([r.where, r.cookie], ['/app/#sorry=google', undefined], JSON.stringify([claims, o])); }
  assert.equal((await w.trip({}, { back: { error: 'access_denied' } })).where, '/app/#sorry=cancelled');
  assert.equal((await w.db.query('select count(*)::int as n from users')).rows[0].n, 0);
  for (let i = 0; i < 40; i++) await w.trip({}, { back: { state: 'x' } });
  assert.equal((await w.trip({})).where, '/app/#sorry=many');
});

test('a link lets somebody in once', async (t) => {
  const w = await start(t), token = await w.door.link('me@example.com');
  assert.equal((await w.call('enter', { link: token })).status, 200);
  assert.equal((await w.call('enter', { link: token })).body.code, 'link');
  assert.equal((await w.call('enter', { link: 'x' })).status, 400);
});

test('other websites can\'t use somebody\'s session', async (t) => {
  const w = await start(t), ana = await w.person('ana@example.com');
  for (const headers of [{ origin: 'https://evil.example' }, { 'content-type': 'text/plain' }]) assert.equal((await w.call('forget', { sure: true }, { cookie: ana.cookie, headers })).status, 403);
  for (const p of ['toString', '__proto__', 'pages/..%2Fx', 'pages/g1.png/../../x']) assert.equal((await ana.get(p)).status, 404, p);
  assert.match((await w.call('enter', { link: await w.door.link('b@x.example') })).headers.get('set-cookie'), /^__Host-bisnonno=.*HttpOnly.*SameSite=Lax.*Secure/);
});

test('nobody\'s OpenAI key is taken any more, and no AI works in here', async (t) => {
  const w = await start(t), ana = await w.person('ana@example.com');
  for (const p of ['key', 'chat', 'reread', 'model', 'logout', 'stop']) assert.equal((await ana.post(p, { key: `sk-${'a'.repeat(40)}`, text: 'hi' })).status, 404, p);
  assert.equal((await ana.get('models')).status, 404);
  assert.equal((await ana.state()).account.mode, null);
});

test('the page hears what an agent did, and everybody has their own pages', async (t) => {
  const w = await start(t), ana = await w.person('ana@example.com'), bea = await w.person('bea@example.com'), live = async () => (await ana.get('live')).body;
  const before = await live();
  assert.equal(before.agents, 0);
  const a = await ana.agent();
  await a.use('save_text', { what: 'question', title: 'Who was Rosa?' });
  const after = await live();
  assert.equal(after.agents, 1);
  assert.ok(after.version > before.version);
  const [page] = (await ana.post('pages', { files: [PNG] })).body.pages, at = `pages/${page.replace('.', '-')}`;
  assert.equal((await ana.get(at)).raw.subarray(1, 4).toString(), 'PNG');
  assert.equal((await bea.get(at)).status, 404);
  assert.deepEqual((await bea.state()).family.people, {});
});

test('a picture comes from the storage, for whoever has it in their tree and nobody else', async (t) => {
  const w = await start(t), ana = await w.person('ana@example.com'), bea = await w.person('bea@example.com'), { page } = (await ana.post('page', { file: PNG })).body, at = `pages/${page.replace('.', '-')}`;
  const ask = (who, headers) => w.call(at, undefined, { cookie: who?.cookie, headers });
  for (const shows of ['image', 'document']) {
    const r = await ask(ana, { 'sec-fetch-dest': shows });
    assert.deepEqual([r.status, r.raw.length, r.headers.get('cache-control')], [302, 0, 'no-store']);
    assert.equal(Buffer.from(await (await w.far(r.headers.get('location'))).arrayBuffer()).toString('base64'), PNG);
  }
  const told = await ask(ana, { 'x-there': '1' });
  assert.equal((await w.far(told.headers.get('x-at'))).status, 200);
  // A page that was open from before doesn't say that it can, and gets the picture as always.
  assert.equal((await ask(ana, { 'sec-fetch-dest': 'empty' })).raw.toString('base64'), PNG);
  for (const [who, status] of [[bea, 404], [null, 401]]) for (const headers of [{ 'sec-fetch-dest': 'image' }, { 'x-there': '1' }, {}]) {
    const r = await ask(who, headers);
    assert.deepEqual([r.status, r.headers.get('location'), r.headers.get('x-at')], [status, null, null]);
  }
});

test('files wait in the storage until the tree takes them', async (t) => {
  const w = await start(t), ana = await w.person('ana@example.com'), bea = await w.person('bea@example.com'), png = Buffer.from(PNG, 'base64');
  const leave = async (who, ...files) => { const { rooms } = (await who.post('room', { sizes: files.map((f) => f.length) })).body; for (const [i, { at }] of rooms.entries()) assert.equal((await w.far(at, { method: 'PUT', body: files[i] })).status, 200); return rooms.map((r) => r.name); };
  const two = await leave(ana, png, png);
  assert.equal((await bea.post('pages', { left: two })).status, 400, 'they are Ana\'s');
  assert.equal((await ana.post('pages', { left: two })).body.pages.length, 2);
  const storedPages = () => [...w.files.keys()].filter((k) => k.startsWith('pages/') || k.startsWith('incoming/')).length;
  assert.equal(storedPages(), 2, 'nothing stays behind');
  assert.equal((await ana.post('pages', { left: two })).status, 400, 'once');
  const ged = gzipSync('0 HEAD\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME Rosa /Prova/\n1 DEAT\n0 TRLR\n');
  assert.equal((await ana.post('import', { left: (await leave(ana, ged))[0], name: 'a.ged' })).body.people, 1);
  const id = (await ana.state()).family.root;
  assert.equal((await ana.post('photo', { id, left: (await leave(ana, png))[0] })).status, 200);
  const { photo } = (await ana.state()).family.people[id]; assert.ok(photo);
  assert.equal((await ana.post('photo', { id, file: null })).status, 200);
  assert.equal((await ana.state()).family.people[id].photo, undefined);
  for (const sizes of [undefined, [], [0], ['1'], [1.5], [4_000_000], Array(41).fill(1)]) assert.equal((await ana.post('room', { sizes })).status, 400);
  for (const left of [['../../pages/x'], [7], ['a'.repeat(24)], 'x', []]) assert.equal((await ana.post('pages', { left })).status, 400);
  assert.equal((await w.call('room', { sizes: [5] })).status, 401);
  await leave(ana, png); await ana.post('forget', { sure: true });
  assert.equal(w.files.size, 0);
});

test('a big answer waits in the storage, and a small one doesn\'t', async (t) => {
  const w = await start(t), ana = await w.person('ana@example.com'), there = { cookie: ana.cookie, headers: { 'x-unpacks': 'gzip', 'x-there': '1' } };
  assert.equal((await w.call('state', undefined, there)).headers.get('x-at'), null);
  const many = Array.from({ length: 600 }, (_, i) => `0 @I${i}@ INDI\n1 NAME Rosa${i} /Prova/\n1 DEAT\n`).join('');
  await ana.post('import', { file: gzipSync(`0 HEAD\n1 CHAR UTF-8\n${many}0 TRLR\n`).toString('base64'), name: 'a.ged' });
  for (const what of ['state', 'tree-ged', 'all-json']) {
    const r = await w.call(what, undefined, there), got = gunzipSync(Buffer.from(await (await w.far(r.headers.get('x-at'))).arrayBuffer())).toString();
    assert.ok(r.raw.length < 10 && r.headers.get('x-packed') === 'gzip'); assert.match(got, /Rosa599/);
  }
  // Without saying that it can, it comes from here: packed, or as it is.
  const packed = await w.call('state', undefined, { cookie: ana.cookie, headers: { 'x-unpacks': 'gzip' } });
  assert.match(gunzipSync(packed.raw).toString(), /Rosa599/);
  assert.match((await ana.get('state')).raw.toString(), /Rosa599/);
  assert.equal((await w.call('state', undefined, { headers: there.headers })).status, 401);
});

test('bringing a tree, photos and history', async (t) => {
  const w = await start(t), ana = await w.person('ana@example.com'), ged = '0 HEAD\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME Rosa /Prova/\n1 BIRT\n2 DATE 1881\n1 DEAT\n0 TRLR\n', file = gzipSync(ged).toString('base64');
  assert.equal((await ana.post('import', { file, name: 'a.ged' })).body.people, 1);
  assert.equal((await ana.post('import', { file, name: 'a.ged' })).status, 400);
  const s = await ana.state(), id = s.family.root;
  assert.equal((await ana.post('photo', { id, file: PNG })).status, 200);
  const { photo } = (await ana.state()).family.people[id];
  assert.equal((await ana.get(`pages/${photo.replace('.', '-')}`)).headers.get('content-type'), 'image/png');
  assert.equal((await ana.post('photo', { id, file: Buffer.from('<svg/>').toString('base64') })).status, 400);
  assert.equal((await ana.post('import', { file, name: 'a.ged', replace: true })).body.kept, 'yes');
  assert.equal((await w.db.query('select count(*)::int as n from history')).rows[0].n, 1);
  // Many pictures at once are one change, and all of them arrive or none does.
  const before = (await ana.state()).version, many = await ana.post('pages', { files: [PNG, PNG, PNG] });
  assert.equal(new Set(many.body.pages).size, 3);
  assert.equal((await ana.state()).version, before + 1);
  for (const p of many.body.pages) assert.equal((await ana.get(`pages/${p.replace('.', '-')}`)).headers.get('content-type'), 'image/png');
  const pageFiles = () => [...w.files.keys()].filter((k) => k.startsWith('pages/'));
  const files = pageFiles().length;
  for (const bad of [[], [PNG, Buffer.from('<svg/>').toString('base64')], Array(41).fill(PNG), undefined, [PNG, 7]]) assert.equal((await ana.post('pages', { files: bad })).status, 400);
  assert.deepEqual([pageFiles().length, (await ana.state()).version], [files, before + 1]);
  // What comes along with a link and nobody uses doesn't stay.
  const [one, two, three] = many.body.pages, from = { people: {}, links: [], sources: {}, pictures: [{ file: 'a', title: 'The square', people: [] }] };
  assert.equal((await ana.post('gather', { file: gzipSync(JSON.stringify(from)).toString('base64'), pages: { a: one, b: two } })).body.photos, 1);
  assert.deepEqual([[one, two, three].map((p) => pageFiles().some((f) => f.endsWith(`/${p}`))), pageFiles().length], [[true, false, true], files - 1]);
  assert.equal((await w.db.query('select count(*)::int as n from pages where id = $1', [two])).rows[0].n, 0);
  assert.equal((await ana.get(`pages/${photo.replace('.', '-')}`)).status, 200);
  assert.equal((await ana.post('import', { file: gzipSync('0 HEAD\n'.repeat(9_000_000)).toString('base64'), name: 'a.ged' })).status, 400);
});

test('deleting an account leaves nothing', async (t) => {
  const w = await start(t), ana = await w.person('ana@example.com'), bea = await w.person('bea@example.com');
  for (const p of [ana, bea]) await p.post('pages', { files: [PNG] });
  const file = Buffer.from('0 HEAD\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME Rosa /Prova/\n0 TRLR\n').toString('base64');
  for (const replace of [false, true]) assert.equal((await ana.post('import', { file, name: 'a.ged', replace })).status, 200);
  await ana.post('share', { share: { id: 'i', key: 'k', owner: 'o', title: 't', version: 1, pics: { 'g1.png': 'x' } } });
  assert.equal((await ana.state()).share.pics['g1.png'], 'x');
  assert.equal((await ana.state()).share.lang, undefined);
  await ana.post('share', { share: { id: 'i', key: 'k', owner: 'o', title: 't', version: 1, pics: {}, lang: 'ru' } });
  assert.equal((await ana.state()).share.lang, 'ru');
  assert.equal((await ana.post('forget', {})).status, 400);
  assert.equal((await ana.post('forget', { sure: true })).status, 200);
  assert.equal((await ana.get('state')).status, 401);
  for (const table of ['users', 'trees', 'sessions', 'pages']) assert.equal((await w.db.query(`select count(*)::int as n from ${table}`)).rows[0].n, 1, table);
  for (const table of ['chat', 'log', 'history', 'changes']) assert.equal((await w.db.query(`select count(*)::int as n from ${table}`)).rows[0].n, 0, table);
  const beaTree = (await w.db.query('select id from trees')).rows[0].id;
  assert.ok([...w.files.keys()].every((k) => k.includes(`/${beaTree}/`)), 'only Bea\'s files remain');
  assert.equal([...w.files.keys()].filter((k) => k.startsWith('pages/')).length, 1);
  assert.ok(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8').match(/on delete cascade/g).length >= 9);
});

test('two people become one, and back; and the download brings its photos', async (t) => {
  const w = await start(t), ana = await w.person('ana@example.com'), ged = '0 HEAD\n1 CHAR UTF-8\n0 @A@ INDI\n1 NAME Ada /Prova/\n1 BIRT\n2 DATE 1880\n1 OBJE\n2 FILE ada.png\n2 _PRIM Y\n0 @B@ INDI\n1 NAME Ada /Prova/\n1 BIRT\n2 DATE 1880\n1 DEAT\n2 DATE 1950\n0 TRLR';
  const [page] = (await ana.post('pages', { files: [PNG] })).body.pages;
  assert.equal((await ana.post('import', { file: Buffer.from(ged).toString('base64'), name: 'x.ged', pages: { 'ada.png': page } })).body.twinCount, 1);
  const [a, b] = Object.values((await ana.state()).family.people);
  assert.equal(a.photo, page, 'the main photo is the face');
  assert.equal((await ana.post('merge', { keep: a.id, drop: a.id })).status, 400);
  assert.equal((await ana.post('merge', { keep: a.id, drop: b.id })).status, 200);
  const one = (await ana.state()).family.people;
  assert.deepEqual([Object.keys(one), one[a.id].death.date], [[a.id], '1950']);
  const out = (await ana.get('tree-ged?pictures=1')).raw.toString();
  assert.match(out, new RegExp(`1 FILE media/${page}`));
  assert.doesNotMatch((await ana.get('tree-ged')).raw.toString(), /FILE/);
  const { changes } = (await ana.get('changes')).body;
  assert.equal(changes[0].what, 'merge');
  assert.equal((await ana.post('undo', { id: changes[0].id })).status, 200);
  assert.equal(Object.keys((await ana.state()).family.people).length, 2);
  assert.equal((await ana.post('apart', { a: a.id, b: b.id })).status, 200);
  assert.deepEqual((await ana.state()).family.people[a.id].not, ['B']);
});

test('a big tree is kept packed, travels light, and can still be changed and undone', async (t) => {
  const w = await start(t), ana = await w.person('ana@example.com'), N = 6000, rows = [];
  for (let i = 1; i <= N; i++) rows.push(`0 @I${i}@ INDI`, `1 NAME Person${i} /Big/`, `1 SEX ${i % 2 ? 'F' : 'M'}`, '1 BIRT', `2 DATE ${1990 - 28 * Math.floor(Math.log2(i))}`);
  for (let i = 1; i * 2 + 1 <= N; i++) rows.push(`0 @F${i}@ FAM`, `1 HUSB @I${i * 2}@`, `1 WIFE @I${i * 2 + 1}@`, `1 CHIL @I${i}@`);
  assert.equal((await ana.post('import', { file: Buffer.from(['0 HEAD', '1 CHAR UTF-8', ...rows, '0 TRLR'].join('\n')).toString('base64'), name: 'big.ged' })).body.people, N);
  const { rows: [{ data }] } = await w.db.query('select data from trees where user_id = (select id from users where email = $1)', ['ana@example.com']);
  assert.equal(typeof data.at, 'string');
  assert.equal(data.n, N);
  assert.ok(w.files.has(data.at), 'tree blob stored compressed in R2');
  assert.ok(JSON.stringify(data).length < 200, 'Postgres row stays tiny');
  const f = (await ana.state()).family, id = f.people[f.root].id, other = Object.keys(f.people)[9];
  assert.equal(Object.keys(f.people).length, N);
  await ana.post('root', { id: other });
  assert.equal((await ana.state()).family.root, other);
  const { changes } = (await ana.get('changes')).body;
  // Undo patch is also stored off-DB in R2 with a compact summary in Postgres.
  const { rows: [{ patch }] } = await w.db.query('select patch from changes where id = $1', [changes[0].id]);
  assert.equal(typeof patch.at, 'string');
  assert.ok(w.files.has(patch.at));
  assert.equal((await ana.post('undo', { id: changes[0].id })).status, 200);
  assert.equal((await ana.state()).family.root, id);
  // After 3+ writes, only the current and immediately previous tree blobs remain in R2 (older ones cleaned up).
  const treeBlobs = [...w.files.keys()].filter((k) => k.startsWith('trees/'));
  assert.equal(treeBlobs.length, 2, 'keeps current + previous tree blob, prunes older');
  // Legacy inline packed JSON in Postgres still loads cleanly.
  const { pack } = await import('../lib/server/packed.js');
  await w.db.query('update trees set data = $1 where user_id = (select id from users where email = $2)', [pack(JSON.stringify(f)), 'ana@example.com']);
  assert.equal(Object.keys((await ana.state()).family.people).length, N);
  const { light } = await import('../lib/server/packed.js'), text = JSON.stringify(f), ask = (headers) => light(new Request('https://x.example', { headers }), text, {});
  assert.equal(gunzipSync(Buffer.from(await ask({ 'x-unpacks': 'gzip' }).arrayBuffer())).toString(), text);
  // Whoever doesn't say they can unpack it gets it as it is.
  assert.equal(await ask({ 'accept-encoding': 'gzip, br' }).text(), text);
});

test('the tree\'s page hears who came in and how much their account has, and nothing else', async (t) => {
  const w = await start(t), ana = await w.person('ana@example.com');
  assert.deepEqual([(await w.call('me')).status, (await w.call('me')).body], [200, { email: null, people: 0 }]);
  assert.deepEqual((await ana.get('me')).body, { email: 'ana@example.com', people: 0 });
  await ana.post('import', { file: Buffer.from('0 HEAD\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME Rosa /Prova/\n0 TRLR\n').toString('base64'), name: 'a.ged' });
  assert.deepEqual((await ana.get('me')).body, { email: 'ana@example.com', people: 1 });
  // A link needs an account: this is what lib/trees.ts asks before it makes one.
  const asks = (cookie) => w.app.userOf(new Request('https://x.example/api/trees/', { headers: { cookie } }));
  assert.equal((await asks(ana.cookie)).email, 'ana@example.com');
  for (const cookie of ['', '__Host-bisnonno=nobody']) assert.equal(await asks(cookie), null);
});

test('a tree that was open before signing in arrives as it was: who it starts from, and who was joined', async (t) => {
  const w = await start(t), ana = await w.person('ana@example.com');
  const text = ['0 HEAD', '1 CHAR UTF-8', ...['Rosa', 'Rosa', 'Bea', 'Bea', 'Ugo'].flatMap((n, i) => [`0 @I${i + 1}@ INDI`, `1 NAME ${n} /Prova/`, '1 BIRT', '2 DATE 1881', '1 DEAT']), '0 TRLR'].join('\n'), file = Buffer.from(text).toString('base64');
  // The browser reads the same file by itself, and what it says goes by its numbers.
  const { readTree } = await import('../lib/import.js'), here = (await readTree(Buffer.from(text), 'a.ged')).data, [r1, r2, b1, b2, ugo] = Object.keys(here.people);
  const did = [{ what: 'merge', a: r1, b: r2 }, { what: 'apart', a: b1, b: b2 }, { what: 'merge', a: ugo, b: 'p999' }, { what: 'forget', a: ugo }, null];
  assert.equal((await ana.post('import', { file, name: 'a.ged', root: ugo, did })).status, 200);
  const { family } = await ana.state();
  assert.deepEqual([Object.keys(family.people), family.root], [[r1, b1, b2, ugo], ugo]);
  assert.ok(family.people[b1].not.length && family.people[b2].not.length);
  // It's one change, and a tree that is there already never goes away without a yes.
  assert.equal((await ana.get('changes')).body.changes.length, 1);
  assert.equal((await ana.post('import', { file, name: 'a.ged', root: '__proto__', did: 'x' })).status, 400);
  assert.equal(Object.keys((await ana.state()).family.people).length, 4);
  assert.equal((await ana.post('import', { file, name: 'a.ged', replace: true, root: '__proto__', did: 'x' })).status, 200);
  assert.equal(Object.keys((await ana.state()).family.people).length, 5);
});

test('an empty tree can start right away with your name and parents, and be undone', async (t) => {
  const w = await start(t), ana = await w.person('ana@example.com');
  assert.equal((await ana.post('begin', { me: '   ' })).status, 400);
  // Same name as parent (e.g. Junior/Senior) works cleanly too.
  assert.equal((await ana.post('begin', { me: 'Juan Prova', sex: 'M', mother: 'Rosa Bianchi', motherLiving: true, father: 'Juan Prova', fatherLiving: false })).status, 200);
  const { family } = await ana.state();
  assert.equal(Object.keys(family.people).length, 3);
  const self = family.people[family.root];
  assert.deepEqual([self.name, self.sex, self.living], ['Juan Prova', 'M', true]);
  assert.equal(family.links.length, 2);
  const parents = family.links.map((l) => [family.people[l.parent].name, family.people[l.parent].sex, family.people[l.parent].living, l.said]);
  assert.deepEqual(parents, [['Rosa Bianchi', 'F', true, 'family'], ['Juan Prova', 'M', false, 'family']]);
  assert.equal((await ana.post('begin', { me: 'Another' })).status, 400, 'cannot overwrite a non-empty tree');
  const { changes } = (await ana.get('changes')).body;
  assert.deepEqual([changes.length, changes[0].what, changes[0].can], [1, 'begin', true]);
  assert.equal((await ana.post('undo', { id: changes[0].id })).status, 200);
  assert.equal(Object.keys((await ana.state()).family.people).length, 0);
});
