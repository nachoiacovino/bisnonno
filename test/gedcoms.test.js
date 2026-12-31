// What real files from other programs taught us, with invented families. One planted mistake in each.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pagesIn, toGedcom } from '../lib/gedcom.js';
import { decode, fromGedcom, plainDate, readTree, readWithPictures } from '../lib/import.js';
import { zip } from '../lib/zip.js';
import { misfit, range, year, yearText } from '../lib/years.js';
import { hasRelatives, partners, relatives } from '../lib/kin.js';
import { plain, reason, when } from '../lib/plain.js';
import { withoutLiving } from '../lib/vault.js';

const now = new Date('2026-12-29'), LANGS = ['es', 'ru'];
const read = (text) => fromGedcom(Buffer.from(`0 HEAD\n1 CHAR UTF-8\n${text}\n0 TRLR`), 'x.ged', now);
const by = (d, name) => Object.values(d.people).find((p) => p.name === name);
/** person('A', 'Ada', 'F', 'BIRT 1880', 'DEAT 1950') */
const person = (id, name, sex, ...events) => [`0 @${id}@ INDI`, `1 NAME ${name} /Prova/`, ...(sex ? [`1 SEX ${sex}`] : []), ...events.flatMap((e) => { const [, tag, date] = /^(\w+) ?(.*)$/.exec(e); return date ? [`1 ${tag}`, `2 DATE ${date}`] : [`1 ${tag} Y`]; })].join('\n');
const family = (id, dad, mum, kids, ...more) => [`0 @${id}@ FAM`, dad && `1 HUSB @${dad}@`, mum && `1 WIFE @${mum}@`, ...kids.map((k) => `1 CHIL @${k}@`), ...more].filter(Boolean).join('\n');
/** The grade of the only link, and why. */
const link = (parent, sex, child, how = '') => { const { data, report } = read([person('P', 'Pat', sex, ...parent), person('C', 'Cam', 'F', ...child), family('F', sex === 'F' ? null : 'P', sex === 'F' ? 'P' : null, ['C'], ...(how ? [how] : []))].join('\n')), [l] = data.links; return { ...l, report }; };

test('every impossible link is caught, and says why', () => {
  for (const [parent, sex, child, why] of [
    [['BIRT 1870'], 'M', ['BIRT 1875'], /5 years old/], [['BIRT 1900'], 'F', ['BIRT 1880'], /was born 20 years later/],
    [['BIRT 1800'], 'F', ['BIRT 1875'], /75 years old/], [['BIRT 1770'], 'M', ['BIRT 1880'], /110 years old/],
    [['DEAT 1870'], 'M', ['BIRT 1875'], /died in 1870/], [['DEAT 1870'], 'F', ['BIRT 1871'], /died in 1870/],
    [['BIRT AFT 1870'], 'M', ['BIRT BEF 1875'], /years old/], [['BIRT 100 B.C.'], 'M', ['BIRT 1500'], /1600 years old/],
  ]) { const l = link(parent, sex, child); assert.equal(l.grade, 'lead', `${parent} ${child}`); assert.match(l.why, why); assert.equal(l.report.oddCount, 1); for (const k of LANGS) assert.notEqual(reason(l.why, k), reason(l.why, 'en'), k); }
});

test('no false alarms from dates that are only rough', () => {
  for (const [parent, sex, child] of [
    [['BIRT BEF 1870'], 'M', ['BIRT 1875']], [['DEAT AFT 1870'], 'F', ['BIRT 1880']], [['BIRT ABT 1865'], 'F', ['BIRT ABT 1874']], [['BIRT 1850'], 'M', ['BIRT AFT 1855']],
    [['BIRT BET 1850 AND 1870'], 'M', ['BIRT 1878']], [['DEAT 1870'], 'M', ['BIRT 1871']], [['DEAT 1870'], 'F', ['BAPM 1880']], [['BIRT 60 B.C.'], 'M', ['BIRT 30 B.C.']], [['BIRT 1850'], 'F', ['BIRT 1909']],
  ]) assert.equal(link(parent, sex, child).grade, 'probable', `${parent} ${child}`);
});

test('dates that cannot be right about one person', () => {
  for (const [events, why] of [[['BIRT 1880', 'DEAT 1870'], 'The death is before the birth.'], [['BIRT 1800', 'DEAT 1925'], 'They would have lived 125 years.'], [['BIRT 1880', 'DEAT 2090'], 'A date is in the future.']]) {
    const { report } = read(person('A', 'Ada', 'F', ...events));
    assert.ok(report.doubts.some((x) => x.why === why), why);
    for (const k of LANGS) assert.notEqual(plain(why, k), why);
  }
  const wed = (birth, death, date) => read([person('A', 'Ada', 'F', `BIRT ${birth}`, `DEAT ${death}`), person('B', 'Bo', 'M', 'DEAT'), family('F', 'B', 'A', [], '1 MARR', `2 DATE ${date}`)].join('\n')).report.doubts.map((x) => x.why);
  assert.deepEqual(wed(1880, 1950, 1875), ['There is a wedding before the age of 12.']);
  assert.deepEqual(wed(1880, 1950, 1960), ['There is a wedding after the death.']);
  assert.deepEqual(wed('ABT 1880', 'BEF 1950', 1900), []);
  assert.equal(read(person('A', 'Ada', 'F', 'BIRT BEF 1880', 'DEAT AFT 1870')).report.doubtCount, 0);
  const late = (y) => read([person('A', 'Ada', 'F', `BAPM ${y}`, 'DEAT'), person('M', 'Mia', 'F', 'BIRT 1840', 'BURI 1870'), family('F', null, 'M', ['A'])].join('\n'));
  assert.deepEqual([late(1871).report.doubtCount, late(1880).report.doubts[0].why, late(1880).data.links[0].grade], [0, 'The baptism doesn\'t fit with the dates of Mia Prova.', 'probable']);
});

test('people who are there twice are pointed out, and cousins with the same name are not', () => {
  assert.deepEqual(read([person('A', 'Ada', 'F', 'BIRT 3 MAY 1880'), person('B', 'ADA', 'F', 'BIRT 1880'), person('C', 'Ada', 'F', 'BIRT 1910')].join('\n')).report.twins, [{ id: 'p2', name: 'Ada Prova', born: '1880-05-03' }]);
  assert.equal(read([person('A', 'Ada', 'F', 'BIRT 3 MAY 1880'), person('B', 'Ada', 'F', 'BIRT 9 SEP 1880')].join('\n')).report.twinCount, 0);
});

test('two sets of parents, and each parent by their own kind of link', () => {
  const two = read([person('C', 'Cam'), person('X', 'Xan', 'M'), person('Y', 'Yul', 'M'), family('F', 'X', null, ['C']), family('G', 'Y', null, ['C'])].join('\n')).data;
  assert.deepEqual(two.links.map((l) => l.grade), ['probable', 'lead']);
  const step = read([person('C', 'Cam'), person('X', 'Xan', 'M'), person('Y', 'Yas', 'F'), '0 @F@ FAM', '1 HUSB @X@', '1 WIFE @Y@', '1 CHIL @C@', '2 _FREL Natural', '2 _MREL Step'].join('\n')).data;
  assert.deepEqual(step.links.map((l) => l.grade), ['probable', 'lead']);
  assert.equal(reason(step.links[1].why, 'en'), 'Not by birth: step.');
  // Two mothers of the same family are both there.
  const mums = read([person('C', 'Cam'), person('X', 'Xia', 'F'), person('Y', 'Yas', 'F'), family('F', 'X', 'Y', ['C'])].join('\n')).data;
  assert.deepEqual([mums.links.map((l) => l.grade), by(mums, 'Xia Prova').sex], [['probable', 'probable'], 'F']);
  const no = read([`${person('C', 'Cam')}\n1 FAMC @F@\n2 STAT DISPROVEN`, person('X', 'Xan', 'M'), family('F', 'X', null, ['C'])].join('\n')).data;
  assert.deepEqual([no.links[0].grade, reason(no.links[0].why, 'en')], ['lead', 'The file says this was disproven.']);
});

test('a parent is backed only by what is cited for that child', () => {
  const { data: d, report } = read([person('A', 'Ada'), person('B', 'Bea'), person('X', 'Xan', 'M'), '0 @F@ FAM', '1 HUSB @X@', '1 MARR', '2 DATE 1870', '2 SOUR @S1@', '1 CHIL @A@', '2 SOUR @S2@', '1 CHIL @B@', '0 @S1@ SOUR', '1 TITL Wedding of Xan', '0 @S2@ SOUR', '1 TITL Birth of Ada'].join('\n'));
  const titles = (n) => d.links.find((l) => l.child === by(d, n).id).sources.map((s) => d.sources[s].title).slice(1);
  assert.deepEqual([titles('Ada Prova'), titles('Bea Prova')], [['Birth of Ada'], []]);
  assert.deepEqual([report.solid, report.bare], [2, 1]);
  assert.ok(d.links.every((l) => l.grade !== 'proven'), 'what is imported is never proven');
  assert.ok(by(d, 'Xan Prova').sources.some((s) => d.sources[s].title === 'Wedding of Xan'));
});

test('a baptism is not a birth', () => {
  const { data: d } = read(person('A', 'Ada', 'F', 'BAPM 3 MAY 1880', 'BURI 1950'));
  assert.deepEqual([by(d, 'Ada Prova').birth, by(d, 'Ada Prova').death], [{ date: '1880-05-03', place: undefined, what: 'BAPM' }, { date: '1950', place: undefined, what: 'BURI' }]);
  assert.match(toGedcom(d), /1 BAPM\n2 DATE 3 MAY 1880\n1 BURI\n2 DATE 1950/);
  // The first birth can be empty, and two that disagree are both told.
  const two = by(read(`${person('A', 'Ada')}\n1 BIRT\n1 BIRT\n2 DATE 1880\n1 BIRT\n2 DATE 1882\n1 DEAT Y`).data, 'Ada Prova');
  assert.deepEqual([two.birth.date, two.life.map((e) => [e.what, e.date])], ['1880', [['_BIRT', '1882']]]);
});

test('who may be alive, when nobody wrote it', () => {
  const alive = (rows) => { const { data: d } = read(rows.join('\n')); return (n) => { const p = by(d, `${n} Prova`); return p.living ? (p.maybe ? 'maybe' : 'yes') : 'no'; }; };
  const a = alive([person('G', 'Gil', 'M', 'BIRT 1870', 'DEAT'), person('P', 'Pia', 'F'), person('C', 'Cam', 'M'), person('O', 'Old', 'M', 'CENS 1850'), person('N', 'Nia', 'F', 'BIRT 1990'), family('F', 'G', null, ['P']), family('H', null, 'P', ['C'])]);
  // A daughter of somebody born in 1870 could have been born in 1920.
  assert.deepEqual(['Gil', 'Pia', 'Cam', 'Old', 'Nia'].map(a), ['no', 'maybe', 'maybe', 'no', 'yes']);
  const w = alive([person('A', 'Ada', 'F'), person('B', 'Bo', 'M'), family('F', 'B', 'A', [], '1 MARR', '2 DATE 1938')]);
  assert.deepEqual(['Ada', 'Bo'].map(w), ['maybe', 'maybe'], 'married in 1938 at twenty');
  // The year of another calendar, and years before Christ, aren't the future.
  assert.deepEqual([alive([person('H', 'Hye', 'M', 'BIRT @#DHEBREW@ 5600')])('Hye'), alive([person('Z', 'Zed', 'M', 'BIRT 2122 BC')])('Zed')], ['no', 'no']);
  assert.equal(alive([`${person('Q', 'Quy', 'F', 'BIRT 1850')}\n1 RESN privacy`])('Quy'), 'maybe', 'the file asks for privacy');
  assert.equal(alive([`${person('N', 'Neo', 'M', 'BIRT 1990')}\n1 DEAT N`])('Neo'), 'yes');
});

test('nothing about somebody who may be alive goes out with a shared tree', () => {
  const { data } = read([`${person('A', 'Ada', 'F')}\n1 NOTE a secret note\n1 OCCU secret work\n2 DATE 1990\n1 RESI\n2 ADDR 1 Secret Street`, person('B', 'Bo', 'M', 'BIRT 1900', 'DEAT 1980'), family('F', 'B', 'A', [], '1 MARR', '2 PLAC Secret Chapel', '1 DIV', '2 DATE 1971', '1 NOTE a secret of both')].join('\n')), out = JSON.stringify(withoutLiving(data));
  assert.ok(by(data, 'Ada Prova').life.length > 2);
  assert.doesNotMatch(out, /secret|1971/i);
  assert.match(out, /"maybe":true/);
  const priv = read(`${person('A', 'Ada', 'F', 'BIRT 1850', 'DEAT 1900')}\n1 EVEN\n2 TYPE Illness\n2 DATE 1890\n2 _PRIV Y`).data;
  assert.equal(by(priv, 'Ada Prova').life, undefined, 'a private fact stays in the file');
});

test('other calendars become ours, with what the paper says next to it', () => {
  for (const [a, b] of [['@#DFRENCH R@ 18 BRUM 8', '1799-11-09 (18 BRUM 8, French calendar)'], ['@#DHEBREW@ 5 IYR 5708', '1948-05-14 (5 IYR 5708, Hebrew calendar)'], ['HEBREW 14 ADS 5784', '2024-03-24 (14 ADS 5784, Hebrew calendar)'], ['@#DHEBREW@ 5750', 'between 1989 and 1990 (5750, Hebrew calendar)'], ['44 B.C.', '44 BC'], ['31 FEB 1900', '31 FEB 1900'], ['29 FEB 1904', '1904-02-29'], ['INT 1880 (in the harvest)', '1880 (in the harvest)'], ['BETWEEN 1880 AND 1882', 'between 1880 and 1882']]) assert.equal(plainDate(a), b, a);
  assert.equal(when('1799-11-09 (18 BRUM 8, French calendar)', 'es'), '9 de noviembre de 1799 (18 BRUM 8, calendario republicano francés)');
  assert.equal(when('44 BC', 'ru'), '44 до н. э.');
  assert.equal(when('1880 (in the harvest)', 'en'), '1880 (in the harvest)');
  assert.deepEqual([year('44 BC'), yearText('44 BC'), range('1699/00'), range('before 1850')], [-44, '44 BC', [1699, 1700], [-Infinity, 1850]]);
  // Trees made before this keep working.
  assert.deepEqual([range('5 IYR 5708 (hebrew calendar)'), range('1700-02-05 (julian calendar)')], [[1947, 1948], [1700, 1700]]);
  assert.equal(misfit({ birth: { date: '1900' } }, { name: 'X', birth: { date: '12 VEND 3 (french r calendar)' } }), 'X would have been 105 years old.');
});

test('dates as each country writes them, and as they were when they can be read in two ways', () => {
  for (const [a, b] of [['3 de mayo de 1880', '1880-05-03'], ['5. Mai 1880', '1880-05-05'], ['le 1er août 1880', '1880-08-01'], ['12 марта 1881 г.', '1881-03-12'], ['15 MAART 1812', '1812-03-15'], ['10 lipca 1880', '1880-07-10'], ['März 1881', '1881-03'], ['March 12, 1881', '1881-03-12'], ['12.03.1881', '1881-03-12'], ['25/12/1881', '1881-12-25'], ['12/25/1881', '1881-12-25'], ['12/03/1881', '12/03/1881'], ['15 listopad 1880', '15 listopad 1880'], ['31 FEB 1900', '31 FEB 1900'], ['INFANT', 'INFANT'],
    ['um 1850', 'about 1850'], ['antes de mayo de 1850', 'before 1850-05'], ['после 1850', 'after 1850'], ['zwischen 1850 und 1860', 'between 1850 and 1860'], ['de 1850 a 1860', 'from 1850 to 1860']]) assert.equal(plainDate(a), b, a);
});

test('letters from every kind of computer', () => {
  const file = (char, lang = '') => `0 HEAD\n1 CHAR ${char}\n${lang && `1 LANG ${lang}\n`}0 @I1@ INDI\n1 NAME `, got = (b) => /NAME (.*)/.exec(decode(b))[1];
  const le = Buffer.from(`${file('UNICODE')}Нина`, 'utf16le');
  assert.equal(got(le), 'Нина', 'no mark at the start');
  assert.equal(got(Buffer.from(le).swap16()), 'Нина');
  assert.equal(got(Buffer.concat([Buffer.from(file('IBMPC')), Buffer.from([0x4e, 0x82, 0xa4])])), 'Néñ');
  assert.equal(got(Buffer.concat([Buffer.from(file('ANSI')), Buffer.from([0x93, 0x41, 0x94, 0x92])])), '“A”’');
  const nina = Buffer.from([0xcd, 0xe8, 0xed, 0xe0]);
  for (const f of [file('ANSI', 'Russian'), file('WINDOWS-1251'), file('ANSI')]) assert.equal(got(Buffer.concat([Buffer.from(f), nina])), 'Нина', f);
  assert.equal(got(Buffer.concat([Buffer.from(file('ANSI', 'Polish')), Buffer.from([0xb3, 0xf3, 0x9f])])), 'łóź');
  assert.equal(got(Buffer.concat([Buffer.from(file('ANSEL')), Buffer.from([0x4d, 0xfc, 0x6c])])), 'Mül', 'says ANSEL, is Windows');
  // A long line cut in the middle of a letter.
  const cut = Buffer.concat([Buffer.from(`${file('UTF-8')}Ana\n1 NOTE Pe`), Buffer.from([0xc3]), Buffer.from('\n2 CONC '), Buffer.from([0xb1]), Buffer.from('a de Lucía\n0 TRLR')]);
  assert.equal(by(fromGedcom(cut, 'x.ged', now).data, 'Ana').notes, 'Peña de Lucía');
});

test('what a life is made of comes in, with its own words', () => {
  const { data: d } = read([`${person('A', 'Ada', 'F', 'BIRT 1880', 'DEAT 1950')}\n1 OCCU Baker\n1 OCCU Miller\n2 DATE 1900\n1 TITL Countess\n1 EDUC Harvest school\n1 RESI\n2 DATE 1910\n2 ADDR\n3 CITY Montefinto\n3 CTRY Italy\n1 EVEN She sailed\n2 TYPE Trip\n1 SNOTE @N@\n1 NOTE See <b>this</b> &amp; <unknown>\n1 _MILT\n2 DATE 1916`, person('B', 'Bo', 'M', 'DEAT'), family('F', 'B', 'A', [], '1 DIV Y', '1 NOTE They met at a fair'), '0 @N@ SNOTE A shared note'].join('\n')), a = by(d, 'Ada Prova');
  assert.deepEqual(a.life.map((e) => [e.what, e.date, e.place, e.text]).sort(), [['DIV', undefined, undefined, undefined], ['EDUC', undefined, undefined, 'Harvest school'], ['MILI', '1916', undefined, undefined], ['OCCU', '1900', undefined, 'Miller'], ['RESI', '1910', 'Montefinto, Italy', undefined], ['TITL', undefined, undefined, 'Countess'], ['Trip', undefined, undefined, 'She sailed'], ['_PAIR', undefined, undefined, 'They met at a fair']].sort());
  assert.equal(a.notes, 'Work: Baker.\nA shared note\nSee  this  & <unknown>');
  assert.deepEqual([...partners(d, a.id)], [[by(d, 'Bo Prova').id, false]], 'together, without children or a wedding');
});

test('files that repeat a number, forget one, or have no first line', () => {
  const { data: d } = read([person('A', 'Ada'), person('A', 'Bea'), '0 INDI\n1 NAME Cam /Prova/', family('F', 'A', null, [])].join('\n'));
  assert.deepEqual(Object.values(d.people).map((p) => p.name), ['Ada Prova', 'Bea Prova', 'Cam Prova']);
  assert.equal(new Set(Object.values(d.people).map((p) => p.ref)).size, 3);
  assert.equal(fromGedcom(Buffer.from(person('A', 'Ada')), 'x.ged', now).report.people, 1);
  const { data: n } = read(`${person('A', 'Ada')}\n1 NOTE They lived at\n12 Main Street, and\n3 of them left.\n1 OCCU Baker`);
  assert.equal(by(n, 'Ada Prova').notes, 'Work: Baker.\nThey lived at\n12 Main Street, and\n3 of them left.');
});

test('a zip with a password says so', async () => {
  const b = Buffer.alloc(46 + 5 + 22), name = 'a.ged';
  b.write('PK\x01\x02', 0, 'latin1'); b.writeUInt16LE(1, 8); b.writeUInt16LE(8, 10); b.writeUInt16LE(5, 28); b.write(name, 46);
  b.write('PK\x05\x06', 51, 'latin1'); b.writeUInt16LE(1, 61); b.writeUInt32LE(0, 67);
  // The local part it points to is itself: the password is seen before anything is opened.
  await assert.rejects(readTree(Buffer.concat([Buffer.from('PK'), b]).subarray(2), 'x.zip', now), /password/);
});

/** The same tree after going out and coming back. Our own numbers become the file's. */
const again = (d, more) => fromGedcom(Buffer.from(toGedcom(d, more)), 'x.ged', now);

test('a tree that goes out and comes back is the same tree', () => {
  const { data: a } = read([`${person('A', 'Ada', 'F', 'BIRT BEF 1880', 'DEAT')}\n1 OCCU Baker\n2 DATE BET 1900 AND MAR 1902\n1 BAPL\n2 DATE 1995\n2 TEMP SLAKE\n1 ASSO @C@\n2 RELA Godmother\n1 _HAIR very red hair\n1 BIRT\n2 DATE 1882\n1 NOTE write to ada@example.org`, person('B', 'Bo', 'M', 'BIRT @#DHEBREW@ 5 IYR 5608', 'DEAT 1900'), person('C', 'Cam', 'F', 'BIRT 44 B.C.'), person('D', 'Dee', 'F', 'DEAT ABT 1940'), person('E', 'Eli', 'U', 'BIRT 1850'),
    family('F', 'B', 'A', [], '1 MARR', '2 DATE 1899', '1 DIV', '2 DATE 1905', '1 EVEN They ran away', '2 TYPE Scandal', '1 NOTE Met at a fair'), family('G', 'B', 'D', []), family('H', null, 'C', [], '1 MARR', '2 DATE 1 JAN 1900')].join('\n'));
  const { data: b } = again(a), facts = (d) => Object.values(d.people).map((p) => [p.name, p.surname, p.sex, p.living, p.birth?.date, p.birth?.what, p.death?.date, p.notes, (p.life ?? []).map((e) => JSON.stringify([e.what, e.date, e.place, e.text])).sort(), [...partners(d, p.id)].map(([id, wed]) => `${d.people[id].name} ${wed}`).sort()]);
  assert.deepEqual(facts(b), facts(a));
  const out = toGedcom(a);
  for (const x of ['1 NAME Ada /Prova/', '2 DATE BEF 1880', '2 DATE BET 1900 AND MAR 1902', '2 DATE @#DHEBREW@ 5 IYR 5608', '2 DATE 44 B.C.', '1 OCCU Baker', '1 DIV', '2 RELA Godmother', '1 SEX U', '1 NOTE write to ada@@example.org']) assert.ok(out.split('\n').includes(x), x);
});

test('godparents, temples, where a source is kept and what a program added', () => {
  const { data: d } = read([`${person('A', 'Ada', 'F', 'BIRT 1880', 'DEAT 1950')}\n1 ASSO @B@\n2 RELA Godfather\n1 BAPM\n2 DATE 1881\n2 ASSO @B@\n3 RELA Witness\n1 ENDL\n2 DATE 1999\n2 TEMP SLAKE\n1 _HAIR very red hair\n1 _UID 1234 ABCD EF\n1 _EMAIL ada at example dot org\n1 SSN 123-45-6789\n1 SOUR @S@`, person('B', 'Bo', 'M', 'DEAT'), '0 @S@ SOUR\n1 TITL A book\n1 AUTH Zia Bea\n1 REPO @R@\n2 CALN box 12', '0 @R@ REPO\n1 NAME Archive of Nowhere'].join('\n')), a = by(d, 'Ada Prova');
  assert.deepEqual(a.life.map((e) => [e.what, e.text]).sort(), [['BAPM', 'Witness: Bo Prova'], ['ENDL', 'SLAKE'], ['_ASSO', 'Godfather: Bo Prova'], ['_MORE', 'hair: very red hair']]);
  assert.equal(d.sources[a.sources[0]].where, 'Zia Bea · Archive of Nowhere · box 12');
  assert.doesNotMatch(JSON.stringify(d), /123-45|example dot|ABCD/, 'numbers and addresses stay in the file');
});

test('the download takes its photos and scans, and never one of somebody alive', async () => {
  const { data: d } = read([`${person('A', 'Ada', 'F', 'BIRT 1880', 'DEAT 1950')}\n1 SOUR @S@`, person('L', 'Lua', 'F', 'BIRT 1990'), '0 @S@ SOUR\n1 TITL Birth of Ada'].join('\n')), [ada, lua] = ['Ada Prova', 'Lua Prova'].map((n) => by(d, n)), jpg = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]);
  ada.photo = 'g1.jpg'; lua.photo = 'g2.jpg';
  Object.assign(d.sources[ada.sources[0]], { page: 'g3.jpg', marks: [{ at: [0.1, 0.2, 0.5, 0.05], text: 'Ada, here' }] });
  d.pictures = [{ page: 'g4.jpg', title: 'The square', date: 'about 1900', sure: 'context', people: [] }, { page: 'g5.jpg', title: 'Lua at the beach', people: [lua.ref] }];
  const out = toGedcom(d, { pictures: true });
  assert.deepEqual(pagesIn(out), ['g4.jpg', 'g1.jpg', 'g3.jpg']);
  assert.doesNotMatch(out, /Lua/);
  assert.deepEqual(pagesIn(toGedcom(d)), [], 'only when it is asked for');
  const packed = new Uint8Array(await new Blob(zip([['tree.ged', new TextEncoder().encode(out)], ...pagesIn(out).map((p) => [`media/${p}`, jpg])])).arrayBuffer()), { data: b, files } = await readWithPictures(packed, 'x.zip', now);
  assert.equal(files.size, 3);
  assert.deepEqual(b.pictures.map((p) => [p.title, p.date, p.sure, !!p.paper, p.face?.length ?? 0, p.marks?.[0].text]), [['Birth of Ada', undefined, undefined, true, 0, 'Ada, here'], ['Ada Prova', undefined, undefined, false, 1, undefined], ['The square', 'about 1900', 'context', false, 0, undefined]]);
});

test('relatives come out the same, without looking at the whole tree for each one', () => {
  const ids = ['A', 'B', 'C', 'D', 'E', 'G'], { data: d } = read([...ids.map((i) => person(i, `N${i}`, 'M')), family('F1', 'A', null, ['B', 'C']), family('F2', 'B', null, ['D']), family('F3', 'C', null, ['E'])].join('\n')), id = (n) => by(d, `N${n} Prova`).id;
  assert.deepEqual(relatives(d, id('D')).map((g) => [g.up, g.tops, g.people.map((p) => [p.id, p.down])]), [[2, [id('A')], [[id('C'), 1], [id('E'), 2]]]]);
  assert.deepEqual([hasRelatives(d, id('D')), hasRelatives(d, id('A')), hasRelatives(d, id('G'))], [true, false, false]);
});
