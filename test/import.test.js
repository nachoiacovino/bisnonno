import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { Family } from '../lib/family.js';
import { toGedcom } from '../lib/gedcom.js';
import { decode, fromGedcom, plainDate, readTree, readWithPictures } from '../lib/import.js';
import { place, sides } from '../lib/fan.js';

const now = new Date('2026-12-28');
const ged = (...rows) => Buffer.from(['0 HEAD', '1 CHAR UTF-8', ...rows, '0 TRLR'].join('\n'));
const read = (...rows) => fromGedcom(ged(...rows), 'mine.ged', now);
const by = (d, name) => Object.values(d.people).find((p) => p.name === name);
const person = (id, name, ...more) => [`0 @${id}@ INDI`, `1 NAME ${name}`, ...more];

const SMALL = [
  ...person('I1', 'Luna /Prova/', '1 SEX F', '1 BIRT', '2 DATE 3 MAY 1990', '2 PLAC Secret Town', '1 FAMC @F1@'),
  ...person('I2', 'Antonio /Prova/', '1 BIRT', '2 DATE ABT 1880', '2 PLAC , Montefinto,, Italy', '2 SOUR @S1@', '3 PAGE act 31', '3 DATA', '4 TEXT Antonio figlio di Nicola', '1 DEAT Y', '1 OCCU bracciale', '1 NOTE @N1@', '1 NAME Antony /Prova/'),
  ...person('I3', 'Rosa /Serra/', '1 BIRT', '2 DATE BET 1884 AND 1886', '1 FAMC @F2@'),
  '0 @F1@ FAM', '1 HUSB @I2@', '1 WIFE @I3@', '1 CHIL @I1@',
  '0 @F2@ FAM', '1 HUSB @I1@', '1 CHIL @I3@',
  '0 @S1@ SOUR', '1 TITL Births of Montefinto', '1 PUBL https://archive.example/x', '0 @N1@ NOTE He was', '1 CONC  tall.', '1 CONT Story.'];

test('people, places, dates, notes and sources come in', () => {
  const { data: d, report } = read(...SMALL), a = by(d, 'Antonio Prova');
  assert.deepEqual([a.sex, a.birth, a.living], ['M', { date: 'about 1880', place: 'Montefinto, Italy', sources: a.birth.sources }, false]);
  // The birth knows which of the sources is its own.
  assert.deepEqual(a.birth.sources.map((x) => d.sources[x].title), ['Births of Montefinto, act 31']);
  assert.equal(a.notes, 'Also: Antony Prova.\nWork: bracciale.\nHe was tall.\nStory.');
  const s = d.sources[a.sources[0]];
  assert.deepEqual([s.kind, s.title, s.says, s.url], ['file', 'Births of Montefinto, act 31', 'Antonio figlio di Nicola', 'https://archive.example/x']);
  assert.deepEqual([by(d, 'Luna Prova').living, by(d, 'Rosa Serra').living], [true, false]);
  assert.deepEqual([report.people, report.living], [3, 1]);
  assert.equal(d.people[d.root].name, 'Luna Prova');
});

test('nothing arrives as proven, and impossible links stay out of the tree', () => {
  const { data: d, report } = read(...SMALL);
  assert.ok(d.links.every((l) => l.grade !== 'proven'));
  // A loop, a mother of more than a hundred and a father of a hundred and ten.
  const loop = d.links.find((l) => l.child === by(d, 'Rosa Serra').id);
  assert.equal(loop.grade, 'lead');
  assert.equal(report.oddCount, 3);
  const f = new Family(mkdtempSync(join(tmpdir(), 'bis-'))), fine = read(...person('C', 'Child //'), ...person('X', 'Dad //'), '0 @F1@ FAM', '1 HUSB @X@', '1 CHIL @C@').data;
  f.replace(fine);
  const l = fine.links.find((x) => x.grade === 'probable');
  assert.throws(() => f.check(l.child, l.parent, true), /no document/);
});

test('a circle, two sets of parents and an adoption', () => {
  const { data: d } = read(...person('A', 'A //'), ...person('B', 'B //'), '0 @F1@ FAM', '1 HUSB @A@', '1 CHIL @B@', '0 @F2@ FAM', '1 HUSB @B@', '1 CHIL @A@');
  assert.deepEqual(d.links.map((l) => l.grade).sort(), ['lead', 'probable']);
  const two = read(...person('C', 'Child //', '1 FAMC @F1@', '2 PEDI adopted', '1 FAMC @F2@'), ...person('X', 'New /Father/'), ...person('Y', 'Blood /Father/'), '0 @F1@ FAM', '1 HUSB @X@', '1 CHIL @C@', '0 @F2@ FAM', '1 HUSB @Y@', '1 CHIL @C@').data;
  const grade = (n) => two.links.find((l) => l.parent === by(two, n).id).grade;
  assert.deepEqual([grade('Blood Father'), grade('New Father')], ['probable', 'lead']);
});

test('a link already proven in the file stays proven, unless it is impossible', () => {
  const { data: d } = read(...person('C', 'Child //'), ...person('X', 'Dad //'), '0 @F1@ FAM', '1 HUSB @X@', '1 CHIL @C@', '2 _PROOF @X@ proven');
  assert.deepEqual([d.links[0].grade, d.links[0].said, d.people.p2.ref], ['proven', 'proven', 'C']);
  const bad = read(...person('C', 'Child //', '1 BIRT', '2 DATE 1900'), ...person('X', 'Dad //', '1 BIRT', '2 DATE 1895'), '0 @F1@ FAM', '1 HUSB @X@', '1 CHIL @C@', '2 _PROOF @X@ proven').data;
  assert.equal(bad.links[0].grade, 'lead');
  const plain = read(...person('C', 'Child //'), ...person('X', 'Dad //'), '0 @F1@ FAM', '1 HUSB @X@', '1 CHIL @C@').data;
  assert.equal(plain.links[0].grade, 'probable');
});

test('who may be alive', () => {
  const { data: d, report } = read(...person('G', 'Old /One/'), ...person('P', 'Mid /One/'), ...person('C', 'Kid /One/', '1 BIRT', '2 DATE 1890'), ...person('U', 'No /Clue/'), ...person('N', 'Born /Late/', '1 BIRT', '2 DATE 1950'), ...person('D', 'Died /Late/', '1 BIRT', '2 DATE 1950', '1 DEAT', '2 DATE 1999'), '0 @F1@ FAM', '1 HUSB @G@', '1 CHIL @P@', '0 @F2@ FAM', '1 HUSB @P@', '1 CHIL @C@');
  assert.deepEqual(['Old One', 'Mid One', 'Kid One', 'No Clue', 'Born Late', 'Died Late'].map((n) => by(d, n).living), [false, false, false, true, true, false]);
  assert.equal(report.unsure, 1);
});

test('dates', () => {
  for (const [a, b] of [['12 MAR 1881', '1881-03-12'], ['mar 1881', '1881-03'], ['1881', '1881'], ['ABT 1881', 'about 1881'], ['BEF 2 JAN 1900', 'before 1900-01-02'], ['AFT 1900', 'after 1900'], ['BET 1880 AND MAR 1882', 'between 1880 and 1882-03'], ['FROM 1880 TO 1881', 'from 1880 to 1881'], ['INT 1880 (about harvest 1880)', 'about harvest 1880'], ['(unknown)', 'unknown'], ['@#DJULIAN@ 5 FEB 1700', '1700-02-05 (julian calendar)'], ['1699/00', '1699/00'], ['', undefined], [undefined, undefined]]) assert.equal(plainDate(a), b, a);
});

test('encodings old and new', () => {
  const name = 'Nélida Peña Ångström', head = '0 HEAD\n1 CHAR ', rest = `\n0 @I1@ INDI\n1 NAME ${name}\n0 TRLR`;
  const got = (b) => /NAME (.*)/.exec(decode(b))[1];
  assert.equal(got(Buffer.from(`\ufeff${head}UTF-8${rest}`)), name);
  assert.equal(got(Buffer.from(`${head}ANSI${rest}`, 'latin1')), name);
  assert.equal(got(Buffer.from(`\ufeff${head}UNICODE${rest}`, 'utf16le')), name);
  assert.equal(got(Buffer.from(`${head}ANSEL${rest}`.normalize('NFD').replace(/(.)(\p{M})/gu, (_, l, m) => ({ '\u0301': '\xe2', '\u0303': '\xe4', '\u030a': '\xea', '\u0308': '\xe8' })[m] + l), 'latin1')), name);
  assert.equal(got(Buffer.from(`${head}ANSEL${rest}`)), name, 'says ANSEL, is UTF-8');
});

/** zip('one.ged', bytes) or zip({ 'one.ged': bytes, 'two.jpg': bytes }) */
const zip = (name, data) => {
  const all = Object.entries(typeof name === 'string' ? { [name]: data } : name), files = [], index = [], end = Buffer.alloc(22);
  let at = 0;
  for (const [path, bytes] of all) {
    const packed = deflateRawSync(bytes), n = Buffer.from(path), local = Buffer.alloc(30), dir = Buffer.alloc(46);
    local.write('PK\x03\x04', 'latin1'); local.writeUInt16LE(n.length, 26);
    dir.write('PK\x01\x02', 'latin1'); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(packed.length, 20); dir.writeUInt16LE(n.length, 28); dir.writeUInt32LE(at, 42);
    files.push(local, n, packed); index.push(dir, n); at += 30 + n.length + packed.length;
  }
  end.write('PK\x05\x06', 'latin1'); end.writeUInt16LE(all.length, 10); end.writeUInt32LE(at, 16);
  return Buffer.concat([...files, ...index, end]);
};
test('zips, and files that are something else', async () => {
  assert.equal((await readTree(zip('export/My Tree.GED', ged(...SMALL)), 'x.zip', now)).report.people, 3);
  for (const bad of [zip('photo.jpg', Buffer.from('x')), Buffer.from('PK\x03\x04nothing'), Buffer.from('<html>'), Buffer.from(''), ged(), Buffer.alloc(5000, 255)]) await assert.rejects(readTree(bad), /GEDCOM|zip/);
  // Line breaks without CONT, odd indents and old line endings.
  const { data } = fromGedcom(Buffer.from('0 HEAD\r  0 @I1@ INDI\r  1 NAME Rosa /Prova/\r  1 NOTE one\rtwo\r1 SOUR @GONE@\r0 @F1@ FAM\r1 HUSB @NOBODY@\r1 CHIL @I1@\r'), 'x.ged', now);
  assert.equal(by(data, 'Rosa Prova').notes, 'one\ntwo');
});

test('our own export comes back the same', () => {
  const f = new Family(mkdtempSync(join(tmpdir(), 'bis-')));
  f.data = JSON.parse(readFileSync(new URL('../demo/family.json', import.meta.url)));
  const { data: d } = fromGedcom(Buffer.from(toGedcom(f.data)), 'x.ged', now);
  const facts = (x) => Object.values(x.people).map((p) => (p.living ? 'living' : `${p.name}|${p.sex}|${p.birth?.date}|${p.birth?.place}|${p.death?.date}`)).sort();
  assert.deepEqual(facts(d), facts(f.data));
  const solid = (x) => x.links.filter((l) => l.grade !== 'lead').length;
  assert.equal(solid(d), solid(f.data));
});

test('a new tree never erases the old one', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bis-')), f = new Family(dir);
  assert.equal(f.replace(read(...SMALL).data), null);
  const kept = f.replace(read(...person('Z', 'Zeta //')).data);
  assert.equal(Object.keys(JSON.parse(readFileSync(join(dir, kept))).people).length, 3);
  assert.ok(readdirSync(dir).includes(kept));
});

test('a broken line doesn\'t take somebody\'s parents away', () => {
  const ged = (end, inside = '') => `0 HEAD\n0 @A@ INDI\n1 NAME Bea /Finta/\n1 NOTE She sang\n0 @B@ INDI\n1 NAME Rosa /Serra/\n1 SEX F\n0 @F@ FAM\n1 WIFE @B@${inside}\n1 CHIL @A@\n${end}`;
  // An AI wrote the last line like this, and Bea lost her mother without a word.
  for (const text of [ged('TRAILER'), ged('TRLR'), ged('0 TRLR'), ged('Hope this helps!'), ged('0 TRLR', '\nsomething else')]) {
    const { data } = fromGedcom(Buffer.from(text)), [l] = data.links;
    assert.deepEqual([data.links.length, data.people[l?.child]?.name, data.people[l?.parent]?.name], [1, 'Bea Finta', 'Rosa Serra'], text);
  }
  assert.equal(Object.values(fromGedcom(Buffer.from('0 HEAD\n0 @A@ INDI\n1 NAME Bea /Finta/\n1 NOTE She sang\nTRAILER')).data.people)[0].notes, 'She sang');
});

test('twenty thousand people', () => {
  const rows = [], N = 20_000;
  for (let i = 1; i <= N; i++) rows.push(...person(`I${i}`, `Person${i} /Big/`, `1 SEX ${i % 2 ? 'F' : 'M'}`, '1 BIRT', `2 DATE ${2000 - 28 * Math.floor(Math.log2(i))}`));
  for (let i = 1; i * 2 + 1 <= N; i++) rows.push(`0 @F${i}@ FAM`, `1 HUSB @I${i * 2}@`, `1 WIFE @I${i * 2 + 1}@`, `1 CHIL @I${i}@`);
  const t = Date.now(), { data, report } = fromGedcom(Buffer.from(`0 HEAD\n${rows.join('\n')}\n0 TRLR`), 'big.ged', now), f = new Family(mkdtempSync(join(tmpdir(), 'bis-')));
  f.replace(data);
  assert.equal(report.people, N);
  assert.ok(place(data).length > 2000);
  const b = f.brief();
  assert.equal(b.people.length, 120);
  assert.ok(JSON.stringify(b).length < 80_000, `${JSON.stringify(b).length}`);
  assert.match(b.note, /find_people/);
  assert.equal(f.find('person19999')[0].name, 'Person19999 Big');
  assert.equal(f.show(f.find('person40 big')[0].id).people.length, 5);
  const ms = Date.now() - t;
  console.log('20,000 people:', ms, 'ms');
  assert.ok(ms < 8000);
});

const FULL = [
  ...person('I1', 'Luna /Prova/', '1 SEX F', '1 FAMC @F1@'),
  ...person('I2', 'Antonio /Prova/', '1 SEX M', '1 BIRT', '2 DATE 3 MAY 1880', '2 PLAC Montefinto', '3 _LOC @L1@', '1 EVEN', '2 TYPE Jumped ship', '2 DATE 1901', '2 PLAC Puerto Inventado, Nowhere', '3 MAP', '4 LATI S34.5', '4 LONG W58.25', '2 NOTE So they say.', '2 _SURE probable', '1 RESI', '2 PLAC Montefinto', '3 _LOC @L1@', '2 DATE 1890', '1 DEAT Y', '1 OBJE @M1@', '1 OBJE', '2 FILE gone.jpg'),
  ...person('I3', 'Rosa /Serra/', '1 SEX F', '1 DEAT Y', '1 FAMC @F2@'),
  ...person('I4', 'Nicola /Serra/', '1 SEX M', '1 BAPM', '2 DATE 1850', '1 DEAT Y'), ...person('I5', 'Pia /Serra/', '1 DEAT Y'),
  '0 @F1@ FAM', '1 HUSB @I2@', '1 WIFE @I3@', '1 MARR', '2 DATE 1910', '1 CHIL @I1@', '2 _PROOF @I2@ family',
  '0 @F2@ FAM', '1 HUSB @I4@', '1 CHIL @I3@', '1 CHIL @I5@',
  '0 @L1@ _LOC', '1 NAME Montefinto (the old one)', '1 MAP', '2 LATI N40.5', '2 LONG E15.75', '1 NOTE A village on a hill.',
  '0 @M1@ OBJE', '1 FILE C:\\pics\\Square.JPG', '1 TITL The square', '1 _DATE 1905', '1 _PLACE Montefinto', '2 _LOC @L1@', '1 NOTE Nobody we know.', '1 _SURE context', '1 SOUR A museum', '2 PAGE https://museum.example/1',
  '0 @M2@ OBJE', '1 FILE harbour.png', '0 _STORY', '1 TITL How it began', '1 TEXT One.', '2 CONT', '2 CONT Two.', '0 _ASK', '1 TITL Who was Bea?'];

test('what happened to somebody, where, and the pictures in the zip', async () => {
  const { data: d, files } = await readWithPictures(zip({ 'tree.ged': ged(...FULL), 'media/Square.JPG': Buffer.from('a picture'), 'harbour.png': Buffer.from('another') }), 'x.zip', now), a = by(d, 'Antonio Prova'), [hill, port] = Object.values(d.places);
  assert.deepEqual(a.life.map((e) => [e.what, e.date, e.at, e.sure]), [['RESI', '1890', hill.id, undefined], ['Jumped ship', '1901', port.id, 'probable'], ['MARR', '1910', undefined, undefined]]);
  assert.deepEqual([a.birth.at, a.life[1].text, a.life[2].with], [hill.id, 'So they say.', 'I3']);
  assert.deepEqual([hill.name, hill.at, hill.notes, port.name, port.at], ['Montefinto (the old one)', [40.5, 15.75], 'A village on a hill.', 'Puerto Inventado, Nowhere', [-34.5, -58.25]]);
  assert.equal(d.pictures.length, 2);
  const { path, ...square } = d.pictures[0];
  assert.deepEqual(square, { title: 'The square', text: 'Nobody we know.', date: '1905', place: 'Montefinto', at: hill.id, credit: 'A museum', url: 'https://museum.example/1', sure: 'context', people: ['I2'] });
  assert.equal(Buffer.from(files.get(path)).toString(), 'a picture');
  assert.deepEqual([d.stories, d.questions], [[{ title: 'How it began', text: 'One.\n\nTwo.' }], [{ title: 'Who was Bea?', text: undefined }]]);
  assert.equal(d.links.find((l) => l.parent === a.id).said, 'family');
  // A baptism that already stands in for the birth isn't told twice.
  assert.deepEqual([by(d, 'Nicola Serra').birth.date, by(d, 'Nicola Serra').life], ['1850', undefined]);
});

test('the app takes the same zip without its pictures, and an edit keeps the rest', async () => {
  const { data } = await readTree(zip({ 'tree.ged': ged(...FULL), 'media/Square.JPG': Buffer.from('a picture') }), 'x.zip', now), f = new Family(mkdtempSync(join(tmpdir(), 'bis-')));
  assert.equal(data.pictures, undefined);
  f.replace(data);
  const a = by(data, 'Antonio Prova'), { birth, life } = f.savePerson({ id: a.id, notes: 'Tall.', birth: { date: '1881' } });
  assert.deepEqual([birth, life], [{ date: '1881', place: 'Montefinto', at: a.birth.at }, a.life]);
  assert.equal(f.savePerson({ id: a.id, birth: { place: 'Elsewhere' } }).birth.at, undefined);
});

test('everybody has the colour of the grandparent they come through', () => {
  const { data: d } = read(...FULL, ...person('I6', 'Bea /Prova/', '1 DEAT Y'), '0 @F3@ FAM', '1 HUSB @I6@', '1 CHIL @I2@'), s = sides(d);
  assert.deepEqual(['Nicola Serra', 'Pia Serra', 'Bea Prova', 'Antonio Prova'].map((n) => s.get(by(d, n).id)), [2, 2, 0, undefined]);
});

test('a scan stays with its document, and what is known of a branch with its couple', () => {
  const file = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Pia /Prova/
1 BIRT
2 DATE 1880
2 SOUR @S1@
1 DEAT Y
0 @S1@ SOUR
1 TITL Birth of Pia
1 TEXT Pia, daughter of nobody we know
1 OBJE
2 FILE scans/pia.webp
0 _BRANCH
1 TITL The Provas of the hill
1 TEXT They made bread.
1 _SURE probable
1 _WHO @I1@
1 _WHO @I9@
0 TRLR`, { data, pictures } = fromGedcom(new TextEncoder().encode(file));
  assert.equal(data.sources[pictures[0].paper].title, 'Birth of Pia');
  assert.equal(pictures[0].title, 'Birth of Pia');
  assert.deepEqual(data.branches, [{ title: 'The Provas of the hill', text: 'They made bread.', sure: 'probable', people: ['I1'] }]);
});

test('a web address keeps the brackets that belong to it', () => {
  const url = (text) => { const { data } = read(...person('A', 'A //', '1 SOUR @S@'), '0 @S@ SOUR', '1 TITL A book', `1 PUBL ${text}`); return Object.values(data.sources).find((x) => x.title === 'A book').url; };
  assert.equal(url('https://wiki.example/File:Book_(1931).pdf?page=38'), 'https://wiki.example/File:Book_(1931).pdf?page=38');
  assert.equal(url('(see https://wiki.example/Book_(1931)).'), 'https://wiki.example/Book_(1931)');
  assert.equal(url('At https://archive.example/x, page 3'), 'https://archive.example/x');
});
