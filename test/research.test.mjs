// Bisnonno research: who can turn it on, that their no wins, and that what opens one tree opens nothing else. Everybody here is invented.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { admin } from '../lib/server/admin.js';
import { MARK, NAME, desk, isOurs } from '../lib/server/research.js';
import { world } from './world.mjs';

const BOSS = 'boss@example.com', PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const no = (p, re) => assert.rejects(p, (e) => { assert.match(e.message, re); return true; });
async function start(t) {
  const w = await world(); t.after(w.close);
  const looks = admin({ db: w.db, blobs: { get: async () => null }, who: w.app.userOf, email: BOSS }), office = desk({ research: w.research, allowed: looks.allowed });
  const come = async (email) => (await w.trip({ email, sub: `g ${email}` })).cookie, boss = await come(BOSS);
  /** What the button on the admin's page sends. */
  const press = async (body, { cookie = boss, origin = w.origin, method = 'POST', type = 'application/json', ...headers } = {}) => {
    const r = await office(new Request(`${w.origin}/api/admin/research/`, { method, headers: { cookie, ...(origin && { origin }), ...(type && { 'content-type': type }), ...headers }, ...(method === 'POST' && { body: JSON.stringify(body) }) }));
    return { status: r.status, headers: r.headers, body: await r.json().catch(() => null) };
  };
  const id = async (email) => (await w.db.query('select id from users where email = $1', [email])).rows[0].id;
  const swap = async (code) => { const r = await w.go('/api/oauth/research/', { method: 'POST', body: new URLSearchParams({ code }) }); return { status: r.status, body: await r.json() }; };
  const rpc = async (token, method, params) => { const r = await w.go('/mcp', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }); return { status: r.status, body: await r.json().catch(() => null) }; };
  /** Our agent, the way it really comes in. */
  const ours = async (user) => {
    const { body: { code } } = await press({ id: user, what: 'code' }), { body: { access_token: token } } = await swap(code);
    const use = async (tool, args = {}) => { const { status, body } = await rpc(token, 'tools/call', { name: tool, arguments: args }); if (status !== 200) throw new Error(`status ${status}`); const said = body.result.content.map((x) => x.text ?? '').join('\n'); if (body.result.isError) throw new Error(said); return said; };
    return { code, token, use, rpc: (m, p) => rpc(token, m, p) };
  };
  const somebody = async (email) => { const me = await w.person(email); await me.state(); return { ...me, id: await id(email), how: async () => (await me.state()).account.research, people: async () => Object.values((await me.state()).family.people).map((p) => p.name) }; };
  return { ...w, looks, come, boss, press, id, swap, rpc, ours, somebody, rows: async (user) => (await w.db.query('select is_on, ours, why from research where user_id = $1 order by id', [user])).rows };
}
/** A person with a source, in one change. */
const add = (a, name = 'Rosa Prova') => a.use('save_many', { steps: [{ tool: 'add_source', args: { kind: 'memory', title: 'What Ana remembers', says: name, told_by: 'Ana' } }, { tool: 'save_person', args: { name, living: false, sources: ['$1'] } }] });

test('off for everybody, and then nobody gets a code', async (t) => {
  const w = await start(t), ana = await w.somebody('ana@example.com');
  assert.deepEqual(await ana.how(), { on: false });
  assert.deepEqual(await w.press({ id: ana.id, what: 'code' }).then((r) => [r.status, r.body.message]), [400, 'It\'s off in that account.']);
});

test('they turn it on, and what we add is in their history with our name', async (t) => {
  const w = await start(t), ana = await w.somebody('ana@example.com');
  const { body } = await ana.post('research', { on: true });
  assert.deepEqual([body.research.on, body.research.ours, body.research.news], [true, false, undefined]);
  const a = await w.ours(ana.id), n = (await w.counted()).length;
  await add(a); await a.use('read_tree');
  assert.deepEqual(await ana.people(), ['Rosa Prova']);
  const { changes } = (await ana.get('changes')).body;
  assert.deepEqual(changes.map((c) => [c.by, c.what, c.can]), [[NAME, 'save_many', true]]);
  // It isn't an agent of theirs, and none of it is counted.
  assert.deepEqual([(await ana.state()).agents, (await ana.get('agents')).body.agents, (await w.counted()).length], [0, [], n]);
  assert.ok((await ana.how()).last);
  assert.equal((await ana.post('undo', { id: changes[0].id })).status, 200);
  assert.deepEqual(await ana.people(), []);
});

test('we turn it on with a reason, and they find out', async (t) => {
  const w = await start(t), ana = await w.somebody('ana@example.com');
  for (const why of [undefined, '', '  ', 'x'.repeat(201)]) assert.equal((await w.press({ id: ana.id, what: 'on', why })).status, 400);
  assert.equal((await w.press({ id: ana.id, what: 'on', why: 'email' })).status, 200);
  const how = await ana.how();
  assert.deepEqual([how.on, how.ours, how.why, how.news.why], [true, true, 'email', 'email']);
  assert.ok(how.at);
  await ana.post('research-told');
  assert.equal((await ana.how()).news, undefined); assert.equal((await ana.how()).on, true);
  // On and off again before they looked: they still have to know.
  await w.press({ id: ana.id, what: 'off' }); await w.press({ id: ana.id, what: 'on', why: 'Another search' }); await w.press({ id: ana.id, what: 'off' });
  assert.deepEqual([(await ana.how()).on, (await ana.how()).news.why], [false, 'Another search']);
  assert.deepEqual((await w.rows(ana.id)).map((r) => [r.is_on, r.ours, r.why]), [[true, true, 'email'], [false, true, ''], [true, true, 'Another search'], [false, true, '']]);
});

test('they turn it off while our agent works: it ends at once, and we can\'t turn it on again', async (t) => {
  const w = await start(t), ana = await w.somebody('ana@example.com');
  await w.press({ id: ana.id, what: 'on', why: 'email' });
  const a = await w.ours(ana.id), waiting = (await w.press({ id: ana.id, what: 'code' })).body.code;
  await add(a);
  const page = /as page (g\d+\.\w+)/.exec(await a.use('add_page', { data: PNG }))[1], copy = /https:\S+\/api\/copy\/\S+/.exec(await a.use('copy_tree'))[0].replace(/[.,)]+$/, '').slice(w.origin.length), drop = /https:\S+\/api\/drop\/[\w-]{43}/.exec(await a.use('upload_link'))[0].slice(w.origin.length);
  assert.equal((await w.go(copy)).status, 200); assert.equal((await w.go(drop, { method: 'PUT', body: Buffer.from(PNG, 'base64') })).status, 200); assert.ok(page);
  assert.equal((await ana.post('research', { on: false })).body.research.on, false);
  await no(a.use('read_tree'), /401/); await no(add(a, 'Late Prova'), /401/);
  // Neither the addresses it was given, nor a code that nobody had used.
  assert.equal((await w.go(copy)).status, 404); assert.equal((await w.go(drop, { method: 'PUT', body: Buffer.from(PNG, 'base64') })).status, 404); assert.equal((await w.swap(waiting)).status, 400);
  const r = await w.press({ id: ana.id, what: 'on', why: 'Please' });
  assert.deepEqual([r.status, r.body.message], [400, 'They turned it off, so only they can turn it on again.']);
  // Turning it off ourselves doesn't turn their no into ours.
  await w.press({ id: ana.id, what: 'off' });
  assert.equal((await w.press({ id: ana.id, what: 'on', why: 'Please' })).status, 400);
  assert.deepEqual(await ana.people(), ['Rosa Prova']);
  // They can, and what was open before stays closed.
  await ana.post('research', { on: true });
  await no(a.use('read_tree'), /401/); await add(await w.ours(ana.id), 'Pia Prova');
  assert.equal((await ana.people()).length, 2);
});

test('a change that was half way when they turned it off isn\'t saved', async (t) => {
  const w = await start(t), ana = await w.somebody('ana@example.com');
  await ana.post('research', { on: true });
  const a = await w.ours(ana.id), me = await w.research.who(a.token), tree = await w.app.treeOf({ id: ana.id });
  await no(w.app.change(tree, async (x) => { x.setRoot ??= null; x.data.people.p1 = { id: 'p1', name: 'Rosa Prova', sex: 'F', living: false, sources: [] }; x.save(); await ana.post('research', { on: false }); }, { who: me.name, agent: me.id, what: 'save_person', holds: (q) => w.research.holds(q, me.key) }), /Nothing was saved/);
  assert.deepEqual([await ana.people(), (await ana.get('changes')).body.changes], [[], []]);
});

test('only the one account can press our side, and only from our own page', async (t) => {
  const w = await start(t), ana = await w.somebody('ana@example.com'), eva = await w.come('eva@example.com'), byLink = (await w.person(BOSS)).cookie;
  const agent = await (await w.person(BOSS)).agent();
  const on = { id: ana.id, what: 'on', why: 'email' };
  for (const how of [{ cookie: '' }, { cookie: ana.cookie }, { cookie: eva }, { cookie: '__Host-bisnonno=made-up' }, { cookie: '', authorization: `Bearer ${agent.tokens.access_token}` }, { origin: null }, { origin: 'https://evil.example' }, { origin: 'null' }, { type: 'text/plain' }, { method: 'GET' }]) for (const what of ['on', 'code', 'off']) {
    const r = await w.press({ ...on, what }, how);
    assert.deepEqual([r.status, r.body], [404, null], JSON.stringify(how));
  }
  assert.deepEqual(await w.rows(ana.id), []);
  assert.ok(byLink);
  for (const body of [null, {}, { id: 7, what: 'on' }, { id: 'nobody', what: 'on', why: 'email' }, { id: ana.id, what: 'prove' }]) assert.equal((await w.press(body)).status, 400, JSON.stringify(body));
  // Nor can they do our part from their own account.
  await ana.post('research', { on: true, ours: true, why: 'email' });
  assert.deepEqual(await w.rows(ana.id), [{ is_on: true, ours: false, why: '' }]);
});

test('a code works once and gets old, and so does what it opens', async (t) => {
  const w = await start(t), ana = await w.somebody('ana@example.com');
  await ana.post('research', { on: true });
  const code = async () => (await w.press({ id: ana.id, what: 'code' })).body.code, older = async (kind) => w.db.query("update research_keys set until = now() - interval '1 second' where kind = $1", [kind]);
  const first = await code(), second = await code();
  assert.equal((await w.swap(first)).status, 400);
  const { body } = await w.swap(second);
  assert.equal(body.expires_in, 3600); assert.equal((await w.swap(second)).status, 400);
  // A code isn't a key, and a key isn't a code.
  const third = await code();
  assert.equal((await w.rpc(third, 'tools/list')).status, 401); assert.equal((await w.swap(body.access_token)).status, 400);
  await older('code'); assert.equal((await w.swap(third)).status, 400);
  assert.equal((await w.rpc(body.access_token, 'tools/list')).status, 200);
  await older('access'); assert.equal((await w.rpc(body.access_token, 'tools/list')).status, 401);
  // Nothing that opens a tree is kept as it is.
  const kept = JSON.stringify((await w.db.query('select * from research_keys')).rows);
  for (const x of [first, second, third, body.access_token]) assert.ok(!kept.includes(x));
  // Done before the hour.
  const a = await w.ours(ana.id); await w.go('/api/oauth/revoke/', { method: 'POST', body: new URLSearchParams({ token: a.token }) });
  await no(a.use('read_tree'), /401/);
});

test('one account\'s access opens nothing in another', async (t) => {
  const w = await start(t), ana = await w.somebody('ana@example.com'), eva = await w.somebody('eva@example.com');
  await ana.post('research', { on: true }); await eva.post('research', { on: true });
  const a = await w.ours(ana.id), e = await w.ours(eva.id);
  await add(a, 'Rosa Prova'); await add(e, 'Eva Finta');
  assert.match(await a.use('find_people', { query: 'Prova' }), /Rosa Prova/); assert.doesNotMatch(await a.use('read_tree'), /Finta/);
  const theirs = (await eva.get('changes')).body.changes[0].id;
  await no(a.use('undo', { change: theirs }), /no change/);
  // The address of one tree, with the other one's number in it.
  const copy = /https:\S+\/api\/copy\/\S+/.exec(await a.use('copy_tree'))[0].replace(/[.,)]+$/, '').slice(w.origin.length), trees = await Promise.all([ana, eva].map((x) => w.app.treeOf({ id: x.id })));
  assert.equal((await w.go(copy)).status, 200); assert.equal((await w.go(copy.replace(trees[0], trees[1]))).status, 404);
  // Eva says no, and Ana's goes on.
  await eva.post('research', { on: false });
  await no(e.use('read_tree'), /401/); await a.use('read_tree');
});

test('what our agent can\'t do, and undoing what it did', async (t) => {
  const w = await start(t), ana = await w.somebody('ana@example.com');
  await ana.post('research', { on: true });
  const a = await w.ours(ana.id), names = (await a.rpc('tools/list')).body.result.tools.map((x) => x.name);
  for (const x of ['read_comments', 'answer_comment', 'update_family_page', 'bring_family_page']) { assert.ok(!names.includes(x), x); assert.notEqual((await a.rpc('tools/call', { name: x, arguments: {} })).status, 200, x); }
  await a.use('save_many', { steps: [{ tool: 'add_source', args: { kind: 'memory', title: 'Ana', says: 'Rosa, daughter of Antonio', told_by: 'Ana' } }, { tool: 'save_person', args: { name: 'Rosa Prova', sex: 'F', living: false, sources: ['$1'] } }, { tool: 'save_person', args: { name: 'Antonio Prova', sex: 'M', living: false, sources: ['$1'] } }, { tool: 'save_parent', args: { child: '$2', parent: '$3', grade: 'probable', why: 'Ana says so', sources: ['$1'] } }] });
  // Its addresses go through the server, so it gets the small picture unless it asks for the address.
  const { page } = (await ana.post('page', { file: PNG })).body;
  const kinds = async (how) => (await a.rpc('tools/call', { name: 'look_at_page', arguments: { page, ...how } })).body.result.content.map((x) => x.type);
  assert.deepEqual([await kinds({}), await kinds({ link: true })], [['text', 'image'], ['text']]);
  const [l] = (await ana.state()).family.links;
  for (const x of ['confirm_proven', 'take_back_proven']) await no(a.use(x, { child: l.child, parent: l.parent, said: 'I read it', agreed: true }), /Settings/);
  assert.equal((await ana.state()).family.links[0].grade, 'probable');
  await ana.post('undo', { id: (await ana.get('changes')).body.changes[0].id });
  // Its key isn't a session: the account's own side doesn't open.
  for (const p of ['state', 'agents', 'changes']) assert.equal((await w.call(p, undefined, { cookie: `__Host-bisnonno=${a.token}`, headers: { authorization: `Bearer ${a.token}` } })).status, 401, p);
  await add(a); const c = (await ana.get('changes')).body.changes[0];
  // Another hour, another key: what we did is still ours to undo.
  const later = await w.ours(ana.id);
  assert.match(await later.use('undo', { change: c.id }), /Undone/);
  assert.deepEqual(await ana.people(), []);
});

test('nobody else can use our name', async (t) => {
  const w = await start(t), ana = await w.person('ana@example.com');
  for (const x of [NAME, 'bisnonno  RESEARCH', 'Bisnonno-Research!', 'Ｂｉｓｎｏｎｎｏ research', 'The Bisnonno research team']) assert.ok(isOurs(x), x);
  for (const x of ['Claude', 'Bisnonno', 'Research', undefined]) assert.ok(!isOurs(x), x);
  const a = await ana.agent({ name: NAME, id: 'https://agent.example/ours.json' });
  assert.equal(a.asked.name, 'An agent');
  assert.notEqual((await ana.get('agents')).body.agents[0].id, MARK);
});

test('on the admin\'s page it isn\'t an agent, and whoever turned counting off shows nothing more', async (t) => {
  const w = await start(t), ana = await w.somebody('ana@example.com'), eva = await w.somebody('eva@example.com');
  const row = async (email) => (await w.looks.accounts()).list.find((x) => x.email === email);
  await w.press({ id: ana.id, what: 'on', why: 'email' }); await add(await w.ours(ana.id));
  const { totals } = await w.looks.accounts(), r = await row('ana@example.com');
  assert.deepEqual([totals.agents, totals.trees, totals.alone, r.agents, r.agentDid.changes, r.we, r.stuck], [0, 0, 0, [], 0, 1, null]);
  assert.deepEqual([r.research.on, r.research.ours, r.research.why], [true, true, 'email']);
  await eva.post('counted', { on: false }); await w.press({ id: eva.id, what: 'on', why: 'email' }); await add(await w.ours(eva.id));
  assert.deepEqual(Object.keys(await row('eva@example.com')).sort(), ['email', 'google', 'id', 'made', 'ours', 'quiet', 'research']);
  assert.equal(await w.looks.about(eva.id), null);
});

test('it goes with the account, and it\'s in the file with everything', async (t) => {
  const w = await start(t), ana = await w.somebody('ana@example.com');
  await w.press({ id: ana.id, what: 'on', why: 'email' }); await w.ours(ana.id);
  const { body } = await ana.get('all-json');
  assert.deepEqual(body.research.map((x) => [x.on, x.ours, x.why]), [[true, true, 'email']]);
  await ana.post('forget', { sure: true });
  for (const x of ['research', 'research_keys']) assert.equal((await w.db.query(`select 1 from ${x}`)).rows.length, 0, x);
});
