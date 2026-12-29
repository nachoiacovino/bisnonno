import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Family, Refused, kindOf } from '../lib/family.js';
import { gedDate, toGedcom } from '../lib/gedcom.js';
import { fromGedcom } from '../lib/import.js';
import { inMemory, sureOf } from '../lib/proof.js';
import { place } from '../lib/fan.js';

const make = () => new Family(mkdtempSync(join(tmpdir(), 'bis-')));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const pair = (f) => {
  const c = f.savePerson({ name: 'Rosa Prova', sex: 'F', birth: { date: '1881-03-12', place: 'Montefinto' } }), p = f.savePerson({ name: 'Antonio Prova', sex: 'M', birth: { date: '1850' } });
  return { c: c.id, p: p.id, memory: f.addSource({ kind: 'memory', title: 'Aunt', says: 'Rosa was Antonio\'s', told_by: 'Aunt Bea' }).id };
};

test('saving a link never marks it as proven', () => {
  const f = make(), { c, p, memory } = pair(f);
  assert.throws(() => f.saveLink({ child: c, parent: p, grade: 'proven', why: 'x', sources: [memory] }), Refused);
  f.saveLink({ child: c, parent: p, grade: 'probable', why: 'told', sources: [memory] });
  assert.throws(() => f.check(c, p, true), /no document/);
  const page = f.addPage(PNG), rec = f.addSource({ kind: 'record', title: 'Birth', says: 'Rosa figlia di Antonio', page }).id;
  f.saveLink({ child: c, parent: p, grade: 'probable', why: 'record', sources: [rec] });
  f.check(c, p, true);
  assert.equal(f.link(c, p).grade, 'proven');
  assert.throws(() => f.removeLink({ child: c, parent: p, why: 'x' }), /Ask them/);
  assert.throws(() => f.saveLink({ child: c, parent: p, grade: 'lead', why: 'x' }), /already checked/);
});

test('the family knows: it counts without a document, and only the person takes back what they confirmed', () => {
  const f = make(), { c, p, memory } = pair(f), nobody = f.addSource({ kind: 'web', title: 'A page', says: 'It was so', url: 'https://a.example/1' }).id, sure = () => sureOf(f.link(c, p));
  assert.throws(() => f.saveLink({ child: c, parent: p, grade: 'family', why: 'x', sources: [nobody] }), /who said it/);
  // Through an agent, with somebody's word. It can put its own mistake right.
  f.saveLink({ child: c, parent: p, grade: 'family', why: 'told', sources: [memory] });
  assert.deepEqual([sure(), f.link(c, p).grade], ['family', 'probable']);
  assert.match(toGedcom(f.data), /_PROOF @P2@ family/);
  assert.equal(sureOf(fromGedcom(Buffer.from(toGedcom(f.data)), 'x.ged').data.links[0]), 'family');
  f.saveLink({ child: c, parent: p, grade: 'probable', why: 'not so sure', sources: [memory] });
  assert.equal(sure(), 'probable');
  // On the page, by the person.
  f.check(c, p, true, true);
  assert.equal(sure(), 'family');
  assert.throws(() => f.saveLink({ child: c, parent: p, grade: 'probable', why: 'x', sources: [memory] }), /already confirmed/);
  assert.throws(() => f.removeLink({ child: c, parent: p, why: 'x' }), /Ask them/);
  f.saveLink({ child: c, parent: p, grade: 'family', why: 'and somebody else says so', sources: [memory] });
  assert.ok(f.link(c, p).checked);
  f.check(c, p, false);
  assert.equal(sure(), 'probable');
  assert.deepEqual([inMemory({ birth: { date: '1910' }, death: { date: '1953' } }, 2026), inMemory({ birth: { date: '1755' } }, 2026), inMemory({ death: { date: '1885' } }, 2026), inMemory({}, 2026)], [true, false, false, true]);
});

test('impossible families are refused', () => {
  const f = make(), { c, p, memory } = pair(f), sources = [memory], link = (child, parent, grade = 'probable') => f.saveLink({ child, parent, grade, why: 'w', sources });
  link(c, p);
  assert.throws(() => link(p, c), /own ancestor/);
  assert.throws(() => link(c, c), /own ancestor/);
  const kid = f.savePerson({ name: 'Too Young', birth: { date: '1875' } }).id;
  assert.throws(() => link(c, kid), /6 years old/);
  const dead = f.savePerson({ name: 'Died Early', birth: { date: '1840' }, death: { date: '1870' } }).id;
  assert.throws(() => link(c, dead), /died in 1870, before the birth/);
  const other = f.savePerson({ name: 'Other Father', sex: 'M' }).id;
  assert.throws(() => link(c, other), /already there as the father/);
  link(c, other, 'lead');
  assert.throws(() => f.saveLink({ child: p, parent: other, grade: 'probable', why: 'w' }), /needs at least one source/);
  assert.throws(() => f.savePerson({ name: 'rosa PROVA', birth: { date: '1881' } }), /already exists/);
  assert.throws(() => f.savePerson({ id: '__proto__', name: 'x' }), /no person/);
});

test('a record has to be something somebody saw', () => {
  const f = make();
  assert.throws(() => f.addSource({ kind: 'record', title: 'Birth', says: 'x', url: 'https://a.example/1' }), /page you have seen/);
  assert.ok(f.addSource({ kind: 'record', title: 'Birth', says: 'x', url: 'https://a.example/1' }, new Set(['https://a.example/1'])).id);
  assert.throws(() => f.addSource({ kind: 'record', title: 'Birth', says: 'x', page: '../family.json' }), /no page/);
});

test('"none" needs a control', () => {
  const f = make(), row = { place: 'Montefinto', record: 'Births', years: '1880-1882', target: 'Rosa', read: 'index' };
  for (const result of ['none', 'None.', 'not found', 'No results']) assert.throws(() => f.logSearch({ ...row, result }), /control/);
  f.logSearch({ ...row, result: 'none', control: 'found Bianchi 1881' });
  assert.equal(f.seen('montefinto births').length, 1);
  assert.equal(f.seen('elsewhere').length, 0);
});

test('living people stay private', () => {
  const f = make();
  const me = f.savePerson({ name: 'Me Prova', living: true, birth: { date: '1990-01-02', place: 'Secret Town' }, notes: 'secret note' }), ma = f.savePerson({ name: 'Ma Prova', sex: 'F', birth: { date: '1950' }, death: { date: '2001' } });
  const s = f.addSource({ kind: 'memory', title: 'Me', says: 'Me Prova is her child', told_by: 'Me Prova' });
  f.saveLink({ child: me.id, parent: ma.id, grade: 'probable', why: 'Me Prova said so', sources: [s.id] });
  assert.doesNotMatch(JSON.stringify(f.brief().people), /Secret Town|secret note|1990/);
  const ged = toGedcom(f.data);
  assert.doesNotMatch(ged, /Me Prova|Secret Town|secret note|1990/);
  assert.match(ged, /1 NAME Living/);
});

test('the exported tree is well formed', () => {
  const f = make(), { c, p, memory } = pair(f);
  f.saveLink({ child: c, parent: p, grade: 'probable', why: `one\ntwo ${'x'.repeat(450)}`, sources: [memory] });
  const lead = f.savePerson({ name: 'Maybe Prova', sex: 'F' });
  f.saveLink({ child: c, parent: lead.id, grade: 'lead', why: 'maybe' });
  const rows = toGedcom(f.data).trimEnd().split('\n');
  let level = 0;
  for (const r of rows) { const m = /^(\d) (@\w+@ )?[A-Z_]+( .*)?$/.exec(r); assert.ok(m, r); assert.ok(m[1] <= level + 1, r); level = Number(m[1]); assert.ok(r.length < 256); }
  assert.match(rows.join('\n'), /2 DATE 12 MAR 1881/);
  assert.equal(rows.filter((r) => /^0 @F\d+@ FAM$/.test(r)).length, 1);
  assert.equal(rows.filter((r) => /WIFE/.test(r)).length, 0);
  for (const [a, b] of [['1881', '1881'], ['1881-03', 'MAR 1881'], ['about 1880', 'ABT 1880'], ['spring of 1880', 'INT 1880 (spring of 1880)']]) assert.equal(gedDate(a), b);
});

test('leads stay out of the drawing, and everybody has one seat', () => {
  const f = make(), { c, p, memory } = pair(f), ma = f.savePerson({ name: 'Ma', sex: 'F' }), maybe = f.savePerson({ name: 'Maybe', sex: 'M' });
  f.saveLink({ child: c, parent: ma.id, grade: 'probable', why: 'w', sources: [memory] });
  f.saveLink({ child: c, parent: p, grade: 'probable', why: 'w', sources: [memory] });
  f.saveLink({ child: p, parent: maybe.id, grade: 'lead', why: 'w' });
  const seats = place(f.data);
  assert.deepEqual(seats.filter((s) => s.g === 1).map((s) => [s.id, s.slot]).sort((a, b) => a[1] - b[1]), [[p, 0], [ma.id, 1]]);
  assert.ok(!seats.some((s) => s.id === maybe.id));
  assert.equal(new Set(seats.map((s) => `${s.g}/${s.slot}`)).size, seats.length);
});

test('files are recognised by what is inside', () => { assert.equal(kindOf(PNG), 'png'); assert.equal(kindOf(Buffer.from('<svg onload=alert(1)>')), null); assert.throws(() => make().addPage(Buffer.from('<html>')), Refused); });
