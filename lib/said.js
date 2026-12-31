// A tree can bring its own words in other languages: said = { en: { 'what it says': 'the same in English' } }. Names stay as they are.
import { word } from './events.js';
import { known, when } from './plain.js';

/** Every text somebody wrote in a tree, in the order a family meets it. */
const WORDED = { stories: ['title', 'text'], questions: ['title', 'text'], branches: ['title', 'text'], people: ['notes'], links: ['why'], places: ['name', 'notes'], sources: ['title', 'says', 'told_by', 'where'], pictures: ['title', 'text', 'date', 'place', 'credit'], searched: ['title', 'text'] };
const every = (x, f) => (Array.isArray(x) ? x.map(f) : x && Object.fromEntries(Object.entries(x).map(([k, v]) => [k, f(v)])));
/** The page says a date it understands by itself. Only one in somebody's own words needs another language. */
const dated = (d) => when(d, 'es') !== d || !/\p{L}/u.test(d);

/** The tree with every text passed through f, which also hears where it is: (text, part, whose, which). The one that came in isn't touched. */
function worded(data, f) {
  const say = (o, keys, part, x) => { const out = { ...o }; for (const k of keys) if (typeof o[k] === 'string' && !(k === 'date' && dated(o[k]))) out[k] = f(o[k], part, x, k); return out; }, out = { ...data };
  if (typeof data.title === 'string') out.title = f(data.title, 'title', null, 'title');
  for (const [part, keys] of Object.entries(WORDED)) if (data[part]) out[part] = every(data[part], (x) => {
    const y = say(x, keys, part, x);
    for (const k of ['birth', 'death']) if (x[k]) y[k] = say(x[k], ['date', 'place'], part, x);
    if (x.life) y.life = x.life.map((e) => say(e, [...(word(e.what, 'en') === undefined ? ['what'] : []), 'date', 'place', 'text'], part, x));
    if (x.marks) y.marks = x.marks.map((m) => say(m, ['text'], part, x));
    return y;
  });
  return out;
}

/** In the language of whoever is reading, where the tree has it. A long text can come whole or line by line. */
export function inTongue(data, lang) {
  const words = data.said?.[lang];
  if (!words) return data;
  const one = (s) => (Object.hasOwn(words, s) ? words[s] : null);
  return worded(data, (s) => one(s) ?? (s.includes('\n') ? s.split('\n').map((x) => one(x) ?? x).join('\n') : s));
}

/** Leaves out the translations of what is no longer in the tree, so nothing about somebody stays behind in another language. */
export function onlySaid(data) {
  if (!data.said) return data;
  const here = wordsOf(data);
  return { ...data, said: every(data.said, (words) => Object.fromEntries(Object.entries(words).filter(([k]) => here.has(k)))) };
}
/** Every text a translation can be for, whole and line by line. */
export function wordsOf(data) {
  const here = new Set();
  worded(data, (s) => { here.add(s); for (const x of s.split('\n')) here.add(x); return s; });
  return here;
}

/** Whether somebody has to translate this: not a number, and not what the page already says in every language. */
const needs = (s) => /\p{L}/u.test(s) && !known(s) && !/^(Also|Nickname): /.test(s);
/**
 * What there is to translate in a tree: [{ from, part, which, of, has }], each text once. of: whose it is. has: the languages it's in.
 * Give it what the family sees (forFamily in vault.js), or it counts what nobody will read.
 */
export function toSay(data) {
  const all = new Map(), name = (id) => data.people[id]?.name, langs = Object.entries(data.said ?? {});
  const put = (from, part, x, which) => {
    if (all.has(from)) return;
    const of = part === 'people' ? x.name : part === 'links' ? `${name(x.parent)} > ${name(x.child)}` : x?.title ?? x?.name;
    all.set(from, { from, part, which, ...(of && of !== from && { of }), has: langs.filter(([, w]) => Object.hasOwn(w, from)).map(([l]) => l) });
  };
  worded(data, (s, part, x, which) => {
    // Nobody reads these: the page only gives the reason of a parent who isn't sure, and never the importer's note about the file.
    if ((part === 'people' && x.living) || (part === 'links' && x.grade !== 'lead') || (part === 'sources' && x.kind === 'file' && /^Imported on/.test(x.says))) return s;
    const lines = s.split('\n').filter((l) => l.trim()), mine = lines.filter(needs);
    if (!mine.length) return s;
    // Line by line when some of it is already done that way, or when the page says the rest by itself.
    const parted = lines.length > 1 && !langs.some(([, w]) => Object.hasOwn(w, s)) && (mine.length < lines.length || langs.some(([, w]) => mine.some((l) => Object.hasOwn(w, l))));
    for (const l of parted ? mine : [s]) put(l, part, x, which);
    return s;
  });
  return [...all.values()];
}
/** How much of it can be read in a language. */
export const howMuch = (list, lang) => ({ ready: list.filter((x) => x.has.includes(lang)).length, of: list.length });
/** A search as the family reads it. Its translations are kept for these words. */
export const asSearched = (r) => ({ title: [r.place, r.record, r.years].filter(Boolean).join(', '), text: [r.target, r.read, r.result].filter(Boolean).join('\n') });
