import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { library, WHERE } from '../lib/server/library.js';
import { make } from '../scripts/guides.mjs';
import { world } from './world.mjs';

test('the guides are the ones in the folders', () => assert.deepEqual(JSON.parse(readFileSync(new URL('../lib/guides.json', import.meta.url), 'utf8')), make(), 'run node scripts/guides.mjs'));
test('the guides say who wrote them, and no link goes to a file that didn\'t come along', () => {
  const kept = JSON.parse(readFileSync(new URL('../lib/guides.json', import.meta.url), 'utf8'));
  assert.match(readFileSync(new URL('../guides/world/LICENSE', import.meta.url), 'utf8'), /MIT License[^]*Stas Kulesh/);
  for (const [k, g] of Object.entries(kept.guides)) { assert.ok(g.text.length > 800 && g.title, k); assert.doesNotMatch(g.text, /\]\((?!https?:)/, k); }
});

test('an agent finds a guide', async (t) => {
  const w = await world(); t.after(w.close);
  const a = await (await w.person('ana@example.com')).agent({ can: [] }), all = await a.see('research_guide');
  assert.ok(all.topics.some((x) => x.topic === 'handwriting') && all.topics.some((x) => x.topic === 'open-archives') && all.topics.length > 20);
  assert.match(String(await a.use('research_guide', { topic: 'open-archives' })), /loc-sanborn-maps.*compdataservices@ask\.loc\.gov/s);
  assert.match(String(await a.use('research_guide', { topic: 'Poland' })), /Stas Kulesh.*MIT/);
  assert.match(String(await a.use('research_guide', { topic: 'italy' })), /Antenati|Italy/i);
  assert.match(String(await a.use('research_guide', { topic: 'interview' })), /one to three short questions/);
  await assert.rejects(a.use('research_guide', { topic: 'the moon' }), /There are: interview/);
});

test('more guides and a list of towns can be kept apart, and everything works without them', async (t) => {
  const w = await world(); t.after(w.close);
  const a = await (await w.person('ana@example.com')).agent({ can: [] });
  await assert.rejects(a.use('research_guide', { town: 'Montefinto' }), /no list of towns/);
  const more = { covers: 'Nowhere', guides: { nowhere: { title: 'Records of Nowhere', text: 'They are all in one box.' } }, offices: { n: { archive: 'The box' } }, places: [{ name: 'Montefinto', office: 'n', history: ['1861-today: Montefinto, Nowhere'] }, { name: 'Montefinto Alto', office: 'n' }] };
  const x = await world(); t.after(x.close); x.files.set(WHERE, Buffer.from(JSON.stringify(more)));
  const b = await (await x.person('ana@example.com')).agent({ can: [] }), all = await b.see('research_guide');
  assert.ok(all.towns_of === 'Nowhere' && all.topics.some((g) => g.topic === 'nowhere') && all.topics.some((g) => g.topic === 'poland'));
  assert.match(String(await b.use('research_guide', { topic: 'nowhere' })), /one box/);
  const text = String(await b.use('research_guide', { town: 'montefinto' })), found = JSON.parse(text.slice(text.indexOf('[')));
  assert.deepEqual(found, [{ name: 'Montefinto', history: ['1861-today: Montefinto, Nowhere'], its_books: { archive: 'The box' } }]);
  const withProv = String(await b.use('research_guide', { town: 'Montefinto, Nowhere' }));
  assert.deepEqual(JSON.parse(withProv.slice(withProv.indexOf('['))), found);
  await assert.rejects(b.use('research_guide', { town: 'Springfield' }), /not here.*Nowhere/);
});

test('what is kept apart is asked for once an hour, and a bad moment doesn\'t lose it', async () => {
  let now = 0, asked = 0, down = false;
  const get = library({ now: () => now, blobs: { get: async () => { asked++; if (down) throw new Error('down'); return Buffer.from('{"covers":"Nowhere"}'); } } });
  assert.equal((await get()).covers, 'Nowhere'); await get(); assert.equal(asked, 1);
  now = 3_600_001; down = true;
  assert.equal((await get()).covers, 'Nowhere'); assert.equal(asked, 2);
});
