// A tree can bring its own words in other languages: said = { en: { 'what it says': 'the same in English' } }. Names stay as they are.
const WORDED = { people: ['notes'], sources: ['title', 'says'], places: ['name', 'notes'], pictures: ['title', 'text', 'date', 'place', 'credit'], stories: ['title', 'text'], questions: ['title', 'text'], branches: ['title', 'text'], searched: ['title', 'text'] };
const every = (x, f) => (Array.isArray(x) ? x.map(f) : x && Object.fromEntries(Object.entries(x).map(([k, v]) => [k, f(v)])));

/** The tree with every text passed through f. The one that came in isn't touched. */
function worded(data, f) {
  const say = (o, keys) => { const out = { ...o }; for (const k of keys) if (typeof o[k] === 'string') out[k] = f(o[k]); return out; }, out = { ...data };
  for (const [part, keys] of Object.entries(WORDED)) if (data[part]) out[part] = every(data[part], (x) => {
    const y = say(x, keys);
    for (const k of ['birth', 'death']) if (x[k]) y[k] = say(x[k], ['place']);
    if (x.life) y.life = x.life.map((e) => say(e, ['what', 'place', 'text']));
    if (x.marks) y.marks = x.marks.map((m) => say(m, ['text']));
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
  const here = new Set();
  worded(data, (s) => { here.add(s); for (const x of s.split('\n')) here.add(x); return s; });
  return { ...data, said: every(data.said, (words) => Object.fromEntries(Object.entries(words).filter(([k]) => here.has(k)))) };
}
