import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { GUIDES, PRESSES, SETUP, STOP_WHY, TABS, stopWhy } from '../lib/counting.js';
import { readTree } from '../lib/import.js';
import { programOf } from '../lib/programs.js';
import { EVENTS, agentOf, allowed } from '../lib/server/usage.js';
import { world } from './world.mjs';

const start = async (t) => { const w = await world(); t.after(w.close); return w; };
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const ged = Buffer.from('0 HEAD\n1 SOUR Ancestry.com Family Trees\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME Rosa /Prova/\n1 BIRT\n2 DATE 3 MAR 1881\n2 PLAC Montefinto\n1 DEAT\n0 @I3@ INDI\n1 NAME Rosa /Prova/\n1 BIRT\n2 DATE 1881\n1 DEAT\n0 @I2@ INDI\n1 NAME Antonio /Prova/\n1 DEAT\n0 @F@ FAM\n1 HUSB @I2@\n1 CHIL @I1@\n0 TRLR\n').toString('base64');

test('a whole visit is counted, and nothing about the person or the family goes out', async (t) => {
  const w = await start(t), r = await w.trip({ email: 'ana@example.com' }), post = (p, b = {}) => w.call(p, b, { cookie: r.cookie, headers: { 'user-agent': 'Firefox', 'x-vercel-ip-country': 'AR' } }), ana = await w.person('ana@example.com');
  assert.equal((await post('import', { file: ged, name: 'the Provas of Montefinto.ged' })).status, 200);
  assert.equal((await post('import', { file: Buffer.from('hello Rosa').toString('base64'), name: 'x.ged', replace: true })).status, 400);
  const [a, b] = Object.values((await ana.state()).family.people).filter((p) => p.name === 'Rosa Prova');
  await post('photo', { id: a.id, file: PNG }); await post('merge', { keep: a.id, drop: b.id });
  await post('share', { share: { id: 'the-link-id', key: 'the-link-key', owner: 'the-owner-key', title: 'Provas', version: 1, pics: {} } });
  await post('share', { share: { id: 'the-link-id', key: 'the-link-key', owner: 'the-owner-key', title: 'Provas', version: 2, pics: {} } });
  const agent = await ana.agent({ name: 'Claude (Ana\'s)', can: ['write'] });
  for (const title of ['Who was Rosa?', 'And Antonio?']) await agent.use('save_text', { what: 'question', title });
  await assert.rejects(agent.use('save_parent', { child: a.id, parent: 'p999', grade: 'probable', why: 'Rosa', sources: [] }));
  const all = await w.counted(), names = all.map((e) => e.name), of = (n) => all.find((e) => e.name === n)?.properties;
  for (const n of ['signed_up', 'tree_imported', 'tree_not_imported', 'picture_added', 'people_joined', 'family_link_made', 'agent_asked', 'agent_connected', 'agent_worked', 'agent_used', 'agent_stopped']) assert.equal(names.filter((x) => x === n).length, 1, n);
  assert.deepEqual([of('tree_imported').program, of('tree_imported').people, of('tree_imported').country, of('tree_not_imported').why], ['Ancestry', '1-50', 'AR', 'not a tree']);
  assert.deepEqual([of('agent_connected').agent, of('agent_connected').can, of('agent_used').tool, of('agent_stopped').tool, of('agent_stopped').why], ['Claude', 'change', 'save_text', 'save_parent', 'missing']);
  const { rows: [{ id }] } = await w.db.query('select id from users'), out = all.map((e) => e.raw).join('\n');
  for (const secret of ['Rosa', 'Prova', 'Antonio', 'Montefinto', '1881-03', 'ana@', 'Ana', 'the-link', 'the-owner', '1.2.3.4', '9.9.9.9', id, a.id]) assert.ok(!out.includes(secret), secret);
  // One person is one number, always the same and only ours to work out.
  assert.equal(new Set(all.filter((e) => e.profileId).map((e) => e.profileId)).size, 1);
  assert.ok(all.every((e) => e.properties.__geo === false && !/^[\d.:]+$/.test(e.properties.__ip)));
});

test('somebody who doesn\'t want to be counted isn\'t', async (t) => {
  const w = await start(t), ana = await w.person('ana@example.com');
  assert.equal((await ana.state()).account.counted, true);
  await ana.post('counted', { on: false });
  assert.equal((await ana.state()).account.counted, false);
  await ana.post('import', { file: ged, name: 'a.ged' });
  const agent = await ana.agent(); await agent.use('read_tree');
  // The browser asked before knowing who it was.
  assert.deepEqual((await w.counted()).map((e) => e.name), ['agent_asked']);
  await ana.post('counted', { on: true });
  for (const headers of [{ dnt: '1' }, { 'sec-gpc': '1' }]) await w.call('undo', { id: 1 }, { cookie: ana.cookie, headers }), await w.call('check', { child: 'p2', parent: 'p3', ok: false }, { cookie: ana.cookie, headers });
  assert.equal((await w.counted()).length, 1);
  await ana.post('forget', { sure: true });
  const last = (await w.counted()).at(-1);
  assert.deepEqual([last.name, last.profileId], ['account_deleted', undefined]);
});

test('a page can only say what is on the list', async (t) => {
  const w = await start(t), say = (x, headers = {}) => w.counts.fromPage(x, { request: new Request('https://x.example/api/usage/', { headers: { 'user-agent': 'Firefox', ...headers } }), ip: '1.2.3.4' }), path = '/tree/';
  say({ name: 'screen_view', path: '/es/pueblos/cosenza/', from: 'www.google.com', source: 'x', medium: 'Rosa Prova', campaign: 'launch' });
  assert.deepEqual([(await w.counted())[0].properties.__path, w.counted && (await w.counted())[0].properties.__referrer], ['https://x.example/es/pueblos/cosenza/?utm_source=x&utm_campaign=launch', 'https://www.google.com']);
  for (const x of [null, 'x', { name: 'signed_up', path }, { name: 'toString', path }, { name: 'screen_view' }, { name: 'screen_view', path: '/tree/#k=secret' }, { name: 'screen_view', path: '/tree/?q=Rosa' }, { name: 'screen_view', path: '/Rosa Prova/' }, { name: 'tree_opened', path, people: '3', program: 'Ancestry' }, { name: 'tree_opened', path, people: '1-50', program: 'Rosa' }, { name: 'family_wrote', path, text: 'Rosa baked' }]) say(x);
  assert.equal((await w.counted()).length, 1);
  say({ name: 'tree_opened', path, people: '1-50', program: 'Gramps' });
  assert.equal((await w.counted()).length, 2);
  for (const x of [{ name: 'link_asked', account: 'no' }, { name: 'tree_to_account', why: 'link', step: 'going' }, { name: 'account_suggested', how: 'closed' }]) say({ ...x, path });
  for (const x of [{ name: 'link_asked', account: 'ana@example.com' }, { name: 'tree_to_account', why: 'link', step: 'going', name_of: 'Rosa' }]) say({ ...x, path });
  assert.equal((await w.counted()).length, 5);
  say({ name: 'family_link_opened', path }, { 'sec-gpc': '1' }); say({ name: 'screen_view', path }, { 'user-agent': 'Mozilla/5.0 HeadlessChrome/140' });
  assert.equal((await w.counted()).length, 5);
});

test('every answer is one of a few fixed words', () => {
  for (const [name, { pages, ...answers }] of Object.entries(EVENTS)) for (const [k, list] of Object.entries(answers)) { assert.ok(Array.isArray(list) && list.length && list.every((x) => typeof x === 'string' && x.length < 30), `${name} ${k}`); assert.equal(allowed(name, { [k]: 'Rosa' }), null); }
  assert.deepEqual([allowed('door_opened'), allowed('door_opened', { email: 'ana@example.com' })], [{}, null]);
  assert.deepEqual([agentOf('claude-code'), agentOf('openai-codex'), agentOf('OpenAI MCP'), agentOf('Visual Studio Code'), agentOf('cursor-vscode'), agentOf('vscode-copilot'), agentOf('OpenClaw'), agentOf('Antigravity'), agentOf('mcp-remote'), agentOf('Rosa\'s robot'), agentOf(undefined)], ['Claude', 'Codex', 'ChatGPT', 'VS Code', 'Cursor', 'Copilot', 'OpenClaw', 'Antigravity', 'mcp-remote', 'another', 'another']);
  assert.deepEqual(['FTM Family Tree Maker for Windows', 'MYHERITAGE MyHeritage Family Tree Builder', 'FTB', 'Geni.com', 'Reunion 14', 'Chronoplex Software', 'Family Echo', 'GenoPro', 'Rosa Prova', ' '].map(programOf), ['Family Tree Maker', 'MyHeritage', 'MyHeritage', 'Geni', 'Reunion', 'MyFamilyTree', 'Family Echo', 'GenoPro', 'another', 'none']);
  for (const [msg, why] of [
    ['birth.sources is missing: Ids of the sources.', 'schema'],
    ['Somebody changed Rosa since you read it.', 'rev'],
    ['Step 3 (save_person): The birth of Rosa has no source.', 'source'],
    ['Step 2 (save_event): None of those sources says 1899.', 'year'],
    ['Rosa Prova already exists as p1.', 'duplicate'],
    ['That death is before the birth.', 'dates'],
    ['Luna is living, so only the name and sex go in.', 'living'],
    ['The person already proved this link.', 'proven'],
    ['Too many in an hour. Try again later.', 'limit'],
    ['There is no person p999.', 'missing'],
    ['Something unexpected happened.', 'other'],
  ]) { assert.ok(STOP_WHY.includes(why)); assert.equal(stopWhy(msg), why, msg); }
});

test('GEDCOM program detection checks HEAD.SOUR.CORP as well', async () => {
  const { report } = await readTree(Buffer.from('0 HEAD\n1 SOUR MFT\n2 CORP Chronoplex Software\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME Rosa /Prova/\n0 TRLR\n'), 'a.ged');
  assert.equal(report.program, 'MyFamilyTree');
});

test('every button that counts has a name on the list, and nothing on the list is missing from the page', () => {
  const files = readdirSync(new URL('../components/', import.meta.url), { recursive: true }).filter((f) => f.endsWith('.tsx') || f.endsWith('.ts')).map((f) => readFileSync(new URL(`../components/${f}`, import.meta.url), 'utf8')).join('\n');
  const found = (how) => new Set([...files.matchAll(how)].map((m) => m[1]));
  assert.deepEqual([...found(/(?:data-press=|\bpress=)"([^"]+)"/g), ...found(/pressed\('([^']+)'/g)].filter((x) => !PRESSES.includes(x)), []);
  assert.deepEqual(PRESSES.filter((x) => !files.includes(`press="${x}"`) && !files.includes(`pressed('${x}'`)), []);
  assert.deepEqual([...found(/(?:data-setup=|\bsetup=)"([^"]+)"/g), ...found(/setup\('([^']+)'/g)].filter((x) => !SETUP.includes(x)), []);
  assert.deepEqual([...found(/<How name="([^"]+)"/g), ...found(/guide="([^"]+)"/g)].toSorted(), GUIDES.toSorted());
  for (const tab of [...found(/\| '(\w+)'(?=[ ;])/g)].filter((x) => /^(tree|relatives|map|pictures|stories|todo|family)$/.test(x))) assert.ok(TABS.includes(tab), tab);
});

test('what somebody uses in the app goes with their number, and only what a page may say', async (t) => {
  const w = await start(t), ana = await w.person('ana@example.com'), n = async () => (await w.counted()).filter((e) => /^(tab_opened|pressed|agent_setup|setting_changed)$/.test(e.name));
  await ana.post('used', { name: 'tab_opened', tab: 'relatives', in: 'app' });
  await ana.post('used', { name: 'pressed', button: 'sign out', in: 'settings' });
  await ana.post('used', { name: 'agent_setup', step: 'copied address' });
  await ana.post('used', { name: 'problem_shown', what: 'failed', where: 'make link' });
  for (const x of [{ name: 'tab_opened', tab: 'Rosa', in: 'app' }, { name: 'pressed', button: 'share', in: 'app', who: 'Rosa' }, { name: 'problem_shown', what: 'failed', where: 'Rosa' }, { name: 'signed_up' }, { name: 'toString' }, {}, { name: 7 }]) assert.equal((await ana.post('used', x)).status, 200);
  const all = await n(), problems = (await w.counted()).filter((e) => e.name === 'problem_shown');
  assert.deepEqual(all.map((e) => e.name), ['tab_opened', 'pressed', 'agent_setup']);
  assert.deepEqual([all[0].properties.tab, all[1].properties.in, all[2].properties.step], ['relatives', 'settings', 'copied address']);
  assert.deepEqual(problems.map((e) => [e.properties.what, e.properties.where]), [['failed', 'make link']]);
  assert.ok(all.every((e) => e.profileId && e.profileId === all[0].profileId));
  // Turned off, or nobody who came in.
  await ana.post('counted', { on: false }); await ana.post('used', { name: 'tab_opened', tab: 'map', in: 'app' });
  assert.equal((await w.call('used', { name: 'tab_opened', tab: 'map', in: 'app' })).status, 401);
  assert.equal((await n()).length, 3);
});
