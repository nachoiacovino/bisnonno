import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { word } from '../lib/events.js';
import { ORDER } from '../lib/langs.js';
import { known, notes, plain, reason, when } from '../lib/plain.js';
import { sheets } from '../lib/sheet.js';

test('every language says the same things', () => {
  // The page only hands out one, so the others are read from the file.
  const all = new Function(`${readFileSync(new URL('../lib/words.js', import.meta.url), 'utf8').split('/** Chosen in the settings')[0]}; return { en, es, ru, onlineEn, onlineEs, onlineRu };`)();
  const shape = (x) => (Array.isArray(x) ? x.length : typeof x === 'object' ? Object.fromEntries(Object.entries(x).sort().map(([k, v]) => [k, shape(v)])) : typeof x);
  for (const l of ['es', 'ru']) assert.deepEqual(shape(all[l]), shape(all.en), l);
  for (const l of ['onlineEs', 'onlineRu']) assert.deepEqual(shape(all[l]), shape(all.onlineEn), l);
  const says = (x) => (typeof x === 'string' ? [x] : typeof x === 'object' ? Object.values(x).flatMap(says) : []);
  for (const x of [...says(all.ru), ...says(all.onlineRu)].filter(Boolean)) assert.match(x, /[а-я]/i, x);
});

test('what the program writes in English reaches people in theirs', () => {
  assert.equal(plain('It was in your file as family. Nobody has checked it against a document here.', 'ru'), 'В вашем файле отмечено, что это знает семья. Здесь это никто не сверял с документом.');
  assert.equal(plain('It was in your file. Rosa Prova would have been 8 years old.', 'es'), 'Estaba en tu archivo. Rosa Prova habría tenido 8 años.');
  assert.equal(plain('Imported on 2026-12-28. Nobody has checked it here.', 'ru'), 'Загружено 28 декабря 2026. Здесь это никто не проверял.');
  assert.equal(plain('Write something first.', 'en'), 'Write something first.');
  // Everything that can stop two people from becoming one.
  for (const said of ['One of them is a man and the other a woman, so check who is who first.', 'Rosa P. Prova is already there as the father. The person proved both, so these can\'t be the same person.', 'Rosa Prova would have been 3 years old. One of these dates or people is wrong. So these two can\'t be the same person, or a date is wrong.', 'Two parents are already in the tree. The person proved both, so these can\'t be the same person.', 'They are a couple in the tree, so they can\'t be the same person.', 'That would make somebody their own ancestor.']) for (const l of ['es', 'ru']) assert.notEqual(plain(said, l), said, said);
  for (const own of ['The names fit. So does the town.', 'Zia Bea told us', '', undefined]) assert.equal(plain(own, 'ru'), own);
  assert.equal(notes('Also: Antony.\nWork: baker.\nWork never stopped.', 'ru'), 'Другое имя: Antony.\nЗанятие: baker.\nWork never stopped.');
});

test('dates as people say them', () => {
  assert.deepEqual(['1881-03-12', '1881-03', '1881', 'about 1880', 'between 1884 and 1886', 'from 1941 to 1944', '1855-09-08 (julian calendar)', 'somewhere in May'].map((d) => when(d, 'ru')), ['12 марта 1881', 'март 1881', '1881', 'около 1880', 'между 1884 и 1886', '1941 – 1944', '8 сентября 1855 (по старому стилю)', 'somewhere in May']);
  assert.equal(when('1881-03-12', 'es'), '12 de marzo de 1881');
  assert.equal(when('1881-13-45', 'ru'), '1881-13-45');
  assert.deepEqual(['1881-03-12', 'about 1880', 'before 1850', 'between 1884 and 1886', '44 BC'].map((d) => [when(d, 'pt'), when(d, 'de')]), [['12 de março de 1881', '12. März 1881'], ['por volta de 1880', 'um 1880'], ['antes de 1850', 'vor 1850'], ['entre 1884 e 1886', 'zwischen 1884 und 1886'], ['44 a.C.', '44 v. Chr.']]);
});

test('the family page speaks every language it says it does', () => {
  const src = readFileSync(new URL('../lib/events.js', import.meta.url), 'utf8'), keys = [...src.matchAll(/^\s+(\w+): \[|, (\w+): \['/gm)].map((m) => m[1] ?? m[2]);
  assert.ok(keys.length > 60);
  for (const k of keys) for (const l of ORDER) assert.equal(typeof word(k, l), 'string', `${k} ${l}`);
  const map = JSON.parse(readFileSync(new URL('../public/map.json', import.meta.url), 'utf8'));
  for (const n of map.names) assert.ok(n.length === 2 + ORDER.length && n.slice(2).every(Boolean), n.join());
  // What the importer leaves in a tree, which the family can read.
  for (const said of ['It was in your file. Nobody has checked it against a document here.', 'Imported on 2026-12-28. Nobody has checked it here.', 'It was in your file. Rosa Prova would have been 8 years old.', 'Rosa Prova is already there as the father.', 'Source without a title', 'The death is before the birth.', 'Your file has other parents for this person too.']) { assert.ok(known(said), said); for (const l of ORDER.slice(1)) assert.notEqual(plain(said, l), said, `${l}: ${said}`); }
  assert.ok(!known('Zia Bea told us'));
  const f = { people: { p1: { id: 'p1', name: 'Rosa', sex: 'F', sources: [] } }, links: [], sources: {} };
  assert.equal(new Set(ORDER.map((l) => sheets(f, l)[0].rows[0].join())).size, ORDER.length);
});

test('a link says what it stands on, not that it was in a file', () => {
  for (const l of ['en', 'es', 'ru']) for (const why of ['It was in your file. Nobody has checked it against a document here.', 'It was in your file as proven. Nobody has read the document again here.', '', undefined]) assert.equal(reason(why, l), '');
  assert.equal(reason('It was in your file. Rosa Prova would have been 8 years old.', 'es'), 'Rosa Prova habría tenido 8 años.');
  assert.equal(reason('It was in your file. Your file has other parents for this person too.', 'en'), 'There are other parents for this person here too.');
  assert.equal(reason('It was in your file. Marked as "adopted" in your file.', 'en'), 'Not by birth: adopted.');
  assert.equal(reason('The baptism names them both.', 'ru'), 'The baptism names them both.');
});
