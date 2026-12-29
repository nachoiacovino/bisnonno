import { once } from './store';
import type { Family, Person } from './types';

/** What a file or a comment knows somebody by. It outlives a newer file. */
export const keyOf = (p: Person) => p.ref ?? p.id;
const byKey = once((f: Family) => {
  const all = new Map<string, Person>(), people = Object.values(f.people);
  // Two entries that became one keep both names.
  for (const p of people) for (const k of p.also ?? []) all.set(k, p);
  for (const p of people) all.set(keyOf(p), p);
  return all;
});
export const whoIs = (f: Family, key?: string | null) => (key ? byKey(f).get(key) : undefined);
