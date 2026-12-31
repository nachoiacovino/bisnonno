/** @import { Family } from './types.ts' */
// How two people in a tree are related, and how to say it. Leads don't count.

import { group, refOf } from './shared.js';
import { year } from './years.js';

const pick = (t, sex) => (Array.isArray(t) ? t[sex === 'F' ? 1 : sex === 'M' ? 0 : 2] ?? t[0] : t);
const LINKS = new WeakMap();
function parentsOf(family) {
  if (!LINKS.has(family.links)) LINKS.set(family.links, group(family.links.filter((l) => l.grade !== 'lead'), (l) => l.child, (l) => l.parent));
  return LINKS.get(family.links);
}
const REFS = new WeakMap();
/** Who is who by the number they had in their file. */
function refsOf(family) { if (!REFS.has(family.people)) REFS.set(family.people, new Map(Object.values(family.people).map((p) => [refOf(p), p.id]))); return REFS.get(family.people); }
/** Everybody above somebody: how many steps, and through which child. */
function above(family, id) {
  const up = parentsOf(family), seen = new Map([[id, { steps: 0, from: null }]]), line = [id];
  for (const x of line) for (const p of up.get(x) ?? []) if (!seen.has(p)) { seen.set(p, { steps: seen.get(x).steps + 1, from: x }); line.push(p); }
  return seen;
}
/** The person `steps` above, on the way to an ancestor. */
const onTheWay = (seen, top, steps) => { let x = top; while (seen.get(x).steps > steps) x = seen.get(x).from; return x; };

/** up: steps from me to the nearest ancestor we share. down: steps from there to them. */
function blood(family, me, them, mine = above(family, me)) {
  const theirs = above(family, them);
  let best = null;
  for (const [id, { steps }] of theirs) {
    const m = mine.get(id);
    if (m && (!best || m.steps + steps < best.up + best.down)) best = { up: m.steps, down: steps, tops: [id] };
    else if (m && m.steps === best.up && steps === best.down) best.tops.push(id);
  }
  if (!best) return null;
  const parents = parentsOf(family), [top] = best.tops;
  // Half only when both parents of each are known and one is different.
  const whole = (x) => parents.get(x)?.length === 2;
  return { ...best, half: best.up > 0 && best.down > 0 && best.tops.length === 1 && whole(onTheWay(mine, top, best.up - 1)) && whole(onTheWay(theirs, top, best.down - 1)), mine, theirs };
}

const EN = {
  up: (n, s) => (n === 1 ? pick(['father', 'mother', 'parent'], s) : `${n > 4 ? `${n - 2}× great-` : 'great-'.repeat(n - 2)}${pick(['grandfather', 'grandmother', 'grandparent'], s)}`),
  down: (n, s) => (n === 1 ? pick(['son', 'daughter', 'child'], s) : `${n > 4 ? `${n - 2}× great-` : 'great-'.repeat(n - 2)}${pick(['grandson', 'granddaughter', 'grandchild'], s)}`),
  sibling: (s, half) => `${half ? 'half-' : ''}${pick(['brother', 'sister', 'sibling'], s)}`,
  uncle: (s) => pick(['uncle', 'aunt', 'uncle or aunt'], s), greatUncle: (s) => pick(['great-uncle', 'great-aunt', 'great-uncle or aunt'], s), nephew: (s) => pick(['nephew', 'niece', 'nephew or niece'], s),
  cousin: (n) => (n === 1 ? 'cousin' : `${['', '', 'second', 'third', 'fourth', 'fifth'][n] ?? `${n}th`} cousin`),
  partner: (s, wed) => (wed ? pick(['husband', 'wife', 'spouse'], s) : 'partner'),
  of: (what, whose) => `${what} of your ${whose}`, your: (what) => `your ${what}`, you: 'you',
};
const ES = {
  up: (n, s) => (n > 4 ? `${pick(['antepasado', 'antepasada'], s)} de hace ${n} generaciones` : pick([['padre', 'madre'], ['abuelo', 'abuela'], ['bisabuelo', 'bisabuela'], ['tatarabuelo', 'tatarabuela']][n - 1], s)),
  down: (n, s) => (n > 4 ? `descendiente de ${n} generaciones después` : pick([['hijo', 'hija'], ['nieto', 'nieta'], ['bisnieto', 'bisnieta'], ['tataranieto', 'tataranieta']][n - 1], s)),
  sibling: (s, half) => (half ? pick(['medio hermano', 'media hermana'], s) : pick(['hermano', 'hermana', 'hermano o hermana'], s)),
  uncle: (s) => pick(['tío', 'tía', 'tío o tía'], s), greatUncle: (s) => pick(['tío abuelo', 'tía abuela', 'tío abuelo o tía abuela'], s), nephew: (s) => pick(['sobrino', 'sobrina', 'sobrino o sobrina'], s),
  cousin: (n, s) => `${pick(['primo', 'prima', 'primo o prima'], s)}${n === 1 ? '' : ` ${pick([['', ''], ['', ''], ['segundo', 'segunda'], ['tercero', 'tercera'], ['cuarto', 'cuarta'], ['quinto', 'quinta']][n] ?? [`en ${n}.º grado`, `en ${n}.º grado`], s)}`}`,
  partner: (s, wed) => (wed ? pick(['marido', 'mujer', 'pareja'], s) : 'pareja'),
  of: (what, whose) => `${what} de tu ${whose}`, your: (what) => `tu ${what}`, you: 'vos',
};
// Russian needs the word again in the genitive: "brother of your grandfather".
const gen = (s, g) => ({ is: s, of: g });
const RU = {
  up: (n, s) => (n > 4 ? gen(`предок в ${n}-м поколении`, `предка в ${n}-м поколении`) : pick([[gen('отец', 'отца'), gen('мать', 'матери')], ...['', 'пра', 'прапра'].map((x) => [gen(`${x}дедушка`, `${x}дедушки`), gen(`${x}бабушка`, `${x}бабушки`)])][n - 1], s)),
  down: (n, s) => (n > 4 ? gen(`потомок в ${n}-м поколении`, `потомка в ${n}-м поколении`) : pick([[gen('сын', 'сына'), gen('дочь', 'дочери')], ...['', 'пра', 'прапра'].map((x) => [gen(`${x}внук`, `${x}внука`), gen(`${x}внучка`, `${x}внучки`)])][n - 1], s)),
  sibling: (s, half) => { const w = pick([gen('брат', 'брата'), gen('сестра', 'сестры')], s); return half ? gen(`${w.is} по одному из родителей`, `${w.of} по одному из родителей`) : w; },
  uncle: (s) => pick([gen('дядя', 'дяди'), gen('тётя', 'тёти')], s), nephew: (s) => pick([gen('племянник', 'племянника'), gen('племянница', 'племянницы')], s),
  cousin: (n, s) => { const x = ['', 'двою', 'трою', 'четверою', 'пятию', 'шестию'][n] ?? `${n + 1}-ю`; return pick([gen(`${x}родный брат`, `${x}родного брата`), gen(`${x}родная сестра`, `${x}родной сестры`)], s); },
  partner: (s, wed) => (wed ? pick([gen('муж', 'мужа'), gen('жена', 'жены')], s) : gen('супруг или партнёр', 'супруга или партнёра')),
  of: (what, whose, s) => gen(`${what.is} ${s === 'F' ? 'вашей' : 'вашего'} ${whose.of}`, ''), your: (what, s) => `${s === 'F' ? 'ваша' : 'ваш'} ${what.is}`, you: 'вы',
};
const PT = {
  up: (n, s) => (n > 4 ? `${pick(['antepassado', 'antepassada'], s)} de ${n} gerações atrás` : pick([['pai', 'mãe'], ['avô', 'avó'], ['bisavô', 'bisavó'], ['trisavô', 'trisavó']][n - 1], s)),
  down: (n, s) => (n > 4 ? `descendente de ${n} gerações depois` : pick([['filho', 'filha'], ['neto', 'neta'], ['bisneto', 'bisneta'], ['trineto', 'trineta']][n - 1], s)),
  sibling: (s, half) => (half ? pick(['meio-irmão', 'meia-irmã'], s) : pick(['irmão', 'irmã', 'irmão ou irmã'], s)),
  uncle: (s) => pick(['tio', 'tia', 'tio ou tia'], s), greatUncle: (s) => pick(['tio-avô', 'tia-avó', 'tio-avô ou tia-avó'], s), nephew: (s) => pick(['sobrinho', 'sobrinha', 'sobrinho ou sobrinha'], s),
  cousin: (n, s) => `${pick(['primo', 'prima', 'primo ou prima'], s)}${n === 1 ? '' : ` de ${n}.º grau`}`,
  partner: (s, wed) => (wed ? pick(['marido', 'esposa', 'cônjuge'], s) : pick(['companheiro', 'companheira'], s)),
  of: (what, whose, s) => `${what} ${s === 'F' ? 'da sua' : 'do seu'} ${whose}`, your: (what, s) => `${s === 'F' ? 'sua' : 'seu'} ${what}`, you: 'você',
};
// German changes the word too: "Bruder deines Großvaters". Without a second word, the genitive is the same.
const DE = {
  up: (n, s) => (n > 4 ? pick([gen(`Vorfahre in ${n}. Generation`, `Vorfahren in ${n}. Generation`), gen(`Vorfahrin in ${n}. Generation`, `Vorfahrin in ${n}. Generation`)], s) : pick([[gen('Vater', 'Vaters'), gen('Mutter', 'Mutter')], ...['Groß', 'Urgroß', 'Ururgroß'].map((x) => [gen(`${x}vater`, `${x}vaters`), gen(`${x}mutter`, `${x}mutter`)])][n - 1], s)),
  down: (n, s) => (n > 4 ? pick([gen(`Nachfahre in ${n}. Generation`, `Nachfahren in ${n}. Generation`), gen(`Nachfahrin in ${n}. Generation`, `Nachfahrin in ${n}. Generation`)], s) : pick([[gen('Sohn', 'Sohnes'), gen('Tochter', 'Tochter')], ...[['Enkel', 'Enkelin'], ['Urenkel', 'Urenkelin'], ['Ururenkel', 'Ururenkelin']].map(([m, f]) => [gen(m, `${m}s`), gen(f, f)])][n - 1], s)),
  sibling: (s, half) => pick(half ? [gen('Halbbruder', 'Halbbruders'), gen('Halbschwester', 'Halbschwester')] : [gen('Bruder', 'Bruders'), gen('Schwester', 'Schwester')], s),
  uncle: (s) => pick([gen('Onkel', 'Onkels'), gen('Tante', 'Tante')], s), greatUncle: (s) => pick([gen('Großonkel', 'Großonkels'), gen('Großtante', 'Großtante')], s), nephew: (s) => pick([gen('Neffe', 'Neffen'), gen('Nichte', 'Nichte')], s),
  cousin: (n, s) => { const x = n === 1 ? '' : ` ${n}. Grades`; return pick([gen(`Cousin${x}`, `Cousins${x}`), gen(`Cousine${x}`, `Cousine${x}`)], s); },
  partner: (s, wed) => pick(wed ? [gen('Ehemann', 'Ehemanns'), gen('Ehefrau', 'Ehefrau')] : [gen('Partner', 'Partners'), gen('Partnerin', 'Partnerin')], s),
  of: (what, whose, s) => gen(`${what.is} ${s === 'F' ? 'deiner' : 'deines'} ${whose.of}`, ''), your: (what, s) => `${s === 'F' ? 'deine' : 'dein'} ${what.is}`, you: 'du',
};
const TONGUES = { en: EN, es: ES, ru: RU, pt: PT, de: DE };

function named(family, k, them, w) {
  const sex = (id) => family.people[id].sex, s = sex(them), { up, down, half, tops: [top], mine, theirs } = k;
  if (!down) return [w.up(up, s)];
  if (!up) return [w.down(down, s)];
  if (up === 1 && down === 1) return [w.sibling(s, half)];
  if (down === 1) {
    if (up === 2) return [w.uncle(s)];
    if (up === 3 && w.greatUncle) return [w.greatUncle(s)];
    const a = onTheWay(mine, top, up - 1);
    return [w.sibling(s, half), w.up(up - 1, sex(a)), sex(a)];
  }
  if (up === 1) { if (down === 2) return [w.nephew(s)]; const b = onTheWay(theirs, top, down - 1); return [w.down(down - 1, s), w.sibling(sex(b), half), sex(b)]; }
  if (up === down) return [w.cousin(up - 1, s)];
  if (up > down) { const a = onTheWay(mine, top, up - down); return [w.cousin(down - 1, s), w.up(up - down, sex(a)), sex(a)]; }
  const b = onTheWay(theirs, top, down - up);
  return [w.down(down - up, s), w.cousin(up - 1, sex(b)), sex(b)];
}

/** "cousin of your grandfather", or null when nothing in the tree joins them. bare: only "grandfather", for when we don't know who is looking. @param {Family} family @param {string | null} me @param {string} them @param {string} [lang] @returns {string | null} */
export function relation(family, me, them, lang = 'en', { bare = false } = {}) {
  const w = TONGUES[lang] ?? EN, sex = (id) => family.people[id]?.sex;
  if (!family.people[me] || !family.people[them]) return null;
  if (me === them) return bare ? null : w.you;
  const words = (parts, s) => (parts.length > 1 ? w.of(...parts) : parts[0]) && { text: parts.length > 1 ? w.of(...parts) : parts[0], s, one: parts.length === 1 };
  const finish = ({ text, s, one }) => (bare ? (one ? text.is ?? text : null) : one ? w.your(text, s) : text.is ?? text);
  const mine = above(family, me), k = blood(family, me, them, mine);
  if (k) return finish(words(named(family, k, them, w), sex(them)));
  // Not blood: married to somebody who is, or had children with them.
  for (const [id, wed] of partners(family, them)) {
    if (id === me) return finish({ text: w.partner(sex(them), wed), s: sex(them), one: true });
    const b = blood(family, me, id, mine), parts = b && named(family, b, id, w);
    if (parts?.length === 1) return finish(words([w.partner(sex(them), wed), parts[0], sex(id)], sex(them)));
  }
  return null;
}
/** Who somebody married or had children with: [id, whether the tree has the wedding]. @param {Family} family @param {string} id @returns {Map<string, boolean>} */
export function partners(family, id) {
  const out = new Map(), kids = new Set(family.links.filter((l) => l.parent === id && l.grade !== 'lead').map((l) => l.child));
  for (const l of family.links) if (kids.has(l.child) && l.parent !== id && l.grade !== 'lead') out.set(l.parent, false);
  const me = family.people[id], byRef = me.with || me.life?.some((e) => e.with) ? refsOf(family) : new Map();
  // Together in the file, with children or without.
  for (const r of me.with ?? []) if (byRef.has(r) && !out.has(byRef.get(r))) out.set(byRef.get(r), false);
  for (const e of me.life ?? []) if (e.what === 'MARR' && byRef.has(e.with)) out.set(byRef.get(e.with), true);
  return out;
}

/** The nearest ancestors two people share. It stops going up when nobody nearer can appear, so a big tree doesn't take minutes. */
function nearest(up, mine, id) {
  let best = null, level = [id];
  const seen = new Set(level);
  for (let steps = 0; level.length && (!best || steps <= best.up + best.down); steps++) {
    const next = [];
    for (const x of level) {
      const m = mine.get(x)?.steps;
      if (m !== undefined && (!best || m + steps < best.up + best.down)) best = { up: m, down: steps, tops: [x] };
      else if (m !== undefined && m === best.up && steps === best.down) best.tops.push(x);
      for (const p of up.get(x) ?? []) if (!seen.has(p)) { seen.add(p); next.push(p); }
    }
    level = next;
  }
  return best;
}
/** Whether there is anybody to show as a relative. @param {Family} family @param {string | null} me */
export function hasRelatives(family, me) {
  const mine = above(family, me);
  return family.links.some((l) => l.grade !== 'lead' && l.parent !== me && mine.has(l.parent) && !mine.has(l.child));
}
const KNOWN = new WeakMap();
/** Everybody who shares ancestors with somebody without being above or below them, nearest first. @param {Family} family @param {string | null} me @returns {{ tops: string[], up: number, people: { id: string, down: number }[] }[]} */
export function relatives(family, me) {
  if (!KNOWN.has(family.links)) KNOWN.set(family.links, new Map());
  const known = KNOWN.get(family.links);
  if (!known.has(me)) known.set(me, all(family, me));
  return known.get(me);
}
function all(family, me) {
  const up = parentsOf(family), mine = above(family, me), groups = new Map();
  for (const id of Object.keys(family.people)) {
    if (id === me || mine.has(id)) continue;
    const k = nearest(up, mine, id);
    if (!k?.up) continue;
    const key = [...k.tops].sort().join(' ');
    if (!groups.has(key)) groups.set(key, { tops: k.tops, up: k.up, people: [] });
    groups.get(key).people.push({ id, down: k.down });
  }
  const born = (id) => year(family.people[id].birth?.date) ?? 9999;
  for (const g of groups.values()) g.people.sort((a, b) => a.down - b.down || born(a.id) - born(b.id));
  return [...groups.values()].sort((a, b) => a.up - b.up || b.people.length - a.people.length);
}
