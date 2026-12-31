// @ts-check
/** @import { Family } from './types.ts' */
// What changed between two moments of a tree, so it can be shown, and undone one change at a time.
import { createHash } from 'node:crypto';
import { Refused } from './shared.js';

/** The same thing always reads the same, whatever order a database gives its parts back in. */
export const canon = (/** @type {unknown} */ x) => JSON.stringify(x, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, y]) => y !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
/** A short mark of how something is now. Whoever changes it has to say which one they read. */
export const rev = (/** @type {unknown} */ x) => createHash('sha256').update(canon(x) ?? '').digest('base64url').slice(0, 10);

const MAPS = /** @type {const} */ (['people', 'sources', 'places']), LISTS = /** @type {const} */ (['links', 'tasks', 'pictures', 'stories', 'questions', 'branches', 'searched']);
/** One thing that changed. was and now are null when it wasn't there. A log entry has only its key: taking it back is up to whoever keeps the log. */
/** @typedef {{ part: 'root' | 'said' | (typeof MAPS)[number] | (typeof LISTS)[number], key: string, was: any, now: any }} Change */
const key = (/** @type {string} */ part, /** @type {any} */ x) => (part === 'links' ? `${x.child}>${x.parent}` : x.id);

/** @param {Family} data @returns {Generator<[string, string, unknown]>} */
function* parts(data) {
  yield ['root', '', data.root ?? null];
  for (const m of MAPS) for (const [k, v] of Object.entries(data[m] ?? {})) yield [m, k, v];
  for (const l of LISTS) for (const v of data[l] ?? []) yield [l, key(l, v), v];
  for (const [lang, words] of Object.entries(data.said ?? {})) for (const [from, to] of Object.entries(words)) yield ['said', `${lang}>${from}`, to];
}
/** Everything as text: quick to compare, and safe from what happens to the tree later. @param {Family} data */
export const still = (data) => new Map([...parts(data)].map(([p, k, v]) => [`${p}\n${k}`, canon(v)]));

/** [{ part, key, was, now }], with null for what wasn't there. @param {Map<string, string>} before @param {Family} after */
export function diff(before, after) {
  const out = /** @type {Change[]} */ ([]), now = still(after), one = (/** @type {string} */ k, /** @type {string | undefined} */ was, /** @type {string | undefined} */ is) => { const at = k.indexOf('\n'); out.push({ part: /** @type {Change['part']} */ (k.slice(0, at)), key: k.slice(at + 1), was: was === undefined ? null : JSON.parse(was), now: is === undefined ? null : JSON.parse(is) }); };
  for (const [k, v] of now) if (before.get(k) !== v) one(k, before.get(k), v);
  for (const [k, v] of before) if (!now.has(k)) one(k, v, undefined);
  return out;
}

/** @param {Family} data @param {Change} change */
function put(data, { part, key: k, was }) {
  if (part === 'root') data.root = was;
  else if (part === 'people' || part === 'sources' || part === 'places') { const map = data[part] ??= {}; if (was) map[k] = was; else delete map[k]; }
  else if (part === 'said') { const at = k.indexOf('>'), words = (data.said ??= {})[k.slice(0, at)] ??= {}; if (was !== null) words[k.slice(at + 1)] = was; else delete words[k.slice(at + 1)]; }
  else { const list = /** @type {unknown[]} */ (data[part] ??= []), i = list.findIndex((x) => key(part, x) === k); if (!was) { if (i >= 0) list.splice(i, 1); } else if (i >= 0) list[i] = was; else list.push(was); }
}

/** Puts things back as they were before one change. Says no when something else was built on it since. @param {import('./tree.js').Tree} tree @param {Change[]} patch */
export function undo(tree, patch) {
  const data = structuredClone(tree.data), now = still(data);
  for (const c of patch) if ((now.get(`${c.part}\n${c.key}`) ?? 'null') !== canon(c.now)) throw new Refused('Something changed there again after that. Undo the newer change first.');
  for (const c of patch) put(data, structuredClone(c));
  const has = (/** @type {(typeof MAPS)[number]} */ part, /** @type {string} */ id) => Object.hasOwn(data[part] ?? {}, id), people = Object.values(data.people);
  const lost = (/** @type {string[] | undefined} */ ids) => !!ids?.some((s) => !has('sources', s));
  const loose = data.links.some((l) => !has('people', l.child) || !has('people', l.parent) || lost(l.sources))
    || people.some((p) => lost(p.sources) || [p.birth, p.death, ...(p.life ?? [])].some((e) => lost(e?.sources) || (e?.at && !has('places', e.at))))
    || (data.pictures ?? []).some((p) => (p.at && !has('places', p.at)) || lost(p.sources))
    || [...(data.stories ?? []), ...(data.branches ?? [])].some((x) => lost(x.sources))
    || (data.root && !has('people', data.root));
  if (loose) throw new Refused('Other things were added on top of that. Undo those first.');
  if (!data.root) data.root = people[0]?.id ?? null;
  const wrong = (/** @type {Family} */ d) => d.links.filter((l) => l.grade !== 'lead' && tree.impossible(d.people[l.child], d.people[l.parent])).length;
  if (wrong(data) > wrong(tree.data)) throw new Refused('Undoing that would leave an impossible family.');
  tree.data = data;
  tree.save();
}
