// What changed between two moments of a tree, so it can be shown, and undone one change at a time.
import { createHash } from 'node:crypto';
import { Refused } from './shared.js';

/** The same thing always reads the same, whatever order a database gives its parts back in. */
export const canon = (x) => JSON.stringify(x, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, y]) => y !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
/** A short mark of how something is now. Whoever changes it has to say which one they read. */
export const rev = (x) => createHash('sha256').update(canon(x) ?? '').digest('base64url').slice(0, 10);

const MAPS = ['people', 'sources', 'places'], LISTS = ['links', 'tasks', 'pictures', 'stories', 'questions', 'branches', 'searched'];
const key = (part, x) => (part === 'links' ? `${x.child}>${x.parent}` : x.id);

function* parts(data) {
  yield ['root', '', data.root ?? null];
  for (const m of MAPS) for (const [k, v] of Object.entries(data[m] ?? {})) yield [m, k, v];
  for (const l of LISTS) for (const v of data[l] ?? []) yield [l, key(l, v), v];
  for (const [lang, words] of Object.entries(data.said ?? {})) for (const [from, to] of Object.entries(words)) yield ['said', `${lang}>${from}`, to];
}
/** Everything as text: quick to compare, and safe from what happens to the tree later. */
export const still = (data) => new Map([...parts(data)].map(([p, k, v]) => [`${p}\n${k}`, canon(v)]));

/** [{ part, key, was, now }], with null for what wasn't there. */
export function diff(before, after) {
  const out = [], now = still(after), one = (k, was, is) => { const at = k.indexOf('\n'); out.push({ part: k.slice(0, at), key: k.slice(at + 1), was: was === undefined ? null : JSON.parse(was), now: is === undefined ? null : JSON.parse(is) }); };
  for (const [k, v] of now) if (before.get(k) !== v) one(k, before.get(k), v);
  for (const [k, v] of before) if (!now.has(k)) one(k, v, undefined);
  return out;
}

function put(data, { part, key: k, was }) {
  if (part === 'root') data.root = was;
  else if (MAPS.includes(part)) { data[part] ??= {}; if (was) data[part][k] = was; else delete data[part][k]; }
  else if (part === 'said') { const at = k.indexOf('>'), words = (data.said ??= {})[k.slice(0, at)] ??= {}; if (was !== null) words[k.slice(at + 1)] = was; else delete words[k.slice(at + 1)]; }
  else { const list = data[part] ??= [], i = list.findIndex((x) => key(part, x) === k); if (!was) { if (i >= 0) list.splice(i, 1); } else if (i >= 0) list[i] = was; else list.push(was); }
}

/** Puts things back as they were before one change. Says no when something else was built on it since. */
export function undo(tree, patch) {
  const data = structuredClone(tree.data), now = still(data);
  for (const c of patch) if ((now.get(`${c.part}\n${c.key}`) ?? 'null') !== canon(c.now)) throw new Refused('Something changed there again after that. Undo the newer change first.');
  for (const c of patch) put(data, structuredClone(c));
  const has = (part, id) => Object.hasOwn(data[part] ?? {}, id), people = Object.values(data.people);
  const loose = data.links.some((l) => !has('people', l.child) || !has('people', l.parent) || l.sources.some((s) => !has('sources', s)))
    || people.some((p) => [p, p.birth, p.death, ...(p.life ?? [])].some((e) => e?.sources?.some((s) => !has('sources', s)) || (e?.at && !has('places', e.at))))
    || (data.pictures ?? []).some((p) => (p.at && !has('places', p.at)) || (p.sources ?? []).some((s) => !has('sources', s)))
    || [...(data.stories ?? []), ...(data.branches ?? [])].some((x) => (x.sources ?? []).some((s) => !has('sources', s)))
    || (data.root && !has('people', data.root));
  if (loose) throw new Refused('Other things were added on top of that. Undo those first.');
  if (!data.root) data.root = people[0]?.id ?? null;
  const wrong = (d) => d.links.filter((l) => l.grade !== 'lead' && tree.impossible(d.people[l.child], d.people[l.parent])).length;
  if (wrong(data) > wrong(tree.data)) throw new Refused('Undoing that would leave an impossible family.');
  tree.data = data;
  tree.save();
}
