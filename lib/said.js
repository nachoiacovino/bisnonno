// @ts-check
/** @import { Family, Link, Person, Source } from './types.ts' */
// A tree can bring its own words in other languages: said = { en: { 'what it says': 'the same in English' } }. Names stay as they are.
import { word } from './events.js';
import { known, when } from './plain.js';

/** Every text somebody wrote in a tree, in the order a family meets it. */
const WORDED = { stories: ['title', 'text'], questions: ['title', 'text'], branches: ['title', 'text'], people: ['notes'], links: ['why'], places: ['name', 'notes'], sources: ['title', 'says', 'told_by', 'where'], pictures: ['title', 'text', 'date', 'place', 'credit'], searched: ['title', 'text'] };
/** @typedef {Record<string, unknown>} Thing */
/** @template V @param {V[] | Record<string, V>} x @param {(y: V) => V} f */
const every = (x, f) => (Array.isArray(x) ? x.map(f) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, f(v)])));
/** The page says a date it understands by itself. Only one in somebody's own words needs another language. */
const dated = (/** @type {string} */ d) => when(d, 'es') !== d || !/\p{L}/u.test(d);

/** The tree with every text passed through f, which also hears where it is: (text, part, whose, which). The one that came in isn't touched. @param {Family} data @param {(text: string, part: string, whose: Thing, which: string) => string} f @returns {Family} */
function worded(data, f) {
  /** @template {object} O @param {O} o @param {string[]} keys @param {string} part @param {Thing} x @returns {O} */
  const say = (o, keys, part, x) => { const out = /** @type {Thing} */ ({ ...o }); for (const k of keys) { const v = out[k]; if (typeof v === 'string' && !(k === 'date' && dated(v))) out[k] = f(v, part, x, k); } return /** @type {O} */ (out); };
  const from = /** @type {Record<string, Thing[] | undefined>} */ (/** @type {unknown} */ (data)), out = /** @type {Thing} */ ({ ...data });
  if (typeof data.title === 'string') out.title = f(data.title, 'title', {}, 'title');
  for (const [part, keys] of Object.entries(WORDED)) if (from[part]) out[part] = every(from[part], (x) => {
    const y = say(x, keys, part, x);
    const { birth, death, life, marks } = /** @type {Partial<Person & Source>} */ (x);
    if (birth) y.birth = say(birth, ['date', 'place'], part, x);
    if (death) y.death = say(death, ['date', 'place'], part, x);
    if (life) y.life = life.map((e) => say(e, [...(word(e.what, 'en') === undefined ? ['what'] : []), 'date', 'place', 'text'], part, x));
    if (marks) y.marks = marks.map((m) => say(m, ['text'], part, x));
    return y;
  });
  return /** @type {Family} */ (/** @type {unknown} */ (out));
}

/** In the language of whoever is reading, where the tree has it. A long text can come whole or line by line. @param {Family} data @param {string} lang */
export function inTongue(data, lang) {
  const words = data.said?.[lang];
  if (!words) return data;
  const one = (/** @type {string} */ s) => (Object.hasOwn(words, s) ? words[s] : null);
  return worded(data, (s) => one(s) ?? (s.includes('\n') ? s.split('\n').map((x) => one(x) ?? x).join('\n') : s));
}

/** Leaves out the translations of what is no longer in the tree, so nothing about somebody stays behind in another language. @param {Family} data */
export function onlySaid(data) {
  if (!data.said) return data;
  const here = wordsOf(data);
  return { ...data, said: Object.fromEntries(Object.entries(data.said).map(([l, words]) => [l, Object.fromEntries(Object.entries(words).filter(([k]) => here.has(k)))])) };
}
/** Every text a translation can be for, whole and line by line. @param {Family} data */
export function wordsOf(data) {
  const here = /** @type {Set<string>} */ (new Set());
  worded(data, (s) => { here.add(s); for (const x of s.split('\n')) here.add(x); return s; });
  return here;
}

/** Whether somebody has to translate this: not a number, and not what the page already says in every language. */
const needs = (/** @type {string} */ s) => /\p{L}/u.test(s) && !known(s) && !/^(Also|Nickname): /.test(s);
/**
 * What there is to translate in a tree: [{ from, part, which, of, has }], each text once. of: whose it is. has: the languages it's in.
 * Give it what the family sees (forFamily in vault.js), or it counts what nobody will read.
 * @param {Family} data
 */
export function toSay(data) {
  /** @typedef {{ from: string, part: string, which: string, of?: string, has: string[] }} Text */
  const all = /** @type {Map<string, Text>} */ (new Map()), name = (/** @type {string} */ id) => data.people[id]?.name, langs = Object.entries(data.said ?? {});
  const put = (/** @type {string} */ from, /** @type {string} */ part, /** @type {Partial<Person & Link & Source>} */ x, /** @type {string} */ which) => {
    if (all.has(from)) return;
    const of = part === 'people' ? x.name : part === 'links' ? `${name(x.parent ?? '')} > ${name(x.child ?? '')}` : x.title ?? x.name;
    all.set(from, { from, part, which, ...(of && of !== from && { of }), has: langs.filter(([, w]) => Object.hasOwn(w, from)).map(([l]) => l) });
  };
  worded(data, (s, part, x, which) => {
    // Nobody reads these: the page only gives the reason of a parent who isn't sure, and never the importer's note about the file.
    if ((part === 'people' && x.living) || (part === 'links' && x.grade !== 'lead') || (part === 'sources' && x.kind === 'file' && /^Imported on/.test(String(x.says)))) return s;
    const lines = s.split('\n').filter((l) => l.trim()), mine = lines.filter(needs);
    if (!mine.length) return s;
    // Line by line when some of it is already done that way, or when the page says the rest by itself.
    const parted = lines.length > 1 && !langs.some(([, w]) => Object.hasOwn(w, s)) && (mine.length < lines.length || langs.some(([, w]) => mine.some((l) => Object.hasOwn(w, l))));
    for (const l of parted ? mine : [s]) put(l, part, x, which);
    return s;
  });
  return [...all.values()];
}
/** How much of it can be read in a language. @param {{ has: string[] }[]} list @param {string} lang */
export const howMuch = (list, lang) => ({ ready: list.filter((x) => x.has.includes(lang)).length, of: list.length });
/** A search as the family reads it. Its translations are kept for these words. @param {{ place?: string, record?: string, years?: string, target?: string, read?: string, result?: string }} r */
export const asSearched = (r) => ({ title: [r.place, r.record, r.years].filter(Boolean).join(', '), text: [r.target, r.read, r.result].filter(Boolean).join('\n') });
