import assert from 'node:assert/strict';
import { test } from 'node:test';
import { place } from '../lib/fan.js';
import { fromGedcom } from '../lib/import.js';
import { csv, sheets, xlsx } from '../lib/sheet.js';

const GED = `0 HEAD
1 SOUR Gramps
1 CHAR UTF-8
0 @A@ INDI
1 NAME Ada /Prova/
1 SEX F
1 BIRT
2 DATE ABT 1880
2 PLAC Montefinto, "Nowhere"
1 DEAT
2 DATE 3 MAR 1950
1 OCCU Baker
1 FAMC @F@
0 @B@ INDI
1 NAME =Bea <&> /Finta/
1 SEX F
1 CHR
2 DATE 1855
1 DEAT
1 FAMS @F@
0 @C@ INDI
1 NAME Carlo /Prova/
1 SEX M
1 DEAT
1 FAMS @F@
0 @F@ FAM
1 HUSB @C@
1 WIFE @B@
1 CHIL @A@
1 MARR
2 DATE 1878
0 TRLR
`;
const { data } = fromGedcom(Buffer.from(GED), 'x.ged', new Date('2026-12-29'));

test('a tree as a table: everybody on a row, with their family, and years as numbers', () => {
  const [people, events] = sheets(data, 'en'), at = (name) => Object.fromEntries(people.rows[0].map((h, i) => [h, people.rows.find((r) => r[1] === name)[i]]));
  const ada = at('Ada Prova'), bea = at('=Bea <&> Finta');
  assert.deepEqual([ada.Born, ada['Year born'], ada.Died, ada['Year died'], ada.Parent, ada['Other parent']], ['about 1880', 1880, 'March 3, 1950', 1950, 'Carlo Prova', '=Bea <&> Finta']);
  assert.match(bea.Born, /1855/); assert.notEqual(bea.Born, '1855', 'a baptism is not a birth');
  assert.deepEqual([bea['Married or with'], bea.Children], ['Carlo Prova', 'Ada Prova']);
  assert.match(ada.Notes, /Baker/);
  assert.ok(events.rows.some((r) => r[1] === 'Carlo Prova' && r[4] === 1878 && r[6] === '=Bea <&> Finta'));
  // Every row has as many boxes as the first one, and the same number of columns in each language.
  for (const lang of ['en', 'es', 'ru']) for (const s of sheets(data, lang)) { assert.ok(s.rows.every((r) => r.length === s.rows[0].length)); assert.equal(new Set(s.rows[0]).size, s.rows[0].length, `${lang}: two columns with the same name`); }
});

test('what somebody wrote in a tree never runs as a formula, and strange letters don\'t break the file', () => {
  const bad = structuredClone(data); bad.people[Object.keys(bad.people)[0]].notes = `a\u0000b${'x'.repeat(40_000)}`;
  const parts = xlsx(sheets(bad, 'en')), file = Buffer.concat(parts.map((p) => Buffer.from(p))), whole = file.toString('utf8'), sheet = whole.slice(whole.indexOf('<sheetData>'), whole.indexOf('</sheetData>'));
  assert.doesNotMatch(sheet, /<f>|\u0000/);
  assert.match(sheet, /=Bea &lt;&amp;&gt; Finta/);
  assert.ok(Math.max(...[...sheet.matchAll(/<t [^>]*>([^<]*)/g)].map((m) => m[1].length)) <= 32_767);
  const text = csv(sheets(data, 'en')[0]);
  assert.match(text, /^\ufeffNumber,Name/);
  assert.match(text, /,'=Bea <&> Finta,/);
  assert.match(text, /"Montefinto, ""Nowhere"""/);
});

test('fewer generations leave the rest out, and don\'t say that somebody is missing', () => {
  assert.equal(place(data, 1).filter((s) => s.id).length, 3);
  assert.deepEqual(place(data, 0).map((s) => s.g), [0]);
});
