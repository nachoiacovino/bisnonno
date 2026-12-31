// @ts-check
// Used by the app and by the website, so nothing here needs Node.
/** Something the rules don't allow. What it says is for whoever asked. */
export class Refused extends Error {}
/** @param {string} why @returns {never} */
export function no(why) { throw new Refused(why); }
/** What somebody wrote, without the spaces around it, or nothing. @param {unknown} v */
export const text = (v, max = 2000) => (v == null ? undefined : String(v).trim().slice(0, max) || undefined);
/** To compare what somebody wrote: without accents or capitals. @param {unknown} s */
export const fold = (s) => String(s ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
/** The same, and only letters and numbers count. @param {unknown} s */
export const bare = (s) => fold(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Everything in any of the lists, once. @template V @param {(V[] | false | null | undefined)[]} lists @returns {V[]} */
export const union = (...lists) => [...new Set(lists.flatMap((x) => x || []))];
/** The new one says the same as the old, or a bit more: 1881 and then 1881-03-12. @param {string | undefined} was @param {string | undefined} now */
export const agrees = (was, now) => !was || String(now ?? '').startsWith(was);
/** A list for each key, in the order they come. @template X, K, V @param {Iterable<X>} list @param {(x: X) => K} key @param {(x: X) => V} value @returns {Map<K, V[]>} */
export function group(list, key, value) {
  /** @type {Map<K, V[]>} */
  const all = new Map();
  for (const x of list) { const k = key(x), was = all.get(k); if (was) was.push(value(x)); else all.set(k, [value(x)]); }
  return all;
}
/** Does something with every item, a few at a time. The first one that fails stops the rest, once those already going are over. @template X @param {Iterable<X>} list @param {number} many @param {(x: X) => Promise<unknown>} work */
export async function each(list, many, work) {
  const left = [...list], failed = /** @type {unknown[]} */ ([]);
  await Promise.all(Array.from({ length: many }, async () => { for (let x; left.length;) try { x = /** @type {X} */ (left.shift()); await work(x); } catch (e) { failed.push(e); left.length = 0; } }));
  if (failed.length) throw failed[0];
}
/** What a file or a comment knows somebody by. It outlives a newer file. @param {{ ref?: string, id: string }} p */
export const refOf = (p) => p.ref ?? p.id;
