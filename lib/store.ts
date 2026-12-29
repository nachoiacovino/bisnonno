import { useSyncExternalStore } from 'react';

/** What a page knows, outside React, so that what arrives from far away can change it. Screens read it with useStore. */
export function createStore<S extends object>(first: S) {
  let now = first;
  const ears = new Set<() => void>();
  return {
    get: () => now,
    set(change: Partial<S>) { now = { ...now, ...change }; for (const f of ears) f(); },
    subscribe(f: () => void) { ears.add(f); return () => { ears.delete(f); }; },
  };
}
export type Store<S extends object> = ReturnType<typeof createStore<S>>;
/** pick has to give back something kept, not something made on the spot, or the screen never rests. */
export const useStore = <S extends object, V>(store: Store<S>, pick: (s: S) => V): V => useSyncExternalStore(store.subscribe, () => pick(store.get()), () => pick(store.get()));

/** Remembers the answer for each family. A change makes a new family, so an old answer never comes back. */
export function once<K extends object, V>(work: (of: K) => V) {
  const known = new WeakMap<K, V>();
  return (of: K): V => { if (!known.has(of)) known.set(of, work(of)); return known.get(of) as V; };
}
