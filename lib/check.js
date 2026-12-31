// @ts-check
/** @import { Family, Link } from './types.ts' */
// What somebody should look at in a file they brought: the weakest steps of their own line, and what can't be right. It only looks. The page is components/shared/check.tsx.
import { cites } from './proof.js';
import { group } from './shared.js';
import { doubts, misfit } from './years.js';

/** Trees that anybody can write in or copy from, by the names the programs give them as a source. A tree is a clue, never a document. */
const TREES = /\b(public|private|ancestry|community) (member|family) (stories and )?trees?\b|\bone ?world ?tree\b|\bworld family tree\b|\bfamilysearch family tree\b|\bmyheritage family trees?\b|\bgeneanet (community )?trees?\b|\btrees index\b|\bwikitree\b|\bgeni(\.com)?\b|\b(ancestral|pedigree resource) file\b/i;
const isTree = (/** @type {{ title?: string }} */ s) => TREES.test(s.title ?? '');

/**
 * What the file has behind somebody's parents:
 * 'link' when a source is given for the parents themselves, 'person' when there's one about the child and nobody says if it names the parents
 * (most programs only keep them there), 'tree' when it's only other people's trees, or 'nothing'.
 * @param {Link} link @param {Family} data
 */
export function behind(link, data) {
  const real = (/** @type {string[] | undefined} */ ids) => (ids ?? []).map((id) => data.sources[id]).filter((s) => s && cites([s.id], data.sources)), own = real(link.sources), about = real(data.people[link.child].sources);
  if (link.said === 'proven' || link.said === 'family' || own.some((s) => !isTree(s))) return 'link';
  return about.some((s) => !isTree(s)) ? 'person' : own.length || about.length ? 'tree' : 'nothing';
}
const WEAKEST = /** @type {const} */ (['nothing', 'tree', 'person', 'link']);

/**
 * line: each ancestor whose parents are in the tree, closest first, with what's behind that step and how many ancestors are above it: if the step is wrong, none of them is theirs.
 * impossible: parents the dates don't allow. others: people with more than one father or mother in the file. dates: what can't be right about somebody.
 * @param {Family} data
 */
export function check(data, today = new Date().getFullYear()) {
  const up = group(data.links.filter((l) => l.grade !== 'lead'), (l) => l.child, (l) => l);
  const above = (/** @type {string} */ id) => { const seen = new Set([id]); for (const x of seen) for (const l of up.get(x) ?? []) seen.add(l.parent); return seen.size - 1; };
  /** @type {{ child: string, parents: string[], g: number, on: (typeof WEAKEST)[number], above: number }[]} */
  const line = [];
  const ring = new Map(data.root && data.people[data.root] ? [[data.root, 0]] : []);
  // A Map goes on while it grows, so this is one generation after another.
  for (const [id, g] of ring) {
    const links = up.get(id);
    if (!links) continue;
    for (const l of links) if (!ring.has(l.parent)) ring.set(l.parent, g + 1);
    const all = links.map((l) => behind(l, data));
    line.push({ child: id, parents: links.map((l) => l.parent), g, on: WEAKEST.find((x) => all.includes(x)) ?? 'nothing', above: above(id) });
  }
  /** @type {{ child: string, parent: string, why?: string }[]} */
  const impossible = [], others = /** @type {Set<string>} */ (new Set());
  for (const l of data.links) if (l.grade === 'lead') {
    if (/Your file has other parents/.test(l.why ?? '')) others.add(l.child);
    // Any other lead is somebody's own doubt, which isn't a mistake.
    else if (/their own ancestor/.test(l.why ?? '') || (!/Marked as "|was disproven/.test(l.why ?? '') && misfit(data.people[l.child], data.people[l.parent]))) impossible.push({ child: l.child, parent: l.parent, why: l.why });
  }
  return {
    line, impossible,
    others: [...others].map((id) => ({ child: id, parents: data.links.filter((l) => l.child === id).map((l) => l.parent) })),
    dates: Object.values(data.people).flatMap((p) => doubts(p, today, (up.get(p.id) ?? []).map((l) => data.people[l.parent])).map((why) => ({ id: p.id, why }))),
  };
}

/** The invented family is well researched, so the page that checks a file shows it with some of that taken away, and one date wrong. @param {Family} data */
export function spoil(data) {
  const d = structuredClone(data), { line } = check(d), strip = (/** @type {string} */ id, /** @type {string[]} */ sources) => { d.people[id].sources = sources; for (const l of d.links) if (l.child === id && l.grade !== 'lead') { l.sources = []; delete l.said; } };
  d.sources.s0 = { id: 's0', kind: 'web', title: 'Public Member Trees', says: 'Public Member Trees' };
  const [, near, next, far] = line.map((x) => x.child);
  if (near) strip(near, []);
  if (next) strip(next, ['s0']);
  // The way most programs keep it: the paper is there, but next to the person.
  if (far) strip(far, [...new Set([...d.people[far].sources, ...d.links.filter((l) => l.child === far).flatMap((l) => l.sources)])]);
  const old = line.map((x) => d.people[x.child]).findLast((p) => /^\d{4}/.test(p.birth?.date ?? '') && p.death?.date);
  if (old?.death && old.birth?.date) old.death.date = String(Number(old.birth.date.slice(0, 4)) + 130);
  return d;
}
