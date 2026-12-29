// What the family says, as conversations. Each note is locked on its own, so the thread is put together here, after they're open.
// is: 'me' says who somebody is in the tree, 'fix' says that something is wrong, and 'done' that whoever keeps the tree has settled it. to: the first note of the thread.
// own: our server checked that it comes from whoever keeps the tree. The rest is what each person says about themselves.

/** @typedef {import('./types.ts').Note} Note */
/** @typedef {{ id: string, first: Note, answers: Note[], fix: boolean, done: boolean, last: string }} Thread */

/** Conversations, the ones that wait first, and the newest of each kind on top. @param {Note[]} notes @returns {Thread[]} */
export function threads(notes) {
  const said = notes.filter((n) => n.is !== 'me').sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)), all = new Map();
  // An answer to something that was deleted stands on its own.
  for (const n of said) { const t = all.get(n.to); if (t) t.answers.push(n); else if (n.is !== 'done') all.set(n.id, { id: n.id, first: n, answers: [] }); }
  return [...all.values()].map((t) => {
    const end = t.answers.at(-1);
    // Only whoever keeps the tree settles it, and a new answer opens it again.
    return { ...t, answers: t.answers.filter((n) => n.text), fix: t.first.is === 'fix', done: !!end?.own && end.is === 'done', last: (end ?? t.first).at };
  }).sort((a, b) => Number(a.done) - Number(b.done) || (a.last < b.last ? 1 : -1));
}
/** Who has said who they are, once each. @param {Note[]} notes */
export const inside = (notes) => [...new Set(notes.filter((n) => n.is === 'me' && n.person).map((n) => n.person))];
/** What a conversation is about, besides a person. @param {Note['on']} a @param {Note['on']} b */
export const sameThing = (a, b) => !!a && !!b && a.what === b.what && (a.id && b.id ? a.id === b.id : a.title === b.title);
