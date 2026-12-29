// Two people who are one, with invented families.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diff, still, undo } from '../lib/changes.js';
import { fromGedcom } from '../lib/import.js';
import { apart, doubles, merge, numbered } from '../lib/merge.js';
import { TOOLS, prepare } from '../lib/tools.js';
import { Tree } from '../lib/tree.js';

const now = new Date('2026-12-29'), tree = (text) => new Tree({ data: fromGedcom(Buffer.from(`0 HEAD\n1 CHAR UTF-8\n${text}\n0 TRLR`), 'x.ged', now).data });
const by = (t, name, n = 0) => Object.values(t.data.people).filter((p) => p.name === name)[n];
// Ada and her family are there twice, each time with something the other doesn't have.
const TWICE = `0 @A@ INDI
1 NAME Ada /Prova/
1 SEX F
1 BIRT
2 DATE ABT 1880
2 PLAC Montefinto
2 SOUR @S1@
1 NOTE Tall.
0 @B@ INDI
1 NAME Bo /Serra/
1 SEX M
1 BIRT
2 DATE 1875
1 DEAT Y
0 @C@ INDI
1 NAME Cam /Serra/
1 BIRT
2 DATE 1905
1 DEAT Y
0 @A2@ INDI
1 NAME Ada /Prova/
1 BIRT
2 DATE 3 MAY 1881
2 PLAC Montefinto, Italy
2 SOUR @S2@
1 DEAT
2 DATE 1950
1 OCCU Baker
2 DATE 1900
0 @B2@ INDI
1 NAME Bo /Serra/
1 SEX M
1 DEAT Y
0 @D@ INDI
1 NAME Dee /Serra/
1 BIRT
2 DATE 1908
1 DEAT Y
0 @M@ INDI
1 NAME Mia /Prova/
1 SEX F
1 DEAT Y
0 @F@ FAM
1 HUSB @B@
1 WIFE @A@
1 MARR
2 DATE 1900
1 CHIL @C@
0 @F2@ FAM
1 HUSB @B2@
1 WIFE @A2@
1 MARR
2 DATE 1900
2 PLAC Montefinto
1 CHIL @D@
0 @F3@ FAM
1 WIFE @M@
1 CHIL @A2@
0 @S1@ SOUR
1 TITL Census
0 @S2@ SOUR
1 TITL Birth of Ada`;

test('it sees who may be there twice, and forgets it when told they are two', () => {
  const t = tree(TWICE), names = () => doubles(t.data).map((x) => [t.data.people[x.a].name, x.why]);
  assert.deepEqual(names(), [['Ada Prova', 'partner'], ['Bo Serra', 'partner']]);
  apart(t, { a: by(t, 'Ada Prova').id, b: by(t, 'Ada Prova', 1).id });
  assert.deepEqual(names(), [['Bo Serra', 'partner']]);
  t.savePerson({ id: by(t, 'Ada Prova').id, notes: 'Taller.' });
  assert.equal(names().length, 1, 'editing somebody doesn\'t forget it');
});

test('one person with everything both had', () => {
  const t = tree(TWICE), [a, b, a2, b2] = [by(t, 'Ada Prova'), by(t, 'Bo Serra'), by(t, 'Ada Prova', 1), by(t, 'Bo Serra', 1)], title = (e) => (e.sources ?? []).map((s) => t.data.sources[s].title);
  a2.photo = 'g1.jpg'; t.data.root = a2.id; t.data.pictures = [{ id: 'm1', title: 'x', people: ['A2'] }];
  merge(t, { keep: a.id, drop: a2.id });
  const p = t.person(a.id);
  assert.deepEqual([p.birth.date, p.birth.place, title(p.birth), p.death.date, p.notes, p.photo, p.also, t.data.root], ['1881-05-03', 'Montefinto, Italy', ['Birth of Ada'], '1950', 'Tall.', 'g1.jpg', ['A2'], a.id], 'the exact date, with its own source and not the one of the rough date');
  assert.deepEqual(t.data.pictures[0].people, ['A']);
  assert.equal(numbered(t.data.people).get('A2').id, a.id, 'comments still find them');
  assert.deepEqual(p.life.map((e) => [e.what, e.with]), [['MARR', 'B'], ['OCCU', undefined], ['MARR', 'B2']].sort((x, y) => p.life.findIndex((e) => e.what === x[0] && e.with === x[1]) - p.life.findIndex((e) => e.what === y[0] && e.with === y[1])));
  assert.equal(t.data.links.find((l) => l.child === a.id).parent, by(t, 'Mia Prova').id);
  // Then the husband, and the wedding told twice becomes one, for both.
  merge(t, { keep: b.id, drop: b2.id });
  const weddings = (x) => t.person(x.id).life.filter((e) => e.what === 'MARR').map((e) => [e.date, e.with]);
  assert.deepEqual(t.person(b.id).with, ['A']);
  assert.equal(Object.keys(t.data.people).length, 5);
  for (const n of ['Cam Serra', 'Dee Serra']) assert.deepEqual(t.parents(by(t, n).id).map((l) => l.parent).sort(), [a.id, b.id].sort(), n);
  assert.ok(weddings(a).every(([d, w]) => d === '1900' && w === 'B') && weddings(b).every(([d, w]) => d === '1900' && w === 'A'));
  assert.doesNotMatch(JSON.stringify([...Object.values(t.data.people).map(({ also, ...x }) => x), t.data.links]), /"(A2|B2)"/, 'nothing points at who is gone');
});

test('what doesn\'t agree is shown, and nothing changes when they can\'t be the same', () => {
  const t = tree(TWICE.replace('ABT 1880', '7 JAN 1879').replace('1 NAME Ada /Prova/\n1 BIRT', '1 NAME Adelaide /Prova/\n1 BIRT')), a = by(t, 'Ada Prova'), b = by(t, 'Adelaide Prova');
  merge(t, { keep: a.id, drop: b.id });
  assert.deepEqual([t.person(a.id).birth.date, t.person(a.id).life.filter((e) => e.what === '_BIRT').map((e) => e.date), t.person(a.id).notes], ['1879-01-07', ['1881-05-03'], 'Also: Adelaide Prova.\nTall.']);
  const no = (x, y, why) => { const s = tree(TWICE), before = JSON.stringify(s.data), id = ([n, i]) => by(s, n, i).id; assert.throws(() => merge(s, { keep: id(x), drop: id(y) }), why); assert.equal(JSON.stringify(s.data), before); };
  no(['Ada Prova', 0], ['Bo Serra', 1], /a man and the other a woman/);
  no(['Mia Prova', 0], ['Ada Prova', 1], /ancestor/);
  no(['Dee Serra', 0], ['Dee Serra', 0], /two different/);
  no(['Cam Serra', 0], ['Bo Serra', 1], /can't be the same person/);
});

test('two fathers: the second one leaves the tree, unless the person proved both', () => {
  const two = `0 @A@ INDI\n1 NAME Ada /Prova/\n0 @B@ INDI\n1 NAME Ada /Prova/\n0 @X@ INDI\n1 NAME Xan /Prova/\n1 SEX M\n0 @Y@ INDI\n1 NAME Yul /Prova/\n1 SEX M\n0 @F@ FAM\n1 HUSB @X@\n1 CHIL @A@\n0 @G@ FAM\n1 HUSB @Y@\n1 CHIL @B@`, t = tree(two), [a, b] = [by(t, 'Ada Prova'), by(t, 'Ada Prova', 1)];
  merge(t, { keep: a.id, drop: b.id });
  assert.deepEqual(t.parents(a.id).map((l) => l.grade), ['probable', 'lead']);
  assert.match(t.parents(a.id)[1].why, /Xan Prova is already there as the father/);
  const u = tree(two); for (const l of u.data.links) l.grade = 'proven';
  assert.throws(() => merge(u, { keep: by(u, 'Ada Prova').id, drop: by(u, 'Ada Prova', 1).id }), /proved both/);
});

test('it can be undone', () => {
  const t = tree(TWICE), before = structuredClone(t.data), was = still(t.data);
  merge(t, { keep: by(t, 'Ada Prova').id, drop: by(t, 'Ada Prova', 1).id });
  undo(t, JSON.parse(JSON.stringify(diff(was, t.data))));
  const sorted = (d) => [d.people, [...d.links].sort((x, y) => `${x.child}${x.parent}`.localeCompare(`${y.child}${y.parent}`)), d.root].map((x) => JSON.parse(JSON.stringify(x)));
  assert.deepEqual(sorted(t.data), sorted(before));
});

test('an agent has to have read both, and leaves the living to the person', async () => {
  const t = tree(`${TWICE}\n0 @L@ INDI\n1 NAME Lua /Prova/\n1 BIRT\n2 DATE 1990\n0 @L2@ INDI\n1 NAME Lua /Prova/\n1 BIRT\n2 DATE 1990`), use = async (name, args) => { const x = prepare(name, args, ['write']); return x.work(t, x.args, { by: 'Test', can: ['write'] }); };
  const list = JSON.parse((await use('list', { what: 'duplicates' })).split('\n').slice(1).join('\n')).duplicates;
  assert.deepEqual(list.map((x) => x.a.name), ['Ada Prova', 'Bo Serra'], 'Lua is alive');
  const [{ a, b }] = list, args = { keep: a.id, drop: b.id, rev: a.rev, drop_rev: b.rev, why: 'Same husband and same wedding' };
  await assert.rejects(use('merge_people', { ...args, drop_rev: 'old' }), /Somebody changed/);
  await assert.rejects(use('merge_people', { ...args, why: ' ' }), /Say why/);
  assert.match(await use('merge_people', args), /is now part of p/);
  const l = [by(t, 'Lua Prova'), by(t, 'Lua Prova', 1)];
  await assert.rejects(use('merge_people', { ...args, keep: l[0].id, drop: l[1].id }), /living/);
  assert.ok(TOOLS.find((x) => x.name === 'not_duplicates'));
});

test('a rough date isn\'t made exact by an entry with no source for it', async () => {
  const one = (id, date, more = '') => `0 @${id}@ INDI\n1 NAME Ada /Prova/\n1 SEX F\n1 BIRT\n2 DATE ${date}\n${more}1 DEAT\n2 DATE 1950\n`, parents = '0 @X@ INDI\n1 NAME Xan /Prova/\n1 SEX M\n1 DEAT Y\n0 @F@ FAM\n1 HUSB @X@\n1 CHIL @A@\n1 CHIL @B@\n0 @S1@ SOUR\n1 TITL A book';
  const join = async (first, second) => {
    const t = tree(`${one('A', ...first)}${one('B', ...second)}${parents}`), use = async (name, args) => { const x = prepare(name, args, ['write']); return x.work(t, x.args, { by: 'Test', can: ['write'] }); };
    const [a, b] = [by(t, 'Ada Prova'), by(t, 'Ada Prova', 1)], rev = async (p) => JSON.parse((await use('show_person', { id: p.id })).split('\n').slice(1).join('\n')).person.rev;
    const said = await use('merge_people', { keep: a.id, drop: b.id, why: 'The same father and death', rev: await rev(a), drop_rev: await rev(b) });
    return [t.person(a.id).birth.date, said];
  };
  const [kept, said] = await join(['ABT 1880'], ['1880']);
  assert.equal(kept, 'about 1880');
  assert.match(said, /The birth stays "about 1880": the other one said "1880" and no source for it\.$/);
  assert.doesNotMatch(said, /is a lead now/, 'they had the same father');
  const [exact, plainly] = await join(['ABT 1880'], ['3 MAY 1880', '2 SOUR @S1@\n']);
  assert.equal(exact, '1880-05-03');
  assert.match(plainly, /is now part of p\d+\. rev \S+$/);
});
