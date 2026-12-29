import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromGedcom } from '../lib/import.js';
import { howMuch, inTongue, onlySaid, toSay } from '../lib/said.js';
import { timeline, together } from '../lib/time.js';

const file = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Pia /Prova/
1 SEX F
1 BIRT
2 DATE 3 MAY 1870
2 PLAC Montefinto
1 DEAT Y
1 NOTE Era alta
1 NOTE Cosía
1 FAMS @F1@
1 EVEN
2 TYPE Bautizaron a un hijo
2 DATE DEC 1899
0 @I2@ INDI
1 NAME Nino /Prova/
1 SEX M
1 DEAT Y
1 FAMS @F1@
1 EVEN
2 TYPE Bautizaron a un hijo
2 DATE DEC 1899
0 @F1@ FAM
1 HUSB @I2@
1 WIFE @I1@
1 MARR
2 DATE 1895
0 @S1@ SOUR
1 TITL Nacimiento de Pia
1 TEXT Dice Pia
1 OBJE
2 FILE scans/pia.webp
2 _MARK 0.1 0.2 0.5 0.05 Pia, hija de Nino
2 _MARK nothing here
0 @I3@ INDI
1 NAME Ugo /Prova/
1 DEAT Y
1 SOUR @S1@
0 _SEARCH
1 TITL Montefinto
1 TEXT Nacimientos: 1868–1872
0 _SAID en
1 FROM Era alta
1 TO She was tall
0 _SAID en
1 FROM Pia, hija de Nino
1 TO Pia, daughter of Nino
0 _SAID en
1 FROM Un secreto de alguien vivo
1 TO A secret of somebody alive
0 TRLR`, { data, pictures } = fromGedcom(new TextEncoder().encode(file));
data.pictures = pictures;

test('marks say where each thing is on the page', () => {
  assert.deepEqual(pictures[0].marks, [{ at: [0.1, 0.2, 0.5, 0.05], text: 'Pia, hija de Nino' }]);
  assert.deepEqual(data.searched, [{ title: 'Montefinto', text: 'Nacimientos: 1868–1872' }]);
});

test('a tree speaks the language of whoever reads it, and keeps the original', () => {
  const en = inTongue(data, 'en'), pia = (d) => Object.values(d.people)[0];
  assert.equal(pia(en).notes, 'She was tall\nCosía', 'line by line, and what has no translation stays');
  assert.equal(en.pictures[0].marks[0].text, 'Pia, daughter of Nino');
  assert.equal(pia(data).notes, 'Era alta\nCosía');
  assert.equal(inTongue(data, 'ru'), data);
});

test('no translation is left behind of something that was taken out', () => {
  assert.deepEqual(Object.keys(onlySaid(data).said.en).sort(), ['Era alta', 'Pia, hija de Nino']);
});

test('the family can say what came first without saying when', () => {
  const [pia, nino, ugo] = Object.values(data.people), one = (person, event) => ({ person, event });
  const all = together(data, [one(nino, { what: 'DEAT', date: '2010', sort: 2 }), one(ugo, { what: 'BIRT', sort: 3 }), one(pia, { what: 'BIRT', sort: 1 })]);
  assert.deepEqual(all.map((x) => x.people[0]), [pia, nino, ugo]);
});

test('what happened to two people is one thing', () => {
  const all = timeline(data), said = all.map((x) => [x.event.what, x.people.length]);
  assert.deepEqual(said, [['BIRT', 1], ['MARR', 2], ['Bautizaron a un hijo', 2]]);
  const [pia, nino] = Object.values(data.people);
  assert.equal(together(data, [{ person: pia, event: { what: 'BIRT', date: '1870' } }, { person: nino, event: { what: 'BIRT', date: '1870' } }]).length, 2, 'two births the same day are two births');
});

test('what is left to translate is what somebody wrote, and nothing the page says by itself', () => {
  const tree = {
    title: 'The Provas', root: 'p1', sources: { s1: { id: 's1', kind: 'file', title: 'tree.ged', says: 'Imported on 2026-12-28. Nobody has checked it here.' }, s2: { id: 's2', kind: 'memory', title: 'Aunt Bea', says: 'She baked', told_by: 'Bea, her niece' } },
    people: {
      p1: { id: 'p1', name: 'Luna Viva', living: true, notes: 'A secret', sources: [] },
      p2: { id: 'p2', name: 'Rosa Prova', notes: 'Also: Rosina.\nWork: baker.', birth: { date: 'about 1880', place: 'Montefinto' }, death: { date: 'one Easter' }, life: [{ what: 'MARR', date: '1905' }, { what: 'Opened a bakery', date: '1910', text: '1910' }], sources: [] },
      p3: { id: 'p3', name: 'Ugo Prova', sources: [] },
    },
    links: [{ child: 'p1', parent: 'p2', grade: 'probable', why: 'Nobody reads this', sources: [] }, { child: 'p2', parent: 'p3', grade: 'lead', why: 'The same surname', sources: [] }, { child: 'p3', parent: 'p2', grade: 'lead', why: 'It was in your file. The death is before the birth.', sources: [] }],
    stories: [{ title: 'Bread', text: 'Rosa baked in 1910.' }], said: { de: { Bread: 'Brot', 'She baked': 'Sie buk' } },
  };
  const list = toSay(tree);
  assert.deepEqual(list.map((x) => x.from).sort(), ['Aunt Bea', 'Bea, her niece', 'Bread', 'Montefinto', 'Opened a bakery', 'Rosa baked in 1910.', 'She baked', 'The Provas', 'The same surname', 'Work: baker.', 'one Easter']);
  assert.deepEqual([howMuch(list, 'de'), howMuch(list, 'pt')], [{ ready: 2, of: 11 }, { ready: 0, of: 11 }]);
  assert.deepEqual(list.find((x) => x.from === 'The same surname').of, 'Ugo Prova > Rosa Prova');
  // Once everything on the list is done, nothing of the original is left on the page.
  const full = { ...tree, said: { de: Object.fromEntries(list.map((x) => [x.from, `DE ${x.from}`])) } }, de = inTongue(full, 'de');
  assert.equal(howMuch(toSay(full), 'de').ready, 11);
  assert.deepEqual([de.title, de.people.p2.notes, de.people.p2.death.date, de.people.p2.birth.date, de.people.p2.life[0].what, de.links[1].why, de.sources.s2.told_by], ['DE The Provas', 'Also: Rosina.\nDE Work: baker.', 'DE one Easter', 'about 1880', 'MARR', 'DE The same surname', 'DE Bea, her niece']);
});
