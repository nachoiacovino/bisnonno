import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_PAGES, MAX_PICS } from '../lib/limits.js';
import { page } from '../lib/server/page.js';
import { Shared, secret } from '../lib/vault.js';
import { world } from './world.mjs';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const start = async (t) => { const w = await world(); t.after(w.close); const ana = await w.person('ana@example.com'); await ana.state(); return { ...w, ana, tree: (await w.db.query('select id from trees')).rows[0].id }; };

test('an account takes pictures until it is full, and a link has room for all of them', async (t) => {
  const { ana, db, tree } = await start(t), send = () => ana.post('pages', { files: [PNG] });
  await db.query("insert into pages (tree_id, id, size) select $1, 'g' || (100000 + n) || '.png', 1 from generate_series(1, $2::int) n", [tree, MAX_PAGES - 1]);
  assert.equal((await send()).status, 200);
  const full = await send();
  assert.equal(full.status, 400); assert.match(full.body.message, /as many pages as it can hold/);
  assert.ok(MAX_PICS > MAX_PAGES);
  // None of them is forgotten, or it would go up again each time.
  await ana.post('share', { share: { id: 'x', key: 'k', owner: 'o', title: 'Provas', version: 1, whole: true, pics: Object.fromEntries(Array.from({ length: MAX_PAGES }, (_, i) => [`s:g${i}.png`, `f${i}`])) } });
  assert.equal(Object.keys((await ana.state()).share.pics).length, MAX_PAGES);
});

test('a link with more pictures than fit in one go carries on where it was', async (t) => {
  const { ana, db, app, shared, tree } = await start(t), a = await ana.agent(), via = async (what, b) => shared[what](b), key = secret(), owner = secret(), s = new Shared({ id: 'none', key, owner, via });
  const { pages } = (await ana.post('pages', { files: [PNG, PNG, PNG] })).body;
  // Only papers that somebody in the tree stands on go to the family.
  await a.use('save_many', { steps: [...pages.map((p) => ({ tool: 'add_source', args: { kind: 'record', title: `Act ${p}`, says: 'Rosa Prova', page: p } })), { tool: 'save_person', args: { name: 'Rosa Prova', living: false, sources: pages.map((_, i) => `$${i + 1}`) } }] });
  await s.notes().catch(() => {}); s.id = (await shared.create({ tree: 'x', gate: s.keys.gate, owner }, { id: 'somebody' })).id;
  await s.replace({ title: 'Provas', data: { people: {} } });
  await ana.post('share', { share: { id: s.id, key, owner, title: 'Provas', version: 0, whole: true, pics: {} } });
  const send = async (long) => page({ db, trees: shared, long }).publish(await app.load(tree)), link = async () => { const { share, version } = await ana.state(); return { sent: Object.values(share.pics), done: share.version === version }; }, shown = async () => (await s.open()).value.data.pictures.length;
  assert.match(await send(0), /3 more didn't fit in one go/);
  assert.deepEqual([(await link()).done, await shown()], [false, 0]);
  // Time runs out after the first one.
  const { picture } = shared; shared.picture = async (b) => { const out = await picture(b); await new Promise((r) => { setTimeout(r, 300); }); return out; };
  assert.match(await send(250), /2 more didn't fit/);
  shared.picture = picture;
  const first = await link();
  assert.deepEqual([first.sent.length, first.done, await shown()], [1, false, 1]);
  assert.doesNotMatch(await send(), /didn't fit/);
  const last = await link();
  assert.deepEqual([last.sent.length, last.done, await shown(), last.sent.includes(first.sent[0])], [3, true, 3, true]);
});
