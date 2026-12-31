// What a date says, as years, and what can't be true. The importer, the rules and the page all ask here, so they never disagree.
import { bare, group } from './shared.js';

const AROUND = 5;
const last = (list) => list[list.length - 1];
/** "44 BC" is -44. */
const before0 = (d) => { const m = /\b(\d{1,4})\s*B\.?\s?C\b/i.exec(d); return m ? -Number(m[1]) : null; };
/** Trees made before we turned these into our own years: the year is the calendar's. */
function foreign(d) {
  const m = /\((hebrew|french(?:[ _]r)?) calendar\)$/i.exec(d), n = m && Number(last(d.slice(0, m.index).match(/\d+/g) ?? []));
  return !n ? null : /^h/i.test(m[1]) ? (n > 3760 ? [n - 3761, n - 3760] : null) : n < 20 ? [n + 1791, n + 1792] : null;
}

/** The year of a date, or null. For "between 1884 and 1886" it's the first one. */
export function year(d) {
  if (!d) return null;
  const bc = before0(d) ?? foreign(d)?.[1];
  if (bc != null) return bc;
  const m = /\b(\d{4})\b/.exec(d);
  return m ? Number(m[1]) : null;
}
/** The same, to read: 1881, or 44 BC. */
export const yearText = (d) => { const y = year(d); return y == null ? undefined : y < 0 ? `${-y} BC` : String(y); };

/** The first and last year a date can mean. "before 1850" has no first one, so nobody is called impossible because of it. */
export function range(d) {
  if (!d) return null;
  const other = before0(d) === null && foreign(d);
  if (other) return other;
  // What's in brackets explains the date. It isn't another date, unless there's nothing else.
  const bare = d.replace(/\s*\([^()]*\)/g, ''), s = year(bare) === null ? d : bare, y = year(s);
  if (y === null) return null;
  if (/^(before|bef\b|until)/i.test(s)) return [-Infinity, y];
  if (/^(after|aft\b|since)/i.test(s)) return [y, Infinity];
  const all = before0(s) === null ? [...s.matchAll(/\b(\d{4})(?:\/(\d{1,4}))?\b/g)].flatMap((m) => (m[2] ? [Number(m[1]), Number(m[1]) + 1] : [Number(m[1])])) : [y];
  const loose = /^(1|2)?\d{0,2}[\d/ .-]*$/.test(s) || /^(between|from) /.test(s) || (/^\d{1,2} [A-Za-z]{3,9}\.? \d{4}/.test(s)) ? 0 : AROUND;
  return [Math.min(...all) - loose, Math.max(...all) + loose];
}

/** When somebody was born. A baptism only says it was before. */
export const born = (p) => { const r = range(p.birth?.date); return r && p.birth.what ? [-Infinity, r[1]] : r; };
/** When somebody died. A burial says it was before, and not long before. */
export const died = (p) => { const r = range(p.death?.date); return r && p.death.what ? [r[0] - 1, r[1]] : r; };

/** Why these two can't be parent and child, or null. Only when no reading of the dates fits. */
export function misfit(child, parent) {
  const c = born(child), p = born(parent), d = died(parent), F = parent.sex === 'F';
  const older = c && p && year(child.birth.date) - year(parent.birth.date);
  if (older < 0 && c[1] - p[0] < 12) return `${parent.name} was born ${-older} ${older === -1 ? 'year' : 'years'} later.`;
  if (c && p && (c[1] - p[0] < 12 || c[0] - p[1] > (F ? 60 : 95))) return `${parent.name} would have been ${year(child.birth.date) - year(parent.birth.date)} years old.`;
  // A father can die before the birth. A mother can't.
  if (c && d && c[0] - d[1] > (F ? 0 : 1)) return `${parent.name} died in ${yearText(parent.death.date)}, before the birth.`;
  return null;
}

/** What can't be right about somebody, or is very rare. parents: the ones in the tree. */
export function doubts(p, today = new Date().getFullYear(), parents = []) {
  const b = born(p), d = died(p), out = [], weddings = (p.life ?? []).filter((e) => e.what === 'MARR').map((e) => range(e.date)).filter(Boolean);
  if (b && d && d[1] < b[0]) out.push('The death is before the birth.');
  if (b && d && d[0] - b[1] > 110) out.push(`They would have lived ${d[0] - b[1]} years.`);
  if (b && weddings.some((w) => w[1] - b[0] < 12)) out.push('There is a wedding before the age of 12.');
  if (d && weddings.some((w) => w[0] > d[1])) out.push('There is a wedding after the death.');
  if ([b, d, ...weddings].some((r) => r && r[0] > today && r[0] !== Infinity)) out.push('A date is in the future.');
  // Somebody can be baptised late, so this doesn't take a parent away.
  const water = p.birth?.what && range(p.birth.date);
  if (water) for (const x of parents) { const from = born(x), to = died(x); if ((to && water[0] - to[1] > 1) || (from && water[1] - (Number.isFinite(from[0]) ? from[0] : from[1]) < 12)) out.push(`The baptism doesn't fit with the dates of ${x.name}.`); }
  return out;
}

/** A life in order of time. Something without a year stays after what came before it. */
export function inOrder(life) {
  let last = 0;
  const at = new Map(life.map((e) => [e, last = year(e.date) ?? last]));
  return life.sort((a, b) => at.get(a) - at.get(b));
}
/** People who are probably there twice: the same whole name and the same day or year of birth. Returns [[id, id], …]. */
export function twins(people) {
  const all = Object.values(people).filter((p) => year(p.birth?.date) !== null && !p.birth.what && bare(p.name).includes(' ')), seen = group(all, (p) => `${bare(p.name)} ${year(p.birth.date)}`, (p) => p);
  // Two whole dates that differ are two cousins with the same name.
  const same = (a, b) => a.birth.date === b.birth.date || !/^\d{4}-/.test(a.birth.date) || !/^\d{4}-/.test(b.birth.date);
  return [...seen.values()].flatMap(([first, ...rest]) => rest.filter((p) => same(first, p)).map((p) => [first.id, p.id]));
}
