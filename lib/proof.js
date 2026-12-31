import { born, died } from './years.js';

// What a claim stands on. The page and the rules ask the same question here, so they can't answer it differently.

/** A file somebody brought is their word, not a source we have seen. A web page only counts once it was opened. */
const KINDS = ['record', 'memory', 'web'];
/** A source that brings its page is a record: the page is there for anybody to read. scan: the page is in the pictures, as in a shared tree. */
const kindOf = (s) => (!s || (s.kind === 'web' && s.unopened) ? null : s.kind === 'file' ? (s.page || s.scan ? 'record' : null) : s.kind);
export const best = (ids, sources) => KINDS.find((k) => (ids ?? []).some((id) => kindOf(sources[id]) === k)) ?? null;
/**
 * How sure a parent is: 'proven' by a document, 'family' when somebody in the family knew them and says so, 'probable' or 'lead'.
 * A link the family knows is kept as probable, said by the family: without a document it still counts as something to look for.
 */
export const sureOf = (l) => (l.grade === 'probable' && l.said === 'family' ? 'family' : l.grade);
/** The surest first. */
export const RANK = { proven: 0, family: 1, probable: 2, lead: 3 };
/** Whether anybody today can have known them, or heard about them from somebody who did. */
export const inMemory = (p, year = new Date().getFullYear()) => !(died(p)?.[1] < year - 100) && !(born(p)?.[1] < year - 180);
/** Says which sources have their page among the pictures. */
export const withScans = (data) => { for (const p of data.pictures ?? []) if (p.paper && data.sources[p.paper]) data.sources[p.paper].scan = true; return data; };

/** The importer's own note about the file isn't something the file cites. */
export const cites = (ids, sources) => (ids ?? []).some((id) => sources[id] && !(sources[id].kind === 'file' && /^Imported on/.test(sources[id].says)));

/**
 * What a date, a place or anything else that happened stands on: 'record', 'memory' or 'web'. 'person' when only the person as a whole
 * has sources, so we don't know which one says it. 'file' when somebody's file or an unopened page names a source that nobody has seen here.
 * null when nothing does, and then the page has to say so.
 */
export function standing(event, person, sources) {
  if (!event?.date && !event?.place && !event?.text) return undefined;
  return best(event.sources, sources) ?? (cites(event.sources, sources) ? 'file' : best(person?.sources, sources) ? 'person' : cites(person?.sources, sources) ? 'file' : null);
}
