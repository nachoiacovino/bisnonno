import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { diff, rev, still, undo } from '../lib/changes.js';
import { Family } from '../lib/family.js';
import { toGedcom } from '../lib/gedcom.js';
import { fromGedcom } from '../lib/import.js';
import { gather, remove, savePlace, saveEvent, saveWords, translate } from '../lib/more.js';
import { TOOLS } from '../lib/tools.js';
import { standing, sureOf } from '../lib/proof.js';
import { withoutLiving } from '../lib/vault.js';

const folder = () => mkdtempSync(join(tmpdir(), 'bis-mcp-')), PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test('an agent on this computer works on the folder, and the app sees it', async () => {
  const dir = folder(), app = new Family(dir), child = spawn(process.execPath, [fileURLToPath(new URL('../bin/bisnonno.js', import.meta.url)), '--mcp', '--folder', dir]), waiting = new Map();
  let rest = '', n = 0;
  child.stdout.on('data', (c) => { rest += c; const l = rest.split('\n'); rest = l.pop(); for (const x of l) { const m = JSON.parse(x); waiting.get(m.id)(m); } });
  const ask = (method, params) => new Promise((ok) => { waiting.set(++n, ok); child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: n, method, params })}\n`); }), use = async (name, args) => (await ask('tools/call', { name, arguments: args })).result;
  assert.equal((await ask('initialize', { protocolVersion: '2025-11-25' })).result.serverInfo.name, 'bisnonno');
  assert.ok((await ask('tools/list')).result.tools.every((t) => t.name !== 'read_comments' && t.name !== 'upload_link'));
  assert.equal((await use('save_person', { name: 'Rosa Prova', birth: { date: '1881', sources: [] } })).isError, true);
  await use('add_source', { kind: 'memory', title: 'Aunt', says: 'Rosa was born in 1881', told_by: 'Aunt Bea' });
  assert.match((await use('save_person', { name: 'Rosa Prova', birth: { date: '1881', sources: ['s1'] } })).content[0].text, /Saved Rosa Prova as p2/);
  assert.equal(app.refresh(), true);
  assert.equal(app.data.people.p2.birth.date, '1881');
  // The app writes, and the agent doesn't write over it.
  app.savePerson({ name: 'Antonio Prova', sex: 'M' });
  await use('save_text', { what: 'question', title: 'Who was Bea?' });
  assert.equal(app.refresh(), true);
  assert.deepEqual([Object.keys(app.data.people).length, app.data.questions.length], [2, 1]);
  // While our own AI works, it waits.
  app.busy(true);
  assert.match((await use('save_text', { what: 'question', title: 'x' })).content[0].text, /working on this tree/);
  app.busy(false);
  const changes = readFileSync(join(dir, 'changes.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(changes.map((c) => c.what), ['add_source', 'save_person', 'save_text']);
  assert.equal((await use('undo', { change: 3 })).isError, false);
  app.refresh();
  assert.equal(app.data.questions.length, 0);
  child.stdin.end();
  await new Promise((ok) => child.on('close', ok));
});

test('what a date stands on', () => {
  const sources = { r: { kind: 'record' }, m: { kind: 'memory' }, w: { kind: 'web' }, u: { kind: 'web', unopened: true }, f: { kind: 'file', says: 'Births, act 31' }, i: { kind: 'file', says: 'Imported on 2026-01-01. Nobody has checked it here.' } }, on = (list, mine = []) => standing({ date: '1881', sources: list }, { sources: mine }, sources);
  assert.deepEqual([on(['w', 'r']), on(['m']), on(['w']), on(['u']), on(['f']), on(['i']), on([]), on([], ['r']), on([], ['i']), on([], ['f'])], ['record', 'memory', 'web', 'file', 'file', null, null, 'person', null, 'file']);
  assert.equal(standing(undefined, {}, sources), undefined);
});

test('a new date leaves the sources of the old one behind', () => {
  const f = new Family(folder()), a = f.addSource({ kind: 'memory', title: 'A', says: '1881', told_by: 'Bea' }).id, b = f.addSource({ kind: 'memory', title: 'B', says: '1890', told_by: 'Sol' }).id, p = f.savePerson({ name: 'Rosa', birth: { date: '1881', sources: [a] } });
  assert.deepEqual(f.savePerson({ id: p.id, birth: { date: '1881-03-12', sources: [b] } }).birth.sources, [a, b]);
  assert.deepEqual(f.savePerson({ id: p.id, birth: { date: '1890' } }).birth.sources, undefined);
  assert.deepEqual(f.savePerson({ id: p.id, notes: 'x' }).sources, [a, b]);
});

test('changes, undone one by one', () => {
  const f = new Family(folder()), a = f.savePerson({ name: 'Rosa', birth: { date: '1881' } }), was = still(f.data);
  f.savePerson({ id: a.id, name: 'Rosina' }); const first = diff(was, f.data), mid = still(f.data);
  f.savePerson({ id: a.id, notes: 'Baker' }); const second = diff(mid, f.data);
  assert.throws(() => undo(f, first), /Undo the newer change first/);
  undo(f, second); undo(f, first);
  assert.equal(f.data.people[a.id].name, 'Rosa');
  // A database gives things back in another order, and they are still the same.
  assert.equal(rev({ a: 1, b: { c: 2, d: undefined } }), rev({ b: { c: 2 }, a: 1 }));
});

test('a wedding is one thing, kept with both', () => {
  const f = new Family(folder()), [r, n] = ['Rosa', 'Nicola'].map((name) => f.savePerson({ name, birth: { date: '1880' } }).id), e = saveEvent(f, { person: r, what: 'marriage', date: '1905', place: 'Montefinto', partner: n });
  assert.deepEqual([f.data.people[r].life[0].with, f.data.people[n].life[0].with], [n, r]);
  assert.equal(savePlace(f, { name: 'montefinto', lat: 40, lon: 15 }).joined, 2);
  saveEvent(f, { id: e.id, date: '1906' });
  assert.deepEqual([r, n].map((x) => f.data.people[x].life.map((y) => y.date)), [['1906'], ['1906']]);
  // The same when it came in a file, where each has their own.
  const { data } = fromGedcom(Buffer.from('0 HEAD\n0 @A@ INDI\n1 NAME Rosa\n1 DEAT\n0 @B@ INDI\n1 NAME Nicola\n1 DEAT\n0 @F@ FAM\n1 HUSB @B@\n1 WIFE @A@\n1 MARR\n2 DATE 1905\n0 TRLR\n')), g = new Family(folder());
  g.replace(data);
  const [x, y] = Object.values(g.data.people);
  saveEvent(g, { id: x.life[0].id, date: '1907' });
  assert.deepEqual([x.life.map((z) => z.date), y.life.map((z) => z.date)], [['1907'], ['1907']]);
});

test('bringing in what the family\'s link has, without touching what is here', () => {
  const f = new Family(folder()), page = f.addPage(PNG), face = f.addPage(PNG), rosa = f.savePerson({ name: 'Rosa Prova', birth: { date: '1881', place: 'Montefinto' }, notes: 'Mine' }), act = f.addSource({ kind: 'web', title: 'Act 12', says: 'Rosa', url: 'https://a.example' });
  const from = { root: 'p1', people: { p1: { id: 'p1', ref: 'I1', name: 'Rosa Prova', birth: { date: '1881', place: 'Montefinto', at: 'l9' }, notes: 'Theirs', photo: 'ff', sources: ['s7'], life: [{ what: 'RESI', date: '1900', at: 'l9', place: 'Montefinto' }] }, p2: { id: 'p2', ref: 'I2', name: 'Antonio Prova', sources: [] } }, links: [{ child: 'p1', parent: 'p2', grade: 'proven', said: 'proven', why: '', sources: ['s7'] }], sources: { s7: { id: 's7', kind: 'web', title: 'Act 12', says: 'Rosa' } }, places: { l9: { id: 'l9', name: 'Montefinto', at: [40, 15] } }, pictures: [{ file: 'xx', paper: 's7', people: [], marks: [{ at: [0, 0, 1, 1], text: 'Rosa' }] }, { file: 'yy', title: 'The square', people: ['I1'], at: 'l9' }], stories: [{ title: 'Bread', text: 'Rosa baked.' }], said: { es: { 'Rosa baked.': 'Rosa horneaba.' } } };
  const n = gather(f, from, new Map([['xx', page], ['yy', page], ['ff', face]])), p = f.data.people[rosa.id], place = Object.values(f.data.places)[0];
  assert.deepEqual(n, { people: 1, places: 1, photos: 1, scans: 1, stories: 1 });
  assert.deepEqual([p.notes, p.birth.at, p.photo, p.life[0].at, f.data.sources[act.id].page, f.data.sources[act.id].marks[0].text], ['Mine', place.id, face, place.id, page, 'Rosa']);
  assert.deepEqual([f.data.links[0].grade, f.data.pictures[0].people, f.data.said.es['Rosa baked.']], ['proven', [rosa.id], 'Rosa horneaba.']);
  // Twice changes nothing.
  const was = still(f.data); gather(f, from, new Map([['xx', page], ['yy', page], ['ff', face]]));
  assert.deepEqual(diff(was, f.data), []);
});

test('joining keeps the surer answer about a parent, whichever side it was on', () => {
  const f = new Family(folder()), told = f.addSource({ kind: 'memory', title: 'Bea', says: 'So it was', told_by: 'Bea' }).id, pairs = [['probable', 'proven', 'proven'], ['probable', 'family', 'family'], ['family', 'probable', 'family'], ['family', 'proven', 'proven'], ['lead', 'proven', 'lead']], from = { people: {}, links: [], sources: {} };
  const ids = pairs.map(([here, there], i) => {
    const [c, p] = ['Hijo', 'Padre'].map((n) => f.savePerson({ name: `${n} ${'ABCDE'[i]}prova` }).id);
    f.saveLink({ child: c, parent: p, grade: here, why: 'mine', sources: [told] });
    for (const [k, id] of [['c', c], ['p', p]]) from.people[k + i] = { id: k + i, name: f.data.people[id].name, sources: [] };
    from.links.push({ child: `c${i}`, parent: `p${i}`, grade: there === 'family' ? 'probable' : there, said: there, why: 'theirs', sources: [] });
    return [c, p];
  });
  gather(f, from, new Map());
  assert.deepEqual(ids.map(([c, p]) => sureOf(f.link(c, p))), pairs.map((x) => x[2]));
  assert.ok(ids.every(([c, p]) => f.link(c, p).sources.includes(told)));
});

test('the same tree in another language is recognised, and nothing it explains is lost', () => {
  const f = new Family(folder()), here = [1, 2].map(() => f.addPage(PNG)), came = [1, 2, 3, 4].map(() => f.addPage(PNG)), url = 'https://a.example/1', src = (x) => f.addSource({ kind: 'web', url, ...x }).id;
  const [a, b, c, odd] = [src({ title: 'Rosa la panadera, Death, Montefinto, 3 May 1905', says: 'E morta Rosa.' }), src({ title: 'Dos hermanos, Birth, Montefinto, 1 June 1881', says: 'Nati oggi, il resto manca.' }), src({ title: 'Otra, Marriage, 8 July 1870', says: 'Marriage, 8 July 1870' }), src({ title: 'Rosa la panadera, Death, Montefinto, 4 May 1905', says: 'Another day.' })];
  f.data.sources[a].page = here[0];
  const rosa = f.savePerson({ name: 'Rosa Prova', birth: { date: '1881', place: 'Montefinto, Italy' }, death: { date: '1905', place: 'Altrove, Italy' }, notes: 'Baker.' }).id;
  const says = ['Murió Rosa.\n\nOriginal:\nE morta Rosa.', 'Nacieron hoy…', 'Matrimonio, 8 de julio de 1870'], titles = ['Rosa la panadera, Defunción, Montefinto, 3 de mayo de 1905', 'Dos hermanos, Nacimiento, Montefinto, 1 de junio de 1881', 'Otra, Matrimonio, 8 de julio de 1870'];
  const from = { people: { p1: { id: 'p1', ref: 'I9', name: 'Rosa Prova', birth: { date: '1881', place: 'Montefinto, Italia', at: 'l1' }, death: { date: '1905', place: 'Montefinto, Italia', at: 'l1' }, notes: 'Baker. She sold bread.', sources: ['s1', 's2', 's3'] } }, links: [], sources: Object.fromEntries(titles.map((title, i) => [`s${i + 1}`, { id: `s${i + 1}`, kind: 'web', url, title, says: says[i] }])), places: { l1: { id: 'l1', name: 'Montefinto, Italia', at: [40, 15] } }, pictures: [{ file: 'x1', paper: 's1', people: [] }, { file: 'x2', paper: 's2', people: [] }, { file: 'x3', title: 'The oven', people: ['I9'] }], said: { en: { 'Montefinto, Italia': 'Montefinto, Italy', [says[1]]: 'Born today…' } } };
  gather(f, from, new Map(['x1', 'x2', 'x3', 'x4'].map((k, i) => [k, came[i]])));
  const s = f.data.sources, p = f.data.people[rosa], both = `${says[1]}\n\nNati oggi, il resto manca.`;
  assert.equal(Object.keys(s).length, 4, 'none is there twice');
  assert.deepEqual([a, b, c].map((x) => s[x].title), titles);
  assert.deepEqual([a, b, c, odd].map((x) => s[x].says), [says[0], both, says[2], 'Another day.']);
  assert.equal(f.data.said.en[both], 'Born today…\n\nNati oggi, il resto manca.');
  assert.deepEqual([p.birth.place, !!p.birth.at, p.death.place, p.death.at, p.notes, p.sources], ['Montefinto, Italia', true, 'Altrove, Italy', undefined, 'Baker. She sold bread.', [a, b, c]]);
  // What was here stays, what was missing comes in, and what nobody uses goes.
  assert.deepEqual([s[a].page, s[b].page, f.data.pictures[0].page], [here[0], came[1], came[2]]);
  assert.deepEqual([...here, ...came].map((x) => f.pages.has(x)), [true, true, false, true, true, false]);
});

test('an event of somebody who already has some comes along, unless it is the same one', () => {
  const f = new Family(folder()), rosa = f.savePerson({ name: 'Rosa Prova', birth: { date: '1881' } }), w = (what, date) => ({ what, date, sources: ['s1'] });
  rosa.life = [{ id: f.newId('e'), what: 'RESI', date: '1900' }, { id: f.newId('e'), what: 'Baker', date: '1910-02-03' }];
  const from = { people: { p1: { id: 'p1', name: 'Rosa Prova', birth: { date: '1881' }, sources: [], life: [w('Vivió', '1900-05'), w('Panadera', '1910'), w('Testigo', '1920-08-08'), { what: 'Sin fecha' }] } }, links: [], sources: { s1: { id: 's1', kind: 'web', title: 'Acta', says: 'Rosa' } } };
  for (let i = 0; i < 2; i++) gather(f, from, new Map());
  const { life } = f.data.people[rosa.id];
  assert.deepEqual(life.map((e) => [e.what, e.date]), [['RESI', '1900'], ['Baker', '1910-02-03'], ['Testigo', '1920-08-08']]);
  assert.equal(f.data.sources[life[2].sources[0]].title, 'Acta');
});

test('the town of somebody living comes along only when it was chosen', () => {
  const f = new Family(folder()), [a, b] = ['Ada Uno', 'Bo Due'].map((name) => f.savePerson({ name, living: true }).id), birth = { date: '1990-05-01', place: 'Montefinto', at: 'l1' };
  gather(f, { people: { p1: { id: 'p1', name: 'Ada Uno', living: true, birth: { ...birth, show: true, sort: 2 } }, p2: { id: 'p2', name: 'Bo Due', living: true, birth } }, links: [], sources: {}, places: { l1: { id: 'l1', name: 'Montefinto', at: [40, 15] } } }, new Map());
  assert.deepEqual(f.data.people[a].birth, { place: 'Montefinto', at: Object.keys(f.data.places)[0], show: true, sort: 2 });
  assert.equal(f.data.people[b].birth, undefined);
});

test('two people with the same name and no dates stay two', () => {
  const f = new Family(folder()), mine = f.savePerson({ name: 'Rosa Prova', death: { date: '1850' } }).id, was = f.savePerson({ name: 'Bo Serra', death: { date: '1850' } }).id, p = (id, name) => [id, { id, ref: `I${id}`, name, sources: [] }];
  gather(f, { people: Object.fromEntries([p('1', 'Rosa Prova'), p('2', 'Rosa Prova'), p('3', 'Bo Serra'), p('4', 'Ada Uno'), p('5', 'Ada Due')]), links: [{ child: '1', parent: '4', grade: 'probable', why: '', sources: [] }, { child: '2', parent: '5', grade: 'probable', why: '', sources: [] }], sources: {} }, new Map());
  assert.equal(Object.values(f.data.people).filter((x) => x.name === 'Rosa Prova').length, 3);
  assert.equal(f.data.links.filter((l) => l.child === mine).length, 0);
  assert.deepEqual([Object.values(f.data.people).filter((x) => x.name === 'Bo Serra').length, !!f.data.people[was]], [1, true]);
});

test('every tool says what it needs', () => {
  for (const t of TOOLS) { assert.match(t.name, /^[a-z_]+$/); assert.ok(t.description.length > 20 && t.annotations.title, t.name); for (const r of t.inputSchema.required ?? []) assert.ok(t.inputSchema.properties[r]?.description, `${t.name}.${r}`); }
  // Nothing an agent can call proves a parent, or takes the family's page away.
  assert.ok(!TOOLS.some((t) => /delete|share|^check$|prove$/.test(t.name)));
});

test('the download brings back what happened, where, and the stories', () => {
  const f = new Family(folder()), act = f.addSource({ kind: 'web', title: 'Act 12', says: 'Rosa, 1881', url: 'https://a.example' }).id, bea = f.addSource({ kind: 'memory', title: 'Bea', says: 'bread', told_by: 'Bea' }).id;
  const rosa = f.savePerson({ name: 'Rosa Prova', sex: 'F', birth: { date: '1881', place: 'Montefinto', sources: [act] } }).id, nico = f.savePerson({ name: 'Nicola Finto', sex: 'M', birth: { date: '1879' } }).id, luna = f.savePerson({ name: 'Luna Viva', living: true }).id;
  savePlace(f, { name: 'Montefinto', lat: -40.5, lon: 15.7 });
  saveEvent(f, { person: rosa, what: 'marriage', date: '1905', partner: nico, sources: [bea] });
  saveEvent(f, { person: rosa, what: 'Opened a bakery', date: '1910', text: 'With an oven\nof stone', sure: 'probable' });
  saveWords(f, { what: 'story', title: 'Bread', text: 'Rosa baked.', sources: [bea] }); saveWords(f, { what: 'story', title: 'About Luna Viva', text: 'x', sources: [bea] }); saveWords(f, { what: 'branch', title: 'The Provas', text: 'Many.', people: [rosa], places: [savePlace(f, { name: 'Portoprova', lat: 41, lon: 16 }).place.id] });
  translate(f, 'es', [{ from: 'Rosa baked.', to: 'Rosa horneaba.' }]);
  const ged = toGedcom(f.data), { data } = fromGedcom(Buffer.from(ged)), by = (n) => Object.values(data.people).find((p) => p.name === n), r = by('Rosa Prova');
  assert.doesNotMatch(ged, /Luna|Aunt|Bea/);
  assert.deepEqual([data.places[r.birth.at].at, data.sources[r.birth.sources[0]].title, r.life.map((e) => [e.what, e.date, e.text, e.sure])], [[-40.5, 15.7], 'Act 12', [['MARR', '1905', undefined, undefined], ['Opened a bakery', '1910', 'With an oven\nof stone', 'probable']]]);
  assert.deepEqual([by('Nicola Finto').life[0].with, data.stories.map((x) => x.title), data.branches[0].people.length, data.branches[0].places.map((l) => data.places[l].name), data.said.es['Rosa baked.']], [r.ref, ['Bread'], 1, ['Portoprova'], 'Rosa horneaba.']);
  assert.ok(luna);
});

test('correcting an event leaves the ones without a date where they were', () => {
  const f = new Family(folder()), p = f.savePerson({ name: 'Rosa Prova', birth: { date: '1881' } }), src = f.addSource({ kind: 'memory', title: 'Aunt Bea', says: 'It was so', told_by: 'Aunt Bea' });
  const first = saveEvent(f, { person: p.id, what: 'A notice in the paper', date: '1939', sources: [src.id] });
  saveEvent(f, { person: p.id, what: 'Moved to the coast', place: 'Portoprova', sources: [src.id] });
  saveEvent(f, { id: first.id, date: '1939', text: 'On page 3', sources: [src.id] });
  assert.deepEqual(f.data.people[p.id].life.map((e) => e.what), ['A notice in the paper', 'Moved to the coast']);
});

test('translations go in by key, and never lose a year', () => {
  const f = new Family(folder()), bea = f.addSource({ kind: 'memory', title: 'Bea', says: 'bread', told_by: 'Bea' }).id, story = saveWords(f, { what: 'story', title: 'Bread', text: 'Rosa baked in 1910.', sources: [bea] }), rosa = f.savePerson({ name: 'Rosa Prova', birth: { date: '1881' } }), here = new Map([['k', 'Rosa baked in 1910.'], ['b', 'Bread']]);
  assert.throws(() => translate(f, 'de', [{ key: 'k', to: 'Rosa buk 1901.' }], here), /says 1910/);
  assert.throws(() => translate(f, 'de', [{ key: 'gone', to: 'x' }], here), /no key|has the key gone/);
  assert.throws(() => translate(f, 'de', [{ key: 'k' }], here), /how .* is in German/);
  assert.throws(() => translate(f, 'xx', [{ key: 'k', to: 'x' }], here), /en, es, ru, pt, de/);
  translate(f, 'de', [{ key: 'k', to: 'Rosa buk 1910.' }, { key: 'b', same: true }], here);
  assert.deepEqual(f.data.said.de, { 'Rosa baked in 1910.': 'Rosa buk 1910.', Bread: 'Bread' });
  // It comes back from a file in the new languages too.
  assert.equal(fromGedcom(Buffer.from(`${toGedcom(f.data).replace(/0 TRLR\s*$/, '')}0 _SAID pt\n1 FROM Bread\n1 TO Pão\n0 TRLR`)).data.said?.pt?.Bread, 'Pão');
  translate(f, 'de', [{ from: 'Bread', to: '' }]);
  assert.ok(!('Bread' in f.data.said.de) && story.text === 'Rosa baked in 1910.' && rosa);
});

test('a branch says where its people went, and forgets a place that is taken away', () => {
  const f = new Family(folder()), rosa = f.savePerson({ name: 'Rosa Prova' }).id, [a, b] = ['Montefinto', 'Portoprova'].map((name, i) => savePlace(f, { name, lat: 40 + i, lon: 15 }).place.id);
  const x = saveWords(f, { what: 'branch', title: 'The Provas', text: 'Many.', people: [rosa], places: [a, b, a] }), now = () => f.data.branches[0].places;
  assert.deepEqual(now(), [a, b]);
  assert.throws(() => saveWords(f, { what: 'branch', id: x.id, places: ['l999'] }), /no place l999/);
  // Changing something else leaves them, and the family gets those pins too.
  saveWords(f, { what: 'branch', id: x.id, title: 'The Provas of Montefinto' });
  assert.deepEqual([now(), Object.keys(withoutLiving(f.data).places)], [[a, b], [a, b]]);
  remove(f, 'place', a);
  assert.deepEqual(now(), [b]);
  saveWords(f, { what: 'branch', id: x.id, places: [] });
  assert.equal(now(), undefined);
});
