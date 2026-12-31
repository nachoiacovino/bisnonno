// @ts-check
/** @import { Family, Happening, Link, Person } from './types.ts' */
/** @typedef {import('./tree.js').Tree} Tree */
// Two people in the tree who are one. Everything both had stays, and what doesn't agree is shown instead of chosen in silence.
import { RANK, sureOf } from './proof.js';
import { bare, group, no, refOf, union } from './shared.js';
import { inOrder, range, twins } from './years.js';

/** Only what says something. @template {object} O @param {O} o */
const full = (o) => /** @type {O} */ (Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length))));

/** Who is who by the number they had in their file, also the numbers of whoever became part of them. Comments and photos use those. @param {Family['people']} people */
export const numbered = (people) => new Map(Object.values(people).flatMap((p) => [...(p.also ?? []), refOf(p)].map((r) => /** @type {const} */ ([r, p]))));

/** People who may be there twice, with what makes us think so. Nobody is merged because of this: it's a list to look at. @param {Family} data */
export function doubles(data, max = 200) {
  const { people } = data, out = /** @type {{ a: string, b: string, why: 'birth' | 'partner' }[]} */ ([]), seen = new Set(), all = Object.values(people);
  const add = (/** @type {Person} */ a, /** @type {Person} */ b, /** @type {'birth' | 'partner'} */ why) => { const k = [a.id, b.id].sort().join(' '); if (a === b || seen.has(k) || a.not?.includes(refOf(b)) || b.not?.includes(refOf(a))) return; seen.add(k); out.push({ a: a.id, b: b.id, why }); };
  for (const [a, b] of twins(people)) add(people[a], people[b], 'birth');
  // The same name, married to somebody with the same name, and no dates that say otherwise.
  const byRef = new Map(all.map((p) => [refOf(p), p])), mates = /** @type {Map<Person, Set<Person>>} */ (new Map()), couples = /** @type {Map<string, Set<Person>>} */ (new Map()), both = group(data.links.filter((l) => l.grade !== 'lead'), (l) => l.child, (l) => people[l.parent]);
  const mate = (/** @type {Person} */ p, /** @type {Person | undefined} */ q) => { if (q && q !== p) mates.set(p, (mates.get(p) ?? new Set()).add(q)); };
  for (const p of all) for (const r of [...(p.with ?? []), ...(p.life ?? []).filter((e) => e.what === 'MARR').map((e) => e.with)]) mate(p, byRef.get(r ?? ''));
  for (const [a, b] of both.values()) if (b) { mate(a, b); mate(b, a); }
  for (const [p, list] of mates) for (const q of list) { const n = bare(p.name), m = bare(q.name); if (n.includes(' ') && m.includes(' ')) { const k = `${n}|${m}`; couples.set(k, (couples.get(k) ?? new Set()).add(p)); } }
  const far = (/** @type {Happening | undefined} */ a, /** @type {Happening | undefined} */ b) => { const [x, y] = [range(a?.date), range(b?.date)]; return x && y && (x[1] < y[0] || y[1] < x[0]); };
  for (const set of couples.values()) { const [a, ...rest] = set; for (const b of rest) if (!far(a.birth, b.birth) && !far(a.death, b.death)) add(a, b, 'partner'); }
  return out.slice(0, max);
}

/** The person looked and they are two people. It isn't asked again. @param {Tree} t @param {{ a: string, b: string }} who */
export function apart(t, { a, b }) {
  const [p, q] = [t.person(a), t.person(b)];
  if (p === q) no('Choose two different people.');
  p.not = union(p.not, [refOf(q)]); q.not = union(q.not, [refOf(p)]);
  t.save();
}

/** Two dates and places of the same thing: one when they agree, with the more exact, or the first one and what else was said. strict: a more exact one that nothing says doesn't take the place of what was there. @param {Happening | undefined} a @param {Happening | undefined} b @param {boolean} strict @returns {[Happening | undefined, Happening | null]} */
function join(a, b, strict) {
  if (!a || !b) return [a ?? b, null];
  // A birth is better than a baptism, and the baptism is still something that happened.
  if (!!a.what !== !!b.what) return a.what ? [b, { ...a }] : [a, { ...b }];
  const [x, y] = [range(a.date), range(b.date)], inside = (/** @type {number[]} */ n, /** @type {number[]} */ m) => n[0] >= m[0] && n[1] <= m[1], starts = (/** @type {string | undefined} */ n, /** @type {string} */ m) => String(n).startsWith(m);
  const dates = !a.date || !b.date || a.date === b.date || starts(a.date, b.date) || starts(b.date, a.date) || (x && y && (inside(x, y) !== inside(y, x)));
  if (!dates || (a.place && b.place && bare(a.place) !== bare(b.place) && !bare(a.place).startsWith(bare(b.place)) && !bare(b.place).startsWith(bare(a.place)))) return [a, { ...b, what: undefined }];
  const exact = !a.date ? b : (strict && !b.sources?.length) || !b.date || a.date === b.date ? a : starts(b.date, a.date) || (x && y && inside(y, x) && !inside(x, y)) ? b : a, where = !a.place || (b.place && b.place.length > a.place.length) ? b : a, rough = exact === a ? b : a;
  // The source of a rough date doesn't say the exact one.
  const says = !rough.date || starts(exact.date, rough.date) ? union(a.sources, b.sources) : union(exact.sources, where.sources);
  return [full({ ...rough, ...exact, place: where.place ?? a.place, at: where.at ?? a.at ?? b.at, sources: says }), null];
}

/** Makes one of two. keep: whose name and number stay. drop: who becomes part of them. strict: for an agent, who can't settle what doesn't agree. Throws, and changes nothing, when they can't be the same person. @param {Tree} t @param {{ keep: string, drop: string, strict?: boolean }} who @returns {Person} */
export function merge(t, { keep, drop: gone, strict = false }) {
  const k0 = t.person(keep), g0 = t.person(gone);
  if (k0 === g0) no('Choose two different people.');
  if (strict) {
    const parts = (/** @type {Person} */ p) => bare(p.name).split(' ').filter((x) => x.length > 2);
    if (!parts(k0).some((x) => parts(g0).includes(x))) no(`${k0.name} and ${g0.name} have no name in common. If they are the same person, correct the name of one of them first, with its source.`);
    if (t.data.links.some((l) => l.grade === 'proven' && (l.child === gone || l.parent === gone))) no(`The person proved a link of ${g0.name}. Join them the other way round, or ask the person.`);
  }
  if (k0.sex && g0.sex && k0.sex !== g0.sex) no(`One of them is a man and the other a woman, so check who is who first.`);
  if (t.ancestors(keep).has(gone) || t.ancestors(gone).has(keep)) no('One of them is an ancestor of the other, so they can\'t be the same person.');
  const mine = refOf(k0), theirs = refOf(g0);
  if ((k0.with ?? []).includes(theirs) || (k0.life ?? []).some((e) => e.with === theirs)) no('They are a couple in the tree, so they can\'t be the same person.');
  const before = t.data;
  t.data = structuredClone(before);
  try {
    const d = t.data, k = d.people[keep], g = d.people[gone], extra = /** @type {Happening[]} */ ([]);
    for (const [part, other] of /** @type {const} */ ([['birth', '_BIRT'], ['death', '_DEAT']])) {
      const [one, left] = join(k[part], g[part], strict), say = (/** @type {Happening | undefined} */ e) => [e?.date, e?.place].filter(Boolean).join(', ');
      if (strict && left && !left.what) no(`They don't say the same about the ${part}: ${say(k[part])} and ${say(g[part])}. Correct the wrong one first, or they are two people.`);
      k[part] = one;
      if (left && (left.date || left.place)) extra.push({ id: t.newId('e'), ...full({ ...left, what: left.what ?? other, show: undefined }) });
    }
    if (!k.birth) delete k.birth; if (!k.death) delete k.death;
    const names = [bare(k.name) !== bare(g.name) && `Also: ${g.name}.`, k.notes, !k.notes?.includes(g.notes ?? '') && g.notes].filter(Boolean);
    Object.assign(k, full({ sex: k.sex ?? g.sex, surname: k.surname ?? (g.surname && k.name.includes(g.surname) ? g.surname : undefined), photo: k.photo ?? g.photo, notes: names.join('\n') || undefined, sources: union(k.sources, g.sources), with: union(k.with, g.with), not: union(k.not, g.not).filter((r) => r !== mine && r !== theirs), also: union(k.also, [theirs], g.also) }));
    k.sources ??= [];
    k.living = k.living && g.living;
    if (!k.living || !(k0.maybe && g0.maybe)) delete k.maybe;

    // The same wedding told twice is one wedding, for both of them.
    const same = (/** @type {Happening} */ e) => JSON.stringify([e.what, e.date ?? null, bare(e.place), e.with === theirs ? mine : e.with ?? null]), life = /** @type {Happening[]} */ ([]), dropped = new Map();
    for (const e of [...(k.life ?? []), ...(g.life ?? []), ...extra]) {
      const twin = life.find((x) => same(x) === same(e) && (!x.text || !e.text || x.text === e.text));
      if (!twin) { life.push(e); continue; }
      Object.assign(twin, full({ text: twin.text ?? e.text, at: twin.at ?? e.at, sources: union(twin.sources, e.sources) }));
      if (e.id !== twin.id) dropped.set(e.id, twin.id);
    }
    if (life.length) k.life = inOrder(life); else delete k.life;
    delete d.people[gone];

    // Whoever pointed at one points at the other.
    const turn = (/** @type {string[]} */ list) => union(list.map((r) => (r === theirs ? mine : r)));
    for (const p of Object.values(d.people)) {
      if (p.with) p.with = turn(p.with);
      if (p.not && p !== k) p.not = turn(p.not);
      if (p.life?.some((e) => e.with === theirs)) {
        for (const e of p.life) if (e.with === theirs) e.with = mine;
        const kept = /** @type {Happening[]} */ ([]);
        for (const e of p.life) { const i = kept.findIndex((x) => same(x) === same(e) && e.with === mine && (!x.text || !e.text || x.text === e.text)); if (i < 0) kept.push(e); else if (dropped.has(kept[i].id)) kept[i] = { ...e, sources: union(e.sources, kept[i].sources) }; }
        p.life = kept.map((e) => (e.sources && !e.sources.length ? (({ sources, ...x }) => x)(e) : e));
      }
    }
    for (const x of [...(d.pictures ?? []), ...(d.branches ?? [])]) if (x.people) x.people = turn(x.people);
    if (d.root === gone) d.root = keep;

    // Parents and children. What the person proved comes first, then what was already here.
    const moved = d.links.filter((l) => l.child === gone || l.parent === gone).map((l) => ({ ...l, child: l.child === gone ? keep : l.child, parent: l.parent === gone ? keep : l.parent }));
    d.links = d.links.filter((l) => l.child !== gone && l.parent !== gone);
    for (const l of moved.sort((x, y) => RANK[sureOf(x)] - RANK[sureOf(y)])) {
      const old = t.link(l.child, l.parent);
      if (old) { const [good, weak] = RANK[sureOf(l)] < RANK[sureOf(old)] ? [l, old] : [old, l]; Object.assign(old, { ...weak, ...good, said: good.said, sources: union(old.sources, l.sources) }); continue; }
      const taken = l.grade !== 'lead' && t.taken(l.child, d.people[l.parent]);
      if (taken && l.grade === 'proven') no(`${taken} The person proved both, so these can't be the same person.`);
      d.links.push(taken ? { ...l, grade: 'lead', why: `${taken} ${l.why ?? ''}`.trim() } : l);
    }
    // A family that was already impossible doesn't stop this. A new impossible one does.
    const wrongs = (/** @type {Family} */ tree, /** @type {string[]} */ ids) => new Map(tree.links.filter((l) => l.grade !== 'lead' && (ids.includes(l.child) || ids.includes(l.parent))).map((l) => /** @type {const} */ ([[l.child, l.parent].map((x) => (x === gone ? keep : x)).join('>'), t.impossible(tree.people[l.child], tree.people[l.parent])])).filter(([, w]) => w)), old = wrongs(before, [keep, gone]);
    for (const [pair, wrong] of wrongs(d, [keep])) if (!old.has(pair)) no(`${wrong} So these two can't be the same person, or a date is wrong.`);
    if (t.loops(keep)) no('That would make somebody their own ancestor.');
    t.log({ type: 'merged', name: k.name, other: g0.name });
    t.save();
    return k;
  } catch (e) { t.data = before; throw e; }
}
