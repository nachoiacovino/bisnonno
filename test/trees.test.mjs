import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { MAX_PICS } from '../lib/limits.js';
import { Conflict, No, trees } from '../lib/trees.ts';
import { forFamily, Shared, withoutLiving } from '../lib/vault.js';

/** Storage that behaves like the real one: a write with an old tag is refused. */
function memory() {
  const files = new Map(); let n = 0;
  return { files, get: async (p) => files.get(p) ?? null, put: async (p, text, tag) => { await new Promise((r) => setTimeout(r, 1)); if (tag && files.get(p)?.tag !== tag) throw new Conflict(); files.set(p, { text, tag: String(++n) }); }, del: async (ps) => ps.forEach((p) => files.delete(p)) };
}
/** far: how the storage answers the browser. By default it can be reached. */
const setup = ({ reach = true } = {}) => {
  const files = memory(), store = { ...files, link: async (p) => `https://files.example/${p}`, room: async (p, size) => `https://files.example/${p}?room=${size}` }, api = trees(store), sent = [], went = [];
  globalThis.fetch = async (at, { method = 'GET', body } = {}) => {
    if (at.startsWith('https://files.example/')) {
      const u = new URL(at), p = u.pathname.slice(1); went.push(method);
      if (!reach) throw new TypeError('Failed to fetch');
      if (method === 'PUT') { if (Number(u.searchParams.get('room')) !== body.length) return new Response('', { status: 403 }); await store.put(p, body); return new Response(''); }
      const f = await store.get(p); return f ? new Response(f.text) : new Response('', { status: 404 });
    } sent.push(body); const { do: what, ...b } = JSON.parse(body); try { return Response.json(await api[what](b, ME)); } catch (e) { if (!(e instanceof No)) throw e; return Response.json({ message: e.message }, { status: e.status }); } };
  return { store, sent, went };
};
const ME = { id: 'somebody' }, W = 'w'.repeat(43), V = 'v'.repeat(43);
const TREE = { title: 'Prova', data: { people: { p1: { id: 'p1', name: 'Rosa Prova' } } } };
const status = (n) => (e) => e.status === n;

test('the server never sees a name, a comment or the key', async () => {
  const { store, sent } = setup(), s = await Shared.create(TREE);
  await s.note({ name: 'Zia Bea', text: 'Era alta', person: 'I1' }, W);
  const seen = sent.join('') + [...store.files.values()].map((f) => f.text).join('');
  for (const x of ['Rosa', 'Prova', 'Bea', 'alta', s.key]) assert.ok(!seen.includes(x), x);
  assert.ok(![...store.files.values()].some((f) => f.text.includes(s.owner)));
  const { value, notes } = await Shared.from(new URL(s.link('https://x.example/tree/')).hash).open();
  assert.deepEqual(value, TREE);
  assert.deepEqual([notes[0].name, notes[0].text, notes[0].person], ['Zia Bea', 'Era alta', 'I1']);
});

test('half a link opens nothing', async () => {
  setup();
  const s = await Shared.create(TREE), wrong = new Shared({ id: s.id, key: 'A'.repeat(43) });
  await assert.rejects(wrong.open(), status(404));
  await assert.rejects(wrong.note({ name: 'x', text: 'y' }, W), status(404));
  await assert.rejects(new Shared({ id: 'A'.repeat(16), key: s.key }).open(), status(404));
  for (const h of ['', '#', '#abc', `#${s.id}`, `#${s.id}.short`]) assert.equal(Shared.from(h), null);
});

test('family can comment, but only the owner changes things', async () => {
  const { store } = setup(), s = await Shared.create(TREE), aunt = Shared.from(new URL(s.link('https://x.example/')).hash);
  assert.equal(aunt.owner, undefined);
  const a = await aunt.note({ name: 'A', text: 'one' }, W), b = await aunt.note({ name: 'B', text: 'two' }, V);
  await assert.rejects(aunt.unnote(b.id, W), status(403));
  await aunt.unnote(a.id, W);
  await assert.rejects(aunt.replace(TREE), status(403));
  await assert.rejects(aunt.remove(), status(403));
  await s.unnote(b.id, W);
  assert.deepEqual(await s.notes(), []);
  await s.replace({ ...TREE, title: 'New' });
  assert.equal((await aunt.open()).value.title, 'New');
  await s.remove();
  assert.equal(store.files.size, 0);
  await assert.rejects(aunt.open(), status(404));
});

test('comments sent at the same moment all arrive', async () => {
  setup();
  const s = await Shared.create(TREE);
  await Promise.all(['a', 'b', 'c', 'd'].map((x) => s.note({ name: x, text: x }, W)));
  assert.equal((await s.notes()).length, 4);
});

test('wrong sizes and shapes are refused', async () => {
  const api = trees(memory()), ok = { tree: 'abc', gate: W, owner: V };
  for (const b of [{}, { ...ok, tree: 'a b' }, { ...ok, tree: 'x'.repeat(4_000_001) }, { ...ok, gate: 'short' }, { ...ok, owner: { length: 43 } }]) await assert.rejects(api.create(b, ME), status(400));
  await assert.rejects(api.open({ id: '../x', gate: W }), status(400));
  const { id } = await api.create(ok, ME);
  await assert.rejects(api.open({ id }), status(404));
  await assert.rejects(api.note({ id, gate: W, data: 'x'.repeat(12_001), writer: W }), status(400));
});

test('people who may be alive go out as a name', () => {
  const d = { root: 'a', people: { a: { id: 'a', name: 'Me', living: true, birth: { date: '1990' }, notes: 'secret', sources: ['s1'] }, b: { id: 'b', name: 'Nonna', birth: { date: '1900' }, sources: ['s2'] } }, links: [{ child: 'a', parent: 'b', grade: 'probable', why: 'Me 1990', sources: ['s1'] }], sources: { s1: { says: 'Me 1990' }, s2: {} } };
  const out = JSON.stringify(withoutLiving(d));
  assert.doesNotMatch(out, /1990|secret/);
  assert.match(out, /"Me"[^]*"Nonna"[^]*1900/);
});

test('photos are locked too, and go away when nobody uses them', async () => {
  const { store, sent } = setup(), s = await Shared.create(TREE), url = 'data:image/png;base64,iVBORw0KGgo=', aunt = Shared.from(new URL(s.link('https://x.example/')).hash);
  const pic = await s.addPicture(url), other = await s.addPicture(url);
  assert.ok(!sent.join('').includes('iVBOR'));
  assert.equal(await aunt.picture(pic), url);
  await assert.rejects(aunt.addPicture(url), (e) => e.status === 400 || e.status === 403);
  await assert.rejects(aunt.picture('nothing-here'), status(404));
  await s.replace({ title: 'x', data: { people: { p1: { id: 'p1', name: 'Rosa', photo: pic } } } });
  await assert.rejects(new Shared({ id: s.id, key: s.key }).picture(other), status(404));
  await s.remove();
  assert.equal(store.files.size, 0);
});

test('what stays home when a tree is shared', () => {
  const out = withoutLiving({ version: 1, root: 'p1', next: 4, tasks: [{ title: 'secret task' }], readings: { 'g1.png': {} }, people: { p1: { id: 'p1', name: 'Me', living: true, notes: 'secret note', sources: [] }, p2: { id: 'p2', name: 'Ma', sources: [] } }, sources: {}, links: [{ child: 'p1', parent: 'p2', grade: 'probable', why: 'secret why', sources: [], second: { notes: [{ says: 'secret act' }] } }] });
  assert.doesNotMatch(JSON.stringify(out), /secret|readings/);
});

test('pictures of places and papers go out, and nothing else about the living does', () => {
  const person = (id, more) => ({ id, ref: `I${id}`, name: id, sources: [], ...more });
  const out = withoutLiving({ root: 'a', sources: {}, links: [], stories: [{ title: 'Long ago' }],
    people: { a: person('a', { living: true, birth: { date: '1990', at: 'l1' }, life: [{ what: 'RESI', at: 'l1' }] }), b: person('b', { death: { at: 'l2' }, life: [{ what: 'MARR', date: '2001', with: 'Ia' }, { what: 'RESI', at: 'l3' }] }) },
    places: { l1: { id: 'l1', name: 'where a lives' }, l2: { id: 'l2' }, l3: { id: 'l3' }, l4: { id: 'l4' } },
    pictures: [{ title: 'of a', people: ['Ia'] }, { title: 'of both', people: ['Ia', 'Ib'] }, { title: 'of b', people: ['Ib'] }, { title: 'of a place', people: [], at: 'l4' }] });
  assert.deepEqual(out.people.a, { id: 'a', ref: 'Ia', name: 'a', sex: undefined, photo: undefined, living: true, sources: [] });
  assert.deepEqual(out.people.b.life, [{ what: 'RESI', at: 'l3' }]);
  assert.deepEqual(Object.keys(out.places), ['l2', 'l3', 'l4']);
  assert.deepEqual(out.pictures.map((p) => p.title), ['of b', 'of a place']);
  assert.deepEqual(out.stories, [{ title: 'Long ago' }]);
});

test('the pictures of the tree stay when it is saved again', async () => {
  const { store } = setup(), s = await Shared.create(TREE), url = 'data:image/png;base64,iVBORw0KGgo=', file = await s.addPicture(url), gone = await s.addPicture(url);
  await s.replace({ title: 'x', data: { people: {}, pictures: [{ file, people: [] }] } });
  assert.equal(await s.picture(file), url);
  await assert.rejects(s.picture(gone), status(404));
  assert.equal([...store.files.keys()].filter((k) => k.includes('/')).filter((k) => k.endsWith(`${gone}.txt`)).length, 0);
});

test('saying who you are in the tree travels locked, and nothing else can pass for it', async () => {
  // Long, because any two letters turn up in locked text by chance.
  const WHO = 'I7-somebody', { sent } = setup(), s = await Shared.create(TREE), aunt = Shared.from(new URL(s.link('https://x.example/')).hash);
  await aunt.note({ name: 'Bea', text: '', person: WHO, is: 'me' }, W);
  await aunt.note({ name: 'Bea', text: 'hello', person: WHO, is: 'boss' }, W);
  const { notes } = await s.open();
  assert.deepEqual(notes.map((n) => [n.person, n.is]), [[WHO, 'me'], [WHO, undefined]]);
  assert.ok(!sent.join('').includes(WHO));
});

test('a scan of a paper about somebody alive stays home', () => {
  const people = { p1: { id: 'p1', ref: 'I1', name: 'Viva', living: true, sources: ['s1'] }, p2: { id: 'p2', ref: 'I2', name: 'Vecchia', living: false, sources: ['s2'] } };
  const out = withoutLiving({ version: 1, root: 'p1', people, links: [], sources: { s1: { id: 's1' }, s2: { id: 's2' } }, branches: [{ title: 'B', people: ['I2'] }], pictures: [{ paper: 's1', people: [] }, { paper: 's2', people: [] }] });
  assert.deepEqual(out.pictures.map((p) => p.paper), ['s2']);
  assert.equal(out.branches.length, 1);
});

test('a file put in the link by hand keeps its mark, so an account knows to leave it', async () => {
  setup();
  const s = await Shared.create(TREE);
  assert.equal((await s.open()).value.kept, undefined);
  await s.replace({ ...TREE, kept: true });
  assert.equal((await s.open()).value.kept, true);
});

test('a pin on the map needs somebody of the family, or a reason in writing', async () => {
  const { known, travels } = await import('../lib/map.js');
  const places = { a: { id: 'a', name: 'Prova' }, b: { id: 'b', name: 'Only in a photo' }, c: { id: 'c', name: 'Explained', notes: 'Why it matters' } };
  const family = { root: 'p1', links: [], places, people: { p1: { id: 'p1', name: 'Rosa', birth: { date: '1880', at: 'a' }, life: [{ what: 'MARR', at: 'b' }] } }, pictures: [{ at: 'b', people: [] }] };
  delete family.people.p1.life;
  assert.deepEqual(known(family, travels(family).here).map((p) => p.id), ['a', 'c']);
});

test('somebody alive shows where they were born only when the file says so, and never when', () => {
  const people = { p1: { id: 'p1', name: 'Viva', living: true, birth: { date: '1999-01-02', place: 'Montefinto', at: 'l1', show: true }, sources: [] }, p2: { id: 'p2', name: 'Vivo', living: true, birth: { date: '1990', place: 'Montefinto', at: 'l1' }, sources: [] } };
  const out = withoutLiving({ version: 1, root: 'p1', people, links: [], sources: {}, places: { l1: { id: 'l1', name: 'Montefinto' } }, said: { en: { 'Algo de Vivo': 'Something about Vivo' } } });
  assert.deepEqual(out.people.p1.birth, { place: 'Montefinto', at: 'l1', show: true });
  assert.equal(out.people.p2.birth, undefined);
  assert.deepEqual(Object.keys(out.places), ['l1']);
  assert.deepEqual(out.said, { en: {} });
});

test('a full tree can be replaced by another full one, and the old pictures leave', async () => {
  const { store } = setup(), api = trees(store), gate = 'g'.repeat(43), owner = 'o'.repeat(43), { id } = await api.create({ tree: 'x', gate, owner }, ME), at = `trees/${id}.json`;
  // All but the last one go straight in, as if they had just arrived: thousands one by one take a while.
  const fill = async (n) => { const x = store.files.get(at), m = JSON.parse(x.text), out = Array.from({ length: n - 1 }, () => randomBytes(9).toString('base64url')); for (const p of out) { store.files.set(`trees/${id}/${p}.txt`, { text: 'p', tag: '1' }); (m.young ??= {})[p] = Date.now(); } m.pics = [...(m.pics ?? []), ...out]; store.files.set(at, { ...x, text: JSON.stringify(m) }); return [...out, (await api.picture({ id, gate, owner, data: 'p' })).pic]; };
  const old = await fill(MAX_PICS);
  await api.replace({ id, gate, owner, tree: 'x', pics: old });
  const now = await fill(MAX_PICS);
  await assert.rejects(api.picture({ id, gate, owner, data: 'p' }), status(400));
  await api.replace({ id, gate, owner, tree: 'y', pics: now });
  assert.equal([...store.files.keys()].filter((k) => k.startsWith(`trees/${id}/`)).length, MAX_PICS);
  await assert.rejects(api.replace({ id, gate, owner, tree: 'y', pics: [...now, 'one'] }), status(400));
});

test('a scan reaches the family with what it says, so nobody has to read the old language', () => {
  const people = { p1: { id: 'p1', name: 'Vecchia', living: false, sources: ['s1', 's2'] } }, sources = { s1: { id: 's1', title: 'Act 12', says: 'In plain words: Vecchia was born in 1881.', page: 'g1.jpg' }, s2: { id: 's2', title: 'Act 13', says: 'Act 13', page: 'g2.jpg' } };
  const { data } = forFamily({ version: 1, root: 'p1', people, links: [], sources, tasks: [] }, { whole: true });
  assert.deepEqual(data.pictures.map((p) => [p.title, p.text]), [['Act 12', 'In plain words: Vecchia was born in 1881.'], ['Act 13', undefined]]);
});

test('two that send a new version at once don\'t take each other\'s pictures away', async () => {
  setup();
  const s = await Shared.create(TREE), url = 'data:image/png;base64,iVBORw0KGgo=', other = new Shared({ id: s.id, key: s.key, owner: s.owner }), mine = await s.addPicture(url), theirs = await other.addPicture(url), left = await s.addPicture(url), of = (file) => ({ title: 'x', data: { people: {}, pictures: [{ file, people: [] }] } });
  await s.replace(of(mine));
  await assert.rejects(new Shared({ id: s.id, key: s.key }).picture(left), status(404), 'its own, that it didn\'t use, goes');
  await other.replace(of(theirs));
  const aunt = new Shared({ id: s.id, key: s.key });
  assert.equal(await aunt.picture(theirs), url);
  await assert.rejects(aunt.picture(mine), status(404), 'and what a version had leaves with it');
});

test('a very big tree goes up and comes down in parts, and none stay behind', async () => {
  const { store } = setup(), noise = (n) => Buffer.from(crypto.getRandomValues(new Uint8Array(60_000))).toString('base64').slice(0, n), big = (title) => ({ title, data: { people: { p1: { id: 'p1', name: 'Rosa Prova', notes: Array.from({ length: 90 }, () => noise(80_000)).join('') } }, links: [], sources: {} } });
  const s = await Shared.create(big('One')), parts = () => [...store.files.keys()].filter((k) => k.endsWith('.txt')).length, link = new URL(s.link('https://x.example/tree/')).hash;
  // The start, and two more.
  assert.equal(parts(), 3);
  assert.equal((await Shared.from(link).open()).value.title, 'One');
  await s.replace(big('Two'));
  assert.deepEqual([parts(), (await Shared.from(link).open()).value.title], [3, 'Two']);
  // Only the owner sends parts, and only with parts that arrived.
  await assert.rejects(Shared.from(link).replace(big('Three')), status(403));
  await s.replace(TREE);
  assert.deepEqual([parts(), (await Shared.from(link).open()).value], [1, TREE]);
  await s.replace(big('Four')); await s.remove();
  assert.equal(store.files.size, 0);
});

test('what is big goes straight to the storage, and through the server when that can\'t be reached', async (t) => {
  const noise = Buffer.from(crypto.getRandomValues(new Uint8Array(60_000))).toString('base64'), url = `data:image/png;base64,${noise}`, big = { title: 'One', data: { people: { p1: { id: 'p1', name: 'Rosa Prova', notes: noise } }, links: [], sources: {} } };
  const around = async () => { const s = await Shared.create(big), pic = await s.addPicture(url); await s.replace({ ...big, title: 'Two', data: { ...big.data, pictures: [{ file: pic, people: [] }] } }); const aunt = Shared.from(new URL(s.link('https://x.example/tree/')).hash); assert.equal((await aunt.open()).value.title, 'Two'); assert.equal(await aunt.picture(pic), url); return { s, pic }; };
  const good = setup(), { s, pic } = await around();
  assert.deepEqual(good.went, ['PUT', 'PUT', 'GET', 'GET']);
  // Only making the link took something big through the server.
  assert.equal(good.sent.filter((x) => x.length > 30_000).length, 1);
  // With half a link there isn't an address to ask for, and nobody else leaves anything.
  const api = trees(good.store), gate = 'g'.repeat(43);
  for (const what of ['look', 'slice']) await assert.rejects(api[what]({ id: s.id, gate, pic, part: pic, direct: true }), status(404));
  const { keys } = Object.assign(s, {}), mine = { id: s.id, gate: keys.gate };
  for (const what of ['picture', 'part']) { await assert.rejects(api[what]({ ...mine, size: 10, owner: 'n'.repeat(43) }), status(403)); for (const size of [0, 1.5, -1, '5', 9_000_000]) await assert.rejects(api[what]({ ...mine, size, owner: s.owner }), status(400)); }
  await assert.rejects(api.look({ ...mine, pic: 'another', direct: true }), status(404));
  // Nobody can reach it: it's tried once, and then it isn't for a while.
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const bad = setup({ reach: false }); await around();
  assert.equal(bad.went.length, 1);
  t.mock.timers.tick(11 * 60_000);
  const back = setup(); await around();
  assert.equal(back.went.length, 4);
});

test('a picture that got lost on the way can be asked for again', async () => {
  let kept, tries = 0;
  const s = new Shared({ id: 'x'.repeat(16), key: 'k'.repeat(43), owner: 'o', via: async (what, body) => { if (what === 'picture') { kept = body.data; return { pic: 'p' }; } if (!tries++) throw Object.assign(new Error('offline'), { status: 0 }); return { data: kept }; } }), url = 'data:image/png;base64,AAAA';
  await s.addPicture(url);
  await assert.rejects(s.picture('p'), /offline/);
  assert.equal(await s.picture('p'), url);
  await s.picture('p');
  assert.equal(tries, 2, 'once it came, it stays');
});

test('what somebody told their agent about a proof stays in the account', () => {
  const { data } = forFamily({ version: 1, root: 'a', people: { a: { id: 'a', name: 'Rosa', sources: [] }, b: { id: 'b', name: 'Antonio', sources: [] } }, links: [{ child: 'a', parent: 'b', grade: 'proven', why: 'The act', sources: [], via: { by: 'Tester', said: 'Yes, my aunt showed me' } }], sources: {}, tasks: [] });
  assert.equal(data.links[0].said, 'proven');
  assert.doesNotMatch(JSON.stringify(data), /Tester|aunt/);
});

test('a new link needs an account, and the ones from before that go on as they were', async () => {
  const { store } = setup(), api = trees(store), gate = 'g'.repeat(43), owner = 'o'.repeat(43);
  for (const nobody of [null, undefined]) await assert.rejects(api.create({ tree: 'x', gate, owner }, nobody), status(401));
  assert.equal(store.files.size, 0);
  const { id } = await api.create({ tree: 'x', gate, owner }, ME), mine = { id, gate, owner };
  // Nobody says who they are in any of these: the owner's link is enough.
  await api.note({ id, gate, data: 'hi', writer: W }); await api.replace({ ...mine, tree: 'y' }); await api.note({ ...mine, data: 'answer', writer: V });
  assert.deepEqual([(await api.open({ id, gate })).tree, (await api.notes({ id, gate })).notes.length], ['y', 2]);
  await api.remove(mine);
  assert.equal(store.files.size, 0);
});

test('detailed scans up to 1.8 MB sealed fit in a shared link, and bigger ones are refused', async () => {
  const api = trees(memory()), { id } = await api.create({ tree: 'abc', gate: W, owner: V }, ME);
  const ok = await api.picture({ id, gate: W, owner: V, data: 'a'.repeat(1_200_000) });
  assert.ok(ok.pic);
  await assert.rejects(api.picture({ id, gate: W, owner: V, data: 'a'.repeat(1_800_001) }), status(400));
});

test('concurrent picture loads batch into a single looks request', async () => {
  const { sent, store } = setup(), s = await Shared.create(TREE);
  const urls = ['AAAA', 'BBBB', 'CCCC'].map((x) => `data:image/png;base64,${x}`);
  const pics = await Promise.all(urls.map((u) => s.addPicture(u)));
  await s.replace({ title: 'x', data: { people: {}, pictures: pics.map((file) => ({ file, people: [] })) } });
  const aunt = Shared.from(new URL(s.link('https://x.example/')).hash);
  const before = sent.length;
  const got = await Promise.all(pics.map((p) => aunt.picture(p)));
  assert.deepEqual(got, urls);
  const lookCalls = sent.slice(before).map((x) => JSON.parse(x));
  assert.deepEqual(lookCalls.map((x) => x.do), ['looks']);
  assert.equal(lookCalls[0].pics.length, 3);
  await assert.rejects(aunt.picture('missing-one'), status(404));
  const api = trees(store);
  await assert.rejects(api.looks({ id: s.id, gate: 'g'.repeat(43), pics, direct: true }), status(404));
  await assert.rejects(api.looks({ id: s.id, gate: aunt.keys.gate, pics: Array(61).fill('a'), direct: true }), status(400));
});
