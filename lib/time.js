// @ts-check
/** @import { Family, Happening, Person } from './types.ts' */
// What happened in a family, as a list: the same event once, however many people it happened to.
import { group, refOf } from './shared.js';
import { year } from './years.js';

/** @typedef {{ people: Person[], event: Happening }} Row */
export const yearOf = (/** @type {Happening | undefined} */ e) => year(e?.date);
const ALONE = /^(BIRT|DEAT|BURI|CREM)$/;

/**
 * list: [{ person, event }]. Returns [{ people, event }] in order of time.
 * A wedding, or the baptism of a child, is one thing that happened to two people. A birth or a death is always somebody's own.
 * @param {Family} family @param {{ person: Person, event: Happening }[]} list @returns {Row[]}
 */
export function together(family, list) {
  /** @type {Map<string | symbol, Row>} */
  const out = new Map(), kids = group(family.links.filter((l) => l.grade !== 'lead'), (l) => l.parent, (l) => family.people[l.child]);
  for (const { person, event: e } of list) {
    // "Lived here when a child was born" says nothing new next to the birth.
    if (e.what === 'RESI' && (kids.get(person.id) ?? []).some((c) => c.birth?.date === e.date && c.birth?.at === e.at && list.some((x) => x.person === c))) continue;
    const key = ALONE.test(e.what ?? '') ? Symbol('own') : JSON.stringify([e.what, e.date, e.at ?? e.place, e.text, e.what === 'MARR' ? [refOf(person), e.with].sort() : null]);
    const was = out.get(key);
    if (!was) out.set(key, { people: [person], event: e }); else if (!was.people.includes(person)) was.people.push(person);
  }
  // The family can know the order of things that go without a date: sort says it.
  const told = (/** @type {Row} */ x) => x.event.sort ?? 0;
  return [...out.values()].sort((a, b) => (told(a) && told(b) && told(a) - told(b)) || (yearOf(a.event) ?? 9999) - (yearOf(b.event) ?? 9999) || String(a.event.date ?? '').localeCompare(String(b.event.date ?? '')) || told(a) - told(b));
}

/** Everything with a year. only: a Set of ids, or nothing for everybody. @param {Family} family @param {Set<string>} [only] */
export function timeline(family, only) {
  const all = [];
  for (const p of Object.values(family.people)) if (!p.living && (!only || only.has(p.id))) for (const e of [p.birth && { what: 'BIRT', ...p.birth }, ...(p.life ?? []), p.death && { what: 'DEAT', ...p.death }]) if (e && yearOf(e)) all.push({ person: p, event: e });
  return together(family, all);
}
