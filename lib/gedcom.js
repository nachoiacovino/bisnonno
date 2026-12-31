import { sureOf } from './proof.js';
import { year } from './shared.js';
import { COUPLE, LIFE } from './tags.js';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/** GEDCOM wants 12 MAR 1881. Anything it wouldn't understand goes in as a phrase. */
export function gedDate(d) {
  // What the paper says in its own calendar goes back as it came.
  const others = [...d.matchAll(/\(([^()]+), (Hebrew|French) calendar\)/g)].map((m) => `@#D${m[2] === 'Hebrew' ? 'HEBREW' : 'FRENCH R'}@ ${m[1]}`), way0 = /^(between|from|before|after|about) /.exec(d)?.[1];
  if (others.length === 2) return way0 === 'from' ? `FROM ${others[0]} TO ${others[1]}` : `BET ${others[0]} AND ${others[1]}`;
  // A year or a month of theirs falls in two of ours, and we say so. Theirs is exact.
  if (others.length === 1 && d.endsWith('calendar)')) return `${{ before: 'BEF ', after: 'AFT ' }[way0] ?? ''}${others[0]}`;
  const old = /^(.*) \(julian calendar\)$/.exec(d), one = (x) => {
    const iso = /^(\d{4})(?:-(\d\d))?(?:-(\d\d))?$/.exec(x), bc = /^(\d{1,4}) BC$/.exec(x);
    if (bc) return `${bc[1]} B.C.`;
    return iso && [iso[3] && Number(iso[3]), iso[2] && MONTHS[iso[2] - 1], String(Number(iso[1])).padStart(3, '0')].filter(Boolean).join(' ');
  };
  const way = (x) => {
    const near = /^(about|around|circa|c\.?|cerca de|hacia|~|before|after)\s*(.+)$/i.exec(x), two = /^(between|from) (.+) (?:and|to) (.+)$/.exec(x);
    if (one(x)) return one(x);
    if (near && one(near[2])) return `${{ before: 'BEF', after: 'AFT' }[near[1].toLowerCase()] ?? 'ABT'} ${one(near[2])}`;
    if (two && one(two[2]) && one(two[3])) return two[1] === 'from' ? `FROM ${one(two[2])} TO ${one(two[3])}` : `BET ${one(two[2])} AND ${one(two[3])}`;
    return null;
  };
  const said = way(old ? old[1] : d);
  if (said) return old ? `@#DJULIAN@ ${said}` : said;
  // "1880 (in the harvest)" keeps the year for programs, and the words for people.
  const plus = /^(\d{4}(?:-\d\d){0,2}) \((.+)\)$/.exec(d);
  if (plus) return `INT ${one(plus[1])} (${plus[2]})`;
  return year(d) >= 100 ? `INT ${year(d)} (${d})` : `(${d})`;
}

/** What goes on the same line as the tag: "1 OCCU Baker". */
const VALUED = ['OCCU', 'RELI', 'TITL', 'NATI', 'PROP', 'DSCR', 'EDUC', 'CAST', 'NCHI', 'NMR'];
/** The pages a downloaded tree talks about, so whoever makes the zip knows what to put in it. */
export const pagesIn = (ged) => [...new Set([...ged.matchAll(/^1 FILE media\/(g\d+\.\w+)$/gm)].map((m) => m[1]))];

/** The tree, for any genealogy program. Living people go out without a name. Leads stay home. pictures: also say which photos and scans go with it, in a folder called media. */
export function toGedcom(data, { pictures = false } = {}) {
  const out = ['0 HEAD', '1 SOUR Bisnonno', '1 GEDC', '2 VERS 5.5.1', '2 FORM LINEAGE-LINKED', '1 CHAR UTF-8', '1 SUBM @U1@', '0 @U1@ SUBM', '1 NAME Unknown'];
  // Long text is split with CONC, and its line breaks become CONT.
  const line = (level, tag, value) => String(value).replaceAll('@', '@@').split(/\r?\n/).forEach((row, n) => {
    for (let i = 0; i === 0 || i < row.length; i += 200) out.push(`${n || i ? level + 1 : level} ${i ? 'CONC' : n ? 'CONT' : tag} ${row.slice(i, i + 200)}`);
  });
  const links = data.links.filter((l) => l.grade !== 'lead'), up = new Map(), of = new Map(), none = [];
  for (const l of links) { if (!up.has(l.child)) up.set(l.child, []); up.get(l.child).push(l); }
  /** The families somebody is in, as a parent. */
  const join = (f) => { for (const p of f.parents) { if (!of.has(p)) of.set(p, []); of.get(p).push(f); } };
  // A source only goes out with somebody who has died, because titles and texts name people.
  const used = new Map();
  const cite = (id, sources) => { if (!data.people[id].living) used.set(id, new Set([...(used.get(id) ?? []), ...sources.filter((s) => data.sources[s].kind !== 'memory')])); };
  for (const p of Object.values(data.people)) cite(p.id, p.sources ?? []);
  for (const l of links) if (!data.people[l.parent].living) cite(l.child, l.sources);
  // What a date or an event stands on goes next to it. Family memories stay home, like everywhere in this file.
  const stand = (e) => (e.sources ?? []).filter((s) => data.sources[s] && data.sources[s].kind !== 'memory');
  const ref = new Map(Object.values(data.people).map((p) => [p.ref ?? p.id, p]));
  const spot = (level, e) => { const at = data.places?.[e.at]?.at; line(level, 'PLAC', e.place); if (at) out.push(`${level + 1} MAP`, `${level + 2} LATI ${at[0] < 0 ? 'S' : 'N'}${Math.abs(at[0])}`, `${level + 2} LONG ${at[1] < 0 ? 'W' : 'E'}${Math.abs(at[1])}`); };
  const happened = (level, e, said) => { if (e.date) out.push(`${level} DATE ${gedDate(e.date)}`); if (e.place) spot(level, e); if (e.text && !said) line(level, 'NOTE', e.text); if (e.sort) out.push(`${level} _SORT ${e.sort}`); if (e.sure) out.push(`${level} _SURE ${e.sure}`); for (const s of stand(e)) out.push(`${level} SOUR @${s.toUpperCase()}@`); };
  /** What belongs to a couple, also when we don't know who the other one was. */
  const shared = (e) => e.what !== '_ASSO' && ((e.with && ref.has(e.with)) || ['MARR', 'ENGA', 'MARB', 'MARC', 'MARL', 'MARS', 'DIV', 'DIVF', 'ANUL', '_SEPR', 'SLGS', '_PAIR'].includes(e.what));
  const families = new Map(), weddings = [], told = new Set();
  // A wedding is of two people. One with somebody living stays home.
  for (const p of Object.values(data.people)) if (!p.living) for (const e of p.life ?? []) if (shared(e) && !ref.get(e.with)?.living ) {
    const pair = [p.id, ref.get(e.with)?.id].filter(Boolean), k = JSON.stringify([[...pair].sort(), e.what, e.date, e.place, e.text]);
    if (!told.has(k)) { told.add(k); weddings.push({ pair, e }); }
  }
  for (const id of new Set(links.map((l) => l.child))) {
    const parents = up.get(id).map((l) => l.parent).sort((a, b) => (data.people[a].sex === 'F') - (data.people[b].sex === 'F'));
    const key = parents.join('+');
    if (!families.has(key)) { families.set(key, { id: `F${families.size + 1}`, parents, children: [] }); join(families.get(key)); }
    families.get(key).children.push(id);
  }
  const women = (a, b) => (data.people[a].sex === 'F') - (data.people[b].sex === 'F');
  const home = (pair) => { let f = (of.get(pair[0]) ?? none).find((x) => x.parents.length === pair.length && pair.every((p) => x.parents.includes(p))); if (!f) { f = { id: `F${families.size + 1}`, parents: [...pair].sort(women), children: [] }; families.set(f.parents.join('+'), f); join(f); } return f; };
  for (const w of weddings) (home(w.pair).weddings ??= []).push(w.e);
  // A couple without children or a wedding is still a couple.
  for (const p of Object.values(data.people)) for (const r of p.with ?? []) if (ref.has(r) && ref.get(r) !== p) home([p.id, ref.get(r).id]);
  // Photos and scans. The ones with somebody living stay home, and so does a scan whose document does.
  const shots = [], cited = new Set([...used.values()].flatMap((x) => [...x]));
  if (pictures) {
    for (const x of data.pictures ?? []) if (x.page && !(x.people ?? []).some((r) => ref.get(r)?.living)) shots.push({ ...x, who: (x.people ?? []).map((r) => ref.get(r)?.id).filter(Boolean) });
    for (const p of Object.values(data.people)) if (p.photo && !p.living) { const mine = shots.find((x) => x.page === p.photo); if (mine) { (mine.face ??= []).push(p.id); if (!mine.who.includes(p.id)) mine.who.push(p.id); } else shots.push({ page: p.photo, title: p.name, who: [p.id], face: [p.id] }); }
    for (const id of cited) { const x = data.sources[id]; if (x.page) shots.push({ page: x.page, title: x.title, marks: x.marks, who: [], paper: id }); }
    shots.forEach((x, i) => { x.oid = `O${i + 1}`; });
  }
  const from = new Map([...families.values()].flatMap((f) => f.children.map((c) => [c, f]))), seen = new Map();
  for (const x of shots) for (const w of x.who) seen.set(w, [...(seen.get(w) ?? []), x]);
  for (const p of Object.values(data.people)) {
    out.push(`0 @${p.id.toUpperCase()}@ INDI`);
    // Other programs look for the surname between bars. We only say which one it is when somebody told us.
    line(1, 'NAME', p.living ? 'Living' : p.surname && p.name.includes(p.surname) ? `${p.name.slice(0, p.name.lastIndexOf(p.surname))}/${p.surname}/${p.name.slice(p.name.lastIndexOf(p.surname) + p.surname.length)}` : p.name);
    out.push(`1 SEX ${p.sex ?? 'U'}`);
    if (!p.living) {
      for (const [tag, e] of [[p.birth?.what ?? 'BIRT', p.birth], [p.death?.what ?? 'DEAT', p.death]]) if (e?.date || e?.place) {
        out.push(`1 ${tag}`);
        happened(2, e);
      }
      // Somebody who has died without a date still has to say so, or the next program takes them for alive.
      if (!p.death?.date && !p.death?.place && !((year(p.birth?.date) ?? 9999) < new Date().getFullYear() - 110)) out.push('1 DEAT Y');
      for (const e of p.life ?? []) {
        if (shared(e)) continue;
        const other = e.with && ref.get(e.with);
        if (other?.living) continue;
        if (e.what === '_ASSO') { if (other) { const [first, ...rest] = (e.text ?? '').split('\n'); out.push(`1 ASSO @${other.id.toUpperCase()}@`); line(2, 'RELA', first.includes(': ') ? first.slice(0, first.lastIndexOf(': ')) : first || 'Witness'); if (rest.length) line(2, 'NOTE', rest.join('\n')); continue; } }
        const again = { _BIRT: 'BIRT', _DEAT: 'DEAT', MILI: '_MILT' }[e.what], own = again ?? (LIFE.includes(e.what) ? e.what : null), value = VALUED.includes(e.what) && e.text && !e.text.includes('\n') && e.text.length < 200;
        if (value) line(1, own, e.text); else out.push(`1 ${own ?? (e.what === '_MORE' ? 'FACT' : 'EVEN')}`);
        if (e.what === '_MORE' || e.what === '_ASSO') { const [, type, rest] = /^([^:\n]{1,100})(?:: )?([\s\S]*)$/.exec(e.text ?? '') ?? []; line(2, 'TYPE', type ?? 'Note'); if (e.what === '_MORE') out.push('2 _MORE Y'); happened(2, { ...e, text: rest || undefined }); continue; }
        if (!own) line(2, 'TYPE', e.what);
        happened(2, e, value);
      }
      if (p.notes) line(1, 'NOTE', p.notes);
      for (const s of used.get(p.id)) out.push(`1 SOUR @${s.toUpperCase()}@`);
      for (const x of seen.get(p.id) ?? none) { out.push(`1 OBJE @${x.oid}@`); if (x.face?.includes(p.id)) out.push('2 _PRIM Y'); }
    }
    if (from.has(p.id)) out.push(`1 FAMC @${from.get(p.id).id}@`);
    for (const f of of.get(p.id) ?? none) out.push(`1 FAMS @${f.id}@`);
  }
  for (const f of families.values()) {
    out.push(`0 @${f.id}@ FAM`);
    f.parents.forEach((p, i) => out.push(`1 ${data.people[p].sex === 'F' || (i === 1 && data.people[p].sex !== 'M') ? 'WIFE' : 'HUSB'} @${p.toUpperCase()}@`));
    for (const e of f.weddings ?? []) if (e.what === '_PAIR') line(1, 'NOTE', e.text); else { const own = COUPLE.includes(e.what); out.push(`1 ${own ? e.what : e.what === '_MORE' ? 'FACT' : 'EVEN'}${e.date || e.place || e.text || !own ? '' : ' Y'}`); if (!own) line(2, 'TYPE', e.what === '_MORE' ? e.text ?? 'Note' : e.what); if (e.what === '_MORE') out.push('2 _MORE Y'); happened(2, e, e.what === '_MORE'); }
    for (const c of f.children) {
      out.push(`1 CHIL @${c.toUpperCase()}@`);
      for (const l of up.get(c).filter((x) => f.parents.includes(x.parent))) out.push(`2 _PROOF @${l.parent.toUpperCase()}@ ${sureOf(l)}`);
      if ([c, ...f.parents].some((p) => data.people[p].living)) continue;
      for (const l of up.get(c)) line(1, 'NOTE', `${data.people[c].name}, child of ${data.people[l.parent].name}: ${sureOf(l) === 'family' ? 'the family knows' : l.grade}. ${l.why}`);
    }
  }
  for (const id of new Set([...used.values()].flatMap((x) => [...x]))) {
    const s = data.sources[id];
    out.push(`0 @${s.id.toUpperCase()}@ SOUR`);
    line(1, 'TITL', s.title);
    line(1, 'TEXT', s.says);
    if (s.where || s.url) line(1, 'PUBL', [s.where, s.url].filter(Boolean).join(' '));
    for (const x of shots) if (x.paper === id) out.push(`1 OBJE @${x.oid}@`);
  }
  for (const x of shots) {
    out.push(`0 @${x.oid}@ OBJE`, `1 FILE media/${x.page}`, `2 FORM ${x.page.split('.').pop()}`);
    if (x.title) line(1, 'TITL', x.title);
    if (x.text) line(1, 'NOTE', x.text);
    if (x.date) out.push(`1 _DATE ${gedDate(x.date)}`);
    if (x.place) { line(1, '_PLACE', x.place); const at = data.places?.[x.at]?.at; if (at) out.push('2 MAP', `3 LATI ${at[0]}`, `3 LONG ${at[1]}`); }
    if (x.credit || x.url) { line(1, 'SOUR', x.credit ?? x.url); if (x.url) line(2, 'PAGE', x.url); }
    if (x.sure) out.push(`1 _SURE ${x.sure}`);
    for (const m of x.marks ?? []) line(1, '_MARK', `${m.at.map((n) => Number(n.toFixed(4))).join(' ')} ${m.text}`);
  }
  // Our own records. Other programs skip them. What names somebody living stays home.
  const alive = Object.values(data.people).filter((p) => p.living).map((p) => p.name), calm = (x) => !alive.some((n) => `${x.title} ${x.text}`.includes(n));
  for (const [tag, list] of [['_STORY', data.stories], ['_ASK', data.questions], ['_SEARCH', data.searched], ['_BRANCH', data.branches]]) for (const x of (list ?? []).filter(calm)) {
    out.push(`0 ${tag}`);
    if (x.title) line(1, 'TITL', x.title);
    if (x.text) line(1, 'TEXT', x.text);
    if (x.sure) out.push(`1 _SURE ${x.sure}`);
    for (const p of x.people ?? []) if (ref.has(p)) out.push(`1 _WHO @${ref.get(p).id.toUpperCase()}@`);
    for (const l of x.places ?? []) { const p = data.places?.[l]; if (p) { line(1, '_PLACE', p.name); out.push('2 MAP', `3 LATI ${p.at[0]}`, `3 LONG ${p.at[1]}`); } }
  }
  for (const [lang, words] of Object.entries(data.said ?? {})) for (const [from, to] of Object.entries(words)) if (!alive.some((n) => from.includes(n)) && out.some((l) => l.includes(from.split('\n')[0].slice(0, 60)))) { out.push(`0 _SAID ${lang}`); line(1, 'FROM', from); line(1, 'TO', to); }
  out.push('0 TRLR');
  return out.join('\n') + '\n';
}
