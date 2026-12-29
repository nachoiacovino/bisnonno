// The big parts of the page, which come when somebody needs them. The introduction is ready without them.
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
  sample: async () => { const [family, notes, { pages }] = await Promise.all([import('@/demo/family.json'), import('@/demo/comments.json'), import('@/demo/pages')]); return { family: family.default, notes: notes.default, pages }; },
};
/** Brings the drawing while nothing else is going on, so a tree opens at once. */
export const soon = () => { const go = () => { void ready.viewer(); void ready.reader(); }; if ('requestIdleCallback' in globalThis) requestIdleCallback(go, { timeout: 4000 }); else setTimeout(go, 1500); };
