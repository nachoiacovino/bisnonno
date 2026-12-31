import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { behind, check, spoil } from '../lib/check.js';
import { fromGedcom } from '../lib/import.js';

const file = (...lines) => fromGedcom(new TextEncoder().encode(['0 HEAD', '1 CHAR UTF-8', ...lines, '0 TRLR'].join('\n')), 'x.ged').data;
const person = (n, name, born, ...more) => [`0 @I${n}@ INDI`, `1 NAME ${name} /Prova/`, `1 SEX ${/a$/.test(name) ? 'F' : 'M'}`, ...(born ? ['1 BIRT', `2 DATE ${born}`] : []), ...more];
const family = (n, dad, mum, child, ...more) => [`0 @F${n}@ FAM`, `1 HUSB @I${dad}@`, ...(mum ? [`1 WIFE @I${mum}@`] : []), `1 CHIL @I${child}@`, ...more];
const named = (d, name) => Object.values(d.people).find((p) => p.name.startsWith(name)).id;

test('it tells a source about the parents from one that is only about the child, and from somebody else\'s tree', () => {
  const d = file(
    ...person(1, 'Marco', 1950), ...person(2, 'Luca', 1920, '2 SOUR @S1@'), ...person(3, 'Pietro', 1890, '2 SOUR @S2@'), ...person(4, 'Nino', 1860), ...person(5, 'Ugo', 1830),
    ...family(1, 2, 0, 1), ...family(2, 3, 0, 2), ...family(3, 4, 0, 3), ...family(4, 5, 0, 4, '1 SOUR @S1@'),
    '0 @S1@ SOUR', '1 TITL Register of births, Montefinto', '0 @S2@ SOUR', '1 TITL Public Member Trees',
  );
  assert.deepEqual(check(d).line.map((x) => [d.people[x.child].name.split(' ')[0], x.g, x.on, x.above]), [['Marco', 0, 'nothing', 4], ['Luca', 1, 'person', 3], ['Pietro', 2, 'tree', 2], ['Nino', 3, 'link', 1]]);
});

test('only the trees that programs name as such count as a tree', () => {
  const on = (title) => { const d = file(...person(1, 'Marco', 1950, `2 SOUR ${title}`), ...person(2, 'Luca', 1920), ...family(1, 2, 0, 1)); return behind(d.links[0], d); };
  for (const x of ['Public Member Trees', 'Ancestry Family Trees', 'OneWorldTree', '"FamilySearch Family Tree," database', 'Geni World Family Tree', 'WikiTree', 'Ancestral File', 'Web: Netherlands, GenealogieOnline Trees Index']) assert.equal(on(x), 'tree', x);
  for (const x of ['Family Tree Maker notes', 'Family tree in grandma\'s Bible', 'U.S. Census, 1900 (FamilySearch)', 'Genitori, atto 31', 'Death certificate']) assert.equal(on(x), 'person', x);
});

test('it starts from whoever the tree starts from, and only follows their own line', () => {
  const d = file(...person(1, 'Marco', 1950), ...person(2, 'Luca', 1920), ...person(3, 'Rosa', 1922), ...person(4, 'Pietro', 1890), ...family(1, 2, 3, 1), ...family(2, 4, 0, 2));
  assert.deepEqual(check(d).line.map((x) => [x.parents.length, x.above]), [[2, 3], [1, 1]]);
  assert.equal(check({ ...d, root: named(d, 'Luca') }).line.length, 1);
  assert.deepEqual(check({ ...d, root: null }).line, []);
  assert.deepEqual(check({ ...d, root: named(d, 'Pietro') }).line, []);
});

test('an ancestor by two sides counts once', () => {
  const d = file(...person(1, 'Marco', 1950), ...person(2, 'Luca', 1920), ...person(3, 'Rosa', 1922), ...person(4, 'Pietro', 1890), ...family(1, 2, 3, 1), ...family(2, 4, 0, 2), ...family(3, 4, 0, 3));
  assert.deepEqual(check(d).line.map((x) => x.above), [3, 1, 1]);
});

test('what can\'t be: parents the dates don\'t allow, two fathers, and a death before the birth', () => {
  const d = file(...person(1, 'Marco', 1950), ...person(2, 'Luca', 1945), ...person(3, 'Pietro', 1920), ...person(4, 'Nino', 1918), ...person(5, 'Ugo', 1900, '1 DEAT', '2 DATE 1880'), ...family(1, 2, 0, 1), ...family(2, 3, 0, 1), ...family(3, 4, 0, 1)), c = check(d, 2026);
  assert.deepEqual(c.impossible.map((x) => d.people[x.parent].name), ['Luca Prova']);
  assert.match(c.impossible[0].why, /would have been 5 years old/);
  assert.deepEqual(c.others.map((x) => x.child), [named(d, 'Marco')]);
  assert.deepEqual(c.dates, [{ id: named(d, 'Ugo'), why: 'The death is before the birth.' }]);
  // Somebody adopted isn't a mistake.
  const e = file(...person(1, 'Marco', 1950), ...person(2, 'Luca', 1920), ...family(1, 2, 0, 1), '2 _FREL Adopted');
  assert.deepEqual([check(e).impossible, check(e).others], [[], []]);
});

test('somebody\'s own doubt isn\'t a mistake, and a parent born later is said that way', () => {
  const d = file(...person(1, 'Marco', 1950), ...person(2, 'Luca', 1920), ...person(3, 'Pietro', 1990), ...family(1, 2, 0, 1), ...family(2, 3, 0, 1));
  assert.deepEqual(check(d).impossible.map((x) => x.why), ['It was in your file. Pietro Prova was born 40 years later.']);
  assert.deepEqual(check({ ...d, links: d.links.map((l) => ({ ...l, grade: 'lead', why: 'The names fit, and nothing else yet.' })) }).impossible.map((x) => d.people[x.parent].name), ['Pietro Prova']);
});

test('the invented family has nothing wrong, until the page that checks files takes some of it away', () => {
  const d = JSON.parse(readFileSync(new URL('../demo/family.json', import.meta.url), 'utf8')), before = JSON.stringify(d), good = check(d);
  for (const l of d.links) if (l.grade !== 'lead') l.said = l.grade;
  assert.deepEqual([good.impossible, good.others, good.dates], [[], [], []]);
  const bad = check(spoil(d));
  assert.deepEqual(bad.line.slice(0, 4).map((x) => x.on), ['link', 'nothing', 'tree', 'person']);
  assert.deepEqual(bad.dates.map((x) => x.why), ['They would have lived 130 years.']);
  for (const l of d.links) if (l.grade !== 'lead') l.said = JSON.parse(before).links.find((x) => x.child === l.child && x.parent === l.parent).said;
  assert.deepEqual(JSON.parse(JSON.stringify(d)), JSON.parse(before), 'the family itself stays as it was');
});
