// The file somebody has open, kept in their own browser while they go to Google and back, so they don't have to choose it again.
// It's only for the tab that left it: on a shared computer, nobody else's account ever picks it up. It goes away once it's in the account, or after two hours.

/** Something they put right before leaving. merge: a stays and b goes. apart: they're two people. */
export interface Did { what: 'merge' | 'apart'; a: string; b: string }
/** link: they wanted one for their family. save: they only wanted to keep the tree. */
export type Why = 'link' | 'save';
export interface Waiting {
  id: string; at: number; why: Why;
  file: ArrayBuffer; name: string; title: string; root: string | null; did: Did[];
  /** The page where it was open, to go back to. */
  from: string;
}

const TAB = 'bisnonno-waiting', LONG = 2 * 3_600_000;
const done = <V>(r: IDBRequest<V>) => new Promise<V>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function open() {
  const r = indexedDB.open('bisnonno', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('waiting', { keyPath: 'id' }); };
  return done(r);
}
/** work: what to do with the shelf. It counts once it's really written. */
async function shelf<V>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => Promise<V>): Promise<V> {
  const db = await open();
  try {
    const t = db.transaction('waiting', mode), ended = new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onabort = () => no(t.error); }), [out] = await Promise.all([work(t.objectStore('waiting')), ended]);
    return out;
  } finally { db.close(); }
}
const mine = () => { try { return sessionStorage.getItem(TAB); } catch { return null; } };

/** Throws when this browser can't keep it, so nobody leaves and loses their tree. */
export async function leave(w: Omit<Waiting, 'id' | 'at'>) {
  const id = crypto.randomUUID(), was = mine();
  await shelf('readwrite', async (s) => { if (was) s.delete(was); await done(s.put({ ...w, id, at: Date.now() })); });
  sessionStorage.setItem(TAB, id);
}
/** What this tab left, if it did. Whatever was left too long ago, by any tab, goes away. */
export async function waiting(): Promise<Waiting | null> {
  const id = mine();
  try {
    return await shelf('readwrite', async (s) => {
      const all = (await done(s.getAll())) as Waiting[], fresh = (w: Waiting) => Date.now() - w.at < LONG;
      for (const w of all) if (!fresh(w)) s.delete(w.id);
      return all.find((w) => w.id === id && fresh(w)) ?? null;
    });
  } catch { return null; }
}
/** It arrived, or they don't want it any more. */
export async function taken() {
  const id = mine();
  if (!id) return;
  try { sessionStorage.removeItem(TAB); await shelf('readwrite', async (s) => { await done(s.delete(id)); }); } catch { /* it goes away by itself */ }
}
