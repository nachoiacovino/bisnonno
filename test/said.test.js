import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromGedcom } from '../lib/import.js';
import { inTongue, onlySaid } from '../lib/said.js';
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
