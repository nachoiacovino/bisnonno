// The big parts of the page, which come when somebody needs them. The introduction is ready without them.
import type { Family, Lang, Note } from '@/lib/types';

export const ready = {
  /** Draws the tree and everything around it. */
  viewer: () => import('./viewer'),
  /** Reads a file from another program. */
  reader: () => import('@/lib/import.js'),
  /** Locks and opens a shared tree. */
  vault: () => import('@/lib/vault.js'),
  /** Changes a tree by the app's rules. */
  rules: async () => { const [{ Tree }, { merge, apart }] = await Promise.all([import('@/lib/tree.js'), import('@/lib/merge.js')]); return { Tree, merge, apart }; },
  /** The invented family, with its photos and what its relatives say. */
  sample: async (lang: Lang) => {
    const [family, notes, { pages }, es] = await Promise.all([import('@/demo/family.json'), import('@/demo/comments.json'), import('@/demo/pages'), lang === 'es' ? import('@/demo/es.json') : null]), words = new Map(Object.entries(es?.default ?? {}));
    // A copy, with every text in the language of whoever is reading.
    const said = <V,>(x: V) => JSON.parse(JSON.stringify(x), (_, v: unknown) => (typeof v === 'string' ? words.get(v) ?? v : v)) as unknown;
    return { family: said(family.default) as Family, notes: said(notes.default) as Note[], pages };
  },
};
/** Brings the drawing while nothing else is going on, so a tree opens at once. */
export const soon = () => { const go = () => { void ready.viewer(); void ready.reader(); }; if ('requestIdleCallback' in globalThis) requestIdleCallback(go, { timeout: 4000 }); else setTimeout(go, 1500); };
