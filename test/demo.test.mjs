import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { travels } from '../lib/map.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../demo/${f}`, import.meta.url), 'utf8')), family = read('family.json'), notes = read('comments.json');

test('everything in the invented family stands on something that is there', () => {
  const ids = new Set(), all = [...Object.values(family.people), ...Object.values(family.sources), ...Object.values(family.places), ...family.pictures, ...family.stories, ...family.questions, ...family.tasks, ...Object.values(family.people).flatMap((p) => p.life ?? [])];
  for (const { id } of all) { assert.ok(id && !ids.has(id), `${id} is there twice`); ids.add(id); assert.ok(Number(id.slice(1)) < family.next, `${id} would be given again`); }
  const claims = [...Object.values(family.people).flatMap((p) => [p.birth, p.death, ...(p.life ?? [])]), ...family.stories, ...family.links].filter(Boolean);
  for (const c of claims) { for (const s of c.sources ?? []) assert.ok(family.sources[s], s); if (c.at) assert.ok(family.places[c.at], c.at); if (typeof c.with === 'string') assert.ok(family.people[c.with]); }
  // Somebody crossed the sea, so the map has something to show.
  assert.ok(travels(family).moves.length >= 4);
});

test('each photo says whose it is, that it can be used, and that nobody in it is family', () => {
  assert.deepEqual(family.pictures.map((p) => p.page).sort(), readdirSync(new URL('../demo/pages/', import.meta.url)).sort());
  for (const p of family.pictures) { assert.ok(existsSync(new URL(`../demo/pages/${p.page}`, import.meta.url))); assert.match(p.credit, /Public domain/); assert.match(p.url, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/); assert.equal(p.sure, 'context'); assert.deepEqual(p.people, []); }
});

test('the family talks about people and photos that are there', () => {
  const ids = new Set(notes.map((n) => n.id));
  for (const n of notes) { if (n.person) assert.ok(family.people[n.person]); if (n.to) assert.ok(ids.has(n.to)); if (n.on) assert.ok(family.pictures.some((p) => p.id === n.on.id && p.title === n.on.title)); assert.ok(n.person || n.to || n.on); }
});

test('everything somebody reads in the invented family is in Spanish too', () => {
  const es = read('es.json'), used = new Set(), missing = [], same = /^(?:Montefinto|San Falso|Buenos Aires(?:, Argentina)?|Bilbao|Amalfi|San Giovanni in Fiore, Calabria|Luna|Clara|Marcos)$/, foreign = new Set(['s25', 's26', 's29', 's30', 's32'].map((id) => family.sources[id].says));
  const walk = (x) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { if (typeof v !== 'string') walk(v); else if (Object.hasOwn(es, v)) used.add(v); else if (/^(?:title|says|text|notes|why|told_by|credit|place)$/.test(k) && !same.test(v) && !foreign.has(v)) missing.push(v); } };
  // The to-do list isn't shown there.
  const { tasks: _, ...shown } = family;
  walk(shown); walk(notes);
  for (const p of Object.values(family.places)) if (!same.test(p.name)) assert.ok(es[p.name], p.name);
  assert.deepEqual(missing, []);
  assert.deepEqual(Object.keys(es).filter((k) => !used.has(k)), []);
});
