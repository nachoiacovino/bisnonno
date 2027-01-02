// @ts-check
/** @import { Family, Happening, Link, Person, Second, Source, Stored, Sure, Task } from './types.ts' */
// The family and its rules. It keeps everything in memory: family.js saves it in a folder, and the website in a database.
import { sureOf } from './proof.js';
import { compare } from './second.js';
import { born, died, misfit, year } from './years.js';
import { agrees, fold, group, no, Refused, text, union } from './shared.js';

export { Refused, year };

/** @type {Stored} */
export const EMPTY = { version: 1, root: null, next: 1, people: {}, links: [], sources: {}, tasks: [] };
/** More people than this and the model gets the closest ones first. */
const LARGE = 120;
/** The model gets this much of somebody's notes. What's after it stays, whatever the model writes. */
const SHORT = 2000;
const none = (/** @type {unknown} */ r) => /^(none|not found|nothing|no|0|no results?)\.?$/i.test(String(r).trim());

/** One address and nothing else: it goes into a link that opens their email. */
const EMAIL = /^[^\s@,;:<>?&"()]+@[^\s@,;:<>?&"()]+\.[^\s@,;:<>?&"()]+$/;
/** Something for the person to do, with everything they need to do it. @param {Partial<Record<'kind' | 'title' | 'details' | 'url' | 'message' | 'translation' | 'to' | 'to_name' | 'subject' | 'found', string>>} a @returns {Omit<Task, 'id'>} */
function asTask({ kind, title, details, url, message, translation, to, to_name, subject, found }) {
  const name = text(title, 200);
  if (!name || !(text(details) || text(message))) no('A task needs a title and what to do.');
  const web = /^https?:\/\//.test(url ?? '') ? url : undefined, t = { kind: kind === 'relative' || kind === 'letter' ? kind : /** @type {const} */ ('open'), title: name, details: text(details), url: web, message: text(message, 6000), translation: text(translation, 6000) };
  if (t.kind !== 'letter') return t;
  if (!text(to_name) || !text(subject) || !t.message) no('A letter needs who it goes to (to_name), its subject and the whole message, ready to send.');
  if (text(to) && !EMAIL.test(text(to) ?? '')) no('to is one email address, such as statocivile@comune.example.it.');
  if (text(to) && !text(found)) no('Say in found where that address is published: the page you opened, or research_guide. Never guess an address.');
  if (!text(to) && !web) no('Without an email address, give in url the page where it can be sent.');
  return { ...t, to: text(to, 200), to_name: text(to_name, 200), subject: text(subject, 200)?.replace(/\s+/g, ' '), found: text(found, 500) };
}

export class Tree {
  /** @typedef {{ at: string, role: 'user' | 'assistant', text: string, pages?: string[] }} Message */
  /** @typedef {{ at?: string, type: string } & Record<string, unknown>} Row */
  /** @param {{ data?: Stored, chat?: Message[], rows?: Row[], pages?: Iterable<string> }} [kept] */
  constructor({ data = structuredClone(EMPTY), chat = [], rows = [], pages = [] } = {}) {
    this.chat = chat;
    this.data = data; this.rows = rows; this.pages = new Set(pages);
    this.#number();
  }
  /** @param {{ data: Stored, rows: Row[], pages: Iterable<string> }} kept */
  load({ data, rows, pages }) { this.data = data; this.rows = rows; this.pages = new Set(pages); this.#number(); }
  /** Files bring stories, pictures and events without a name of their own. Each gets one, always the same, so it can be changed later. */
  #number() {
    for (const [part, prefix] of /** @type {const} */ ([['pictures', 'm'], ['stories', 'h'], ['questions', 'q'], ['branches', 'b'], ['searched', 'w']])) for (const x of this.data[part] ?? []) x.id ??= this.newId(prefix);
    // The order somebody chose. The ones without a place in it stay after, as they came.
    for (const list of [this.data.pictures, this.data.stories, this.data.questions, this.data.branches]) if (list?.some((x) => x.pos)) list.sort((a, b) => (a.pos ?? Infinity) - (b.pos ?? Infinity) || 0);
    for (const p of Object.values(this.data.people)) for (const e of p.life ?? []) e.id ??= this.newId('e');
  }

  // Where it is kept decides what these do.
  save() {}
  saveChat() {}
  /** @param {Row} _row */
  saveRow(_row) {}
  /** @param {string} _id @param {Uint8Array} _bytes */
  savePage(_id, _bytes) {}
  /** A copy from before each round of changes. */
  snapshot() {}
  /** The whole tree is about to be replaced. Says where the old one is. @returns {string | null} */
  setAside() { return null; }
  /** The bytes of a page. @param {string} id @returns {Promise<Uint8Array | null | undefined>} */
  async readPage(id) { throw new Refused(`${id} is not a page.`); }

  /** @param {Omit<Message, 'at'>} message */
  say(message) { this.chat.push({ at: new Date().toISOString(), ...message }); this.saveChat(); }

  /** @param {string} prefix */
  newId(prefix) { return `${prefix}${this.data.next++}`; }
  /** @param {string} id @returns {Person} */
  person(id) { return Object.hasOwn(this.data.people, id) ? this.data.people[id] : no(`There is no person ${id}.`); }
  /** @param {string} child @param {string} parent */
  link(child, parent) { return this.data.links.find((l) => l.child === child && l.parent === parent); }
  /** Only those that are here. @param {string[]} [ids] */
  sources(ids = []) { for (const s of ids) if (!Object.hasOwn(this.data.sources, s)) no(`There is no source ${s}. Save it with add_source first.`); return [...new Set(ids)]; }

  /** @param {{ id?: string, name?: string, sex?: string, birth?: Happening, death?: Happening, living?: boolean, notes?: string, sources?: string[], is_root?: boolean }} a @returns {Person} */
  savePerson({ id, name, sex, birth, death, living, notes, sources, is_root }) {
    const old = id ? this.person(id) : null;
    if (!old && !text(name)) no('A new person needs a name, even a partial one.');
    if (!old) {
      const twin = Object.values(this.data.people).find((p) => fold(p.name) === fold(name)
        && (!birth?.date || !p.birth?.date || year(p.birth.date) === year(birth.date))
        && (!death?.date || !p.death?.date || year(p.death.date) === year(death.date)));
      if (twin) no(`${twin.name} already exists as ${twin.id}. Update that person with id "${twin.id}", or give a different birth or death year if this is somebody else with the same name.`);
    }
    // Sources belong to what they say. A new date doesn't keep the sources of the old one.
    const event = (/** @type {Happening | undefined} */ now, /** @type {Happening | undefined} */ was) => {
      if (!now) return was;
      const date = text(now.date, 60) ?? was?.date, place = text(now.place, 200) ?? was?.place, same = agrees(was?.date, date) && agrees(was?.place, place);
      const says = union(same && was?.sources, this.sources(now.sources)), at = now.at ?? (place === was?.place ? was?.at : undefined);
      return { date, place, ...(at && { at }), ...(was?.sort && { sort: was.sort }), ...(was?.show && { show: true }), ...((now.what ?? (text(now.date) ? null : was?.what)) && { what: now.what ?? was?.what }), ...(says.length && { sources: says }) };
    };
    const called = text(name, 200) ?? old?.name ?? '';
    /** @type {Person} */
    const p = {
      id: old?.id ?? this.newId('p'), name: called, sex: sex === 'M' || sex === 'F' ? sex : old?.sex,
      birth: event(birth, old?.birth), death: event(death, old?.death), living: living ?? old?.living ?? false,
      notes: text(notes) ? [text(notes), old?.notes?.slice(SHORT)].filter(Boolean).join('') : old?.notes, photo: old?.photo, ref: old?.ref, ...(old?.also && { also: old.also }), ...(old?.life && { life: old.life }), ...(old?.with && { with: old.with }), ...(old?.surname && called.includes(old.surname) && { surname: old.surname }), ...(old?.not && { not: old.not }), ...(old?.maybe && living === undefined && { maybe: true }), sources: union(old?.sources, this.sources(sources), this.sources(birth?.sources), this.sources(death?.sources)),
    };
    if (p.death?.date) p.living = false;
    if (!p.living) delete p.maybe;
    const [b, d] = [born(p), died(p)];
    if (b && d && d[1] < b[0]) no('That death is before the birth.');
    // A new date can make somebody already in the tree impossible.
    if (old) for (const l of this.data.links) if (l.grade !== 'lead' && (l.child === p.id || l.parent === p.id)) {
      const [c, q] = l.child === p.id ? [p, this.data.people[l.parent]] : [this.data.people[l.child], p], wrong = this.impossible(c, q), before = l.child === p.id ? this.impossible(old, q) : this.impossible(c, old);
      if (wrong && !before) no(`${wrong} They are parent and child in the tree, so check which is wrong before you save this.`);
    }
    this.data.people[p.id] = p;
    if (is_root || !this.data.root) this.data.root = p.id;
    this.save();
    return p;
  }

  /** @param {{ child: string, parent: string, grade: string, why?: string, sources?: string[] }} a @returns {Link} */
  saveLink({ child, parent, grade, why, sources }) {
    const [c, p] = [this.person(child), this.person(parent)];
    if (grade !== 'family' && grade !== 'probable' && grade !== 'lead') no('You can save a link as family, probable or lead. Only the person can say that it is proven, after reading the document.');
    if (!text(why)) no('Say why you think they are parent and child.');
    if (child === parent || this.ancestors(parent).has(child)) no('That would make somebody their own ancestor.');
    const wrong = this.impossible(c, p);
    if (wrong) no(wrong);
    const old = this.link(child, parent);
    if (old?.grade === 'proven') no('The person already checked this link. Tell them what you found instead of changing it.');
    // What the person confirmed on the page isn't undone by anybody else, but it can get more sources.
    if (old?.checked && sureOf(old) === 'family' && grade !== 'family') no('The person already confirmed this link: their family knew them. Tell them what you found instead of changing it.');
    if (grade !== 'lead') {
      const taken = this.taken(child, p);
      if (taken) no(`${taken} Save this one as a lead and explain the conflict.`);
      if (!union(this.sources(sources), old?.sources).length) no('A probable link needs at least one source. Family memory counts: save who said it.');
    }
    if (grade === 'family' && ![...this.sources(sources), ...(old?.sources ?? [])].some((s) => this.data.sources[s].kind === 'memory' && this.data.sources[s].told_by)) no('The family knows only when somebody in the family said so. Save that first as a memory, with who said it and how they know.');
    /** @type {Link} */
    const l = { child, parent, grade: grade === 'family' ? 'probable' : grade, said: grade === 'family' ? 'family' : old?.said === 'family' ? undefined : old?.said, why: text(why), sources: union(old?.sources, this.sources(sources)) };
    if (old) Object.assign(old, l); else this.data.links.push(l);
    this.save();
    return l;
  }

  /** Why these two can't be child and parent, going by the dates. @param {Person} c @param {Person} p */
  impossible(c, p) { const wrong = misfit(c, p); return wrong && `${wrong} One of these dates or people is wrong.`; }

  /** Whether going up from somebody comes back to them. @param {string} id */
  loops(id) { return this.data.links.some((l) => l.child === id && this.ancestors(l.parent).has(id)); }
  /** Why this parent doesn't fit next to the ones already in the tree. @param {string} child @param {Person} p */
  taken(child, p) {
    const placed = this.parents(child).filter((l) => l.parent !== p.id && l.grade !== 'lead');
    if (placed.length >= 2) return 'Two parents are already in the tree.';
    const twin = placed.find((l) => p.sex && this.person(l.parent).sex === p.sex);
    return twin ? `${this.person(twin.parent).name} is already there as the ${p.sex === 'M' ? 'father' : 'mother'}.` : null;
  }

  /** The pages of the documents behind a link: what a second reader can check. @param {Link} l */
  evidence(l) { return union(l.sources.map((s) => this.data.sources[s]).flatMap((s) => (s?.kind === 'record' && s.page) || [])); }
  /** @param {string} page */
  reading(page) { return this.data.readings?.[page]; }
  /** @param {string} page @param {import('./types.ts').Entry[]} entries */
  addReading(page, entries) { (this.data.readings ??= {})[page] = { at: new Date().toISOString(), entries }; this.save(); }

  /** Puts what the second reader saw next to what we claim. When they disagree, the link leaves the tree. @param {string} child @param {string} parent @param {string} [problem] @returns {Second} */
  second(child, parent, problem) {
    const l = this.link(child, parent) ?? no('That link no longer exists.');
    const seen = this.evidence(l).flatMap((page) => { const read = this.reading(page); return read ? [{ page, ...compare(this.person(child), this.person(parent), read.entries) }] : []; });
    const result = /** @type {const} */ (['agrees', 'differs', 'unclear']).find((r) => seen.some((s) => s.result === r)) ?? 'unread';
    const notes = seen.length ? seen.map(({ page, says, saw }) => ({ page, says, saw })) : [{ says: problem ?? 'There is no page to read again.', saw: undefined }];
    l.second = { result, at: new Date().toISOString(), notes };
    if (result === 'differs' && sureOf(l) === 'probable') l.grade = 'lead';
    this.log({ type: 'second', child: this.person(child).name, parent: this.person(parent).name, result, says: notes.map((n) => n.says).join(' '), saw: notes[0].saw });
    this.save();
    return l.second;
  }

  /** Somebody says they read the document: on the page, or to an agent they allowed (confirm_proven). known: there may be no document, but the family knew them. @param {string} child @param {string} parent @param {boolean} ok */
  check(child, parent, ok, known = false) {
    const l = this.link(child, parent) ?? no('That link no longer exists.');
    if (ok && !known && l.said !== 'proven' && !l.sources.some((s) => this.data.sources[s].kind === 'record')) no('This link has no document yet, so it can\'t be proven.');
    const taken = ok && l.grade === 'lead' && this.taken(child, this.person(parent));
    if (taken) no(taken);
    if (ok && known) {
      const wrong = this.impossible(this.person(child), this.person(parent));
      if (wrong) no(wrong);
      if (l.grade !== 'proven') l.grade = 'probable';
      l.said = 'family';
    } else {
      if (!ok && sureOf(l) === 'family') delete l.said;
      l.grade = ok ? 'proven' : l.said !== 'family' && l.second?.result === 'differs' ? 'lead' : 'probable';
    }
    l.checked = ok ? new Date().toISOString() : undefined;
    delete l.proposed; delete l.doubted; delete l.via;
    this.save();
  }

  /** @param {{ child: string, parent: string, why?: string }} a */
  removeLink({ child, parent, why }) {
    const l = this.link(child, parent) ?? no('That link does not exist.');
    if (l.grade === 'proven' || (l.checked && sureOf(l) === 'family')) no('The person checked this link. Ask them first.');
    if (!text(why)) no('Say why it is wrong.');
    this.data.links = this.data.links.filter((x) => x !== l);
    this.log({ type: 'removed', child: this.person(child).name, parent: this.person(parent).name, why: text(why) });
    this.save();
  }

  /** @param {string} id */
  parents(id) { return this.data.links.filter((l) => l.child === id); }
  /** Somebody and everybody above them, closest first, leads too. @param {string | null} id */
  ancestors(id) {
    const up = group(this.data.links, (l) => l.child, (l) => l.parent), seen = new Set(id ? [id] : []);
    for (const p of seen) for (const q of up.get(p) ?? []) seen.add(q);
    return seen;
  }

  /** opened: the addresses somebody has seen. @param {{ kind: string, title?: string, says?: string, url?: string, page?: string, told_by?: string }} a @param {Set<unknown>} [opened] @returns {Source} */
  addSource({ kind, title, says, url, page, told_by }, opened = new Set()) {
    if (kind !== 'record' && kind !== 'memory' && kind !== 'web') no('kind is record, memory or web.');
    const called = text(title, 300);
    if (!called || !text(says)) no('A source needs a title and what it says, in its own words.');
    if (page && !this.pages.has(page)) no(`There is no page ${page}.`);
    // A record is something somebody really looked at: a page in the folder, or an address opened in this conversation.
    if (kind === 'record' && !page && !opened.has(url)) no('A record needs a page you have seen: one the person added, or an address you opened with open_page. Otherwise save it as web.');
    if (kind === 'web' && !/^https?:\/\//.test(url ?? '')) no('A web source needs its address.');
    if (kind === 'memory' && !text(told_by)) no('Say who told you.');
    /** @type {Source} */
    const s = { id: this.newId('s'), kind, title: called, says: text(says, 4000), url: /^https?:\/\//.test(url ?? '') ? url : undefined, page: page || undefined, told_by: text(told_by, 200) };
    this.data.sources[s.id] = s;
    this.save();
    return s;
  }

  /** @param {Parameters<typeof asTask>[0]} a @returns {Task} */
  addTask(a) {
    const t = asTask(a);
    if (this.data.tasks.some((x) => !x.done && fold(x.title) === fold(t.title))) no('That task is already on their list.');
    const made = { id: this.newId('t'), ...t };
    this.data.tasks.push(made);
    this.save();
    return made;
  }
  /** @param {string} id */
  #task(id) { return this.data.tasks.find((t) => t.id === id) ?? no('That task is gone.'); }
  /** @param {string} id @param {boolean} [done] */
  finishTask(id, done) { this.#task(id).done = !!done; this.save(); }
  /** A request went out, and now somebody has to answer. @param {string} id @param {boolean} sent */
  sentTask(id, sent) {
    const t = this.#task(id);
    if (sent) t.sent ??= new Date().toISOString().slice(0, 10); else delete t.sent;
    this.save();
  }
  /** Other words for something that is still on the list. @param {string} id @param {Parameters<typeof asTask>[0]} a */
  changeTask(id, a) {
    const t = this.#task(id);
    if (t.sent || t.done) no('That one was already sent or done. Write a new one.');
    Object.assign(t, asTask({ ...t, ...a }));
    this.save();
    return t;
  }

  /** Puts an imported tree in place. What was here before is set aside. @param {Stored} data */
  replace(data) {
    const kept = Object.keys(this.data.people).length ? this.setAside() : null;
    // Pages already here keep their numbers free.
    this.data = data;
    this.#number();
    this.data.next = Math.max(this.data.next, ...[...this.pages].map((p) => Number(/^g(\d+)/.exec(p)?.[1] ?? 0) + 1));
    this.save();
    return kept;
  }
  /** @param {string} id */
  setRoot(id) { this.data.root = this.person(id).id; this.save(); }

  /** People whose name, place or notes have all these words. @param {string} query */
  find(query, max = 20) {
    const words = fold(query).split(/\s+/).filter(Boolean), near = this.ancestors(this.data.root);
    return words.length ? Object.values(this.data.people).filter((p) => { const t = fold(p.living ? p.name : [p.name, p.birth?.place, p.birth?.date, p.death?.place, p.death?.date, p.notes].join(' ')); return words.every((w) => t.includes(w)); })
      .sort((a, b) => Number(near.has(b.id)) - Number(near.has(a.id))).slice(0, max) : [];
  }
  /** Somebody with their parents, children, brothers and sisters, and the other parent of each child. @param {string} id */
  show(id) {
    this.person(id);
    const kids = new Set(this.data.links.filter((l) => l.parent === id).map((l) => l.child)), links = this.data.links.filter((l) => l.child === id || kids.has(l.child)), sisters = new Set(this.data.links.filter((l) => links.some((x) => x.child === id && x.parent === l.parent)).map((l) => l.child));
    return this.#pick(new Set([id, ...sisters, ...links.flatMap((l) => [l.child, l.parent])]), links);
  }

  // The log
  /** @param {Row} row */
  log(row) { const r = { at: new Date().toISOString(), ...row }; this.rows.push(r); this.saveRow(r); }
  /** @param {Partial<Record<'place' | 'record' | 'years' | 'target' | 'read' | 'result' | 'control', string>>} a */
  logSearch({ place, record, years, target, read, result, control }) {
    if (![place, record, target, read, result].every((x) => text(x))) no('Fill in place, record, target, read and result.');
    if (none(result) && !text(control)) no('A "none" needs a control: a name you know is in this source and found the same way. If the control fails too, write result "not searchable".');
    this.log({ type: 'search', place: text(place, 200), record: text(record, 200), years: text(years, 60), target: text(target, 200), read: text(read), result: text(result), control: text(control, 300) });
  }
  /** @param {string} query */
  seen(query) {
    const words = fold(query).split(/\s+/).filter((w) => w.length > 2);
    return this.rows.filter((r) => { const t = fold(JSON.stringify(r)); return words.length && words.every((w) => t.includes(w)); }).slice(-25);
  }

  /** A photo or a scan somebody brought. @param {Uint8Array} bytes */
  addPage(bytes) {
    const ext = kindOf(bytes) ?? no('That file is not a picture or a PDF.');
    const id = `${this.newId('g')}.${ext}`;
    this.pages.add(id);
    this.savePage(id, bytes);
    this.save();
    return id;
  }
  /** A page that nothing uses. @param {string} id */
  dropPage(id) { this.pages.delete(id); }
  /** The face shown next to a name. Without a page, it takes the photo away. @param {string} id @param {string | null} page */
  setPhoto(id, page) {
    const p = this.person(id);
    if (page && (!this.pages.has(page) || page.endsWith('.pdf'))) no('That is not a picture.');
    p.photo = page || undefined;
    this.save();
  }

  /** What the model gets to know. Living people are a name and a place in the family, nothing else. */
  brief() {
    const d = this.data, all = Object.keys(d.people);
    // A big imported tree would fill the conversation: send the closest ancestors, and let it look up the rest.
    const whole = all.length <= LARGE, ids = whole ? new Set(all) : new Set([...this.ancestors(d.root)].slice(0, LARGE));
    return { root: d.root, ...this.#pick(ids, d.links.filter((l) => ids.has(l.child) && (whole || ids.has(l.parent)))), ...(whole ? {} : { note: `Only the ${ids.size} closest ancestors are here, out of ${all.length} people. Use find_people and show_person for the others.` }), tasks: d.tasks.filter((t) => !t.done).map((t) => ({ id: t.id, title: t.title })), recent_log: this.rows.slice(-15) };
  }
  /** @param {Set<string>} ids @param {Link[]} links */
  #pick(ids, links) {
    const d = this.data, cited = new Set([...links.flatMap((l) => l.sources), ...[...ids].flatMap((i) => (d.people[i].living ? [] : d.people[i].sources ?? []))]);
    return {
      people: [...ids].map((i) => d.people[i]).map(({ living, photo, ...p }) => (living ? { id: p.id, name: p.name, sex: p.sex, living } : p.notes && p.notes.length > SHORT ? { ...p, notes: p.notes.slice(0, SHORT) } : p)),
      links, sources: (ids.size === Object.keys(d.people).length ? Object.values(d.sources) : [...cited].map((s) => d.sources[s])).map((s) => ({ ...s, says: s.says?.slice(0, 600) })),
    };
  }
}

/** @type {Record<string, string>} */
export const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf' };
/** By what's inside, never by the name. @param {Uint8Array} b */
export function kindOf(b) {
  const hex = Buffer.from(b.subarray(0, 12)).toString('latin1');
  if (hex.startsWith('\xff\xd8\xff')) return 'jpg';
  if (hex.startsWith('\x89PNG')) return 'png';
  if (hex.startsWith('RIFF') && hex.slice(8) === 'WEBP') return 'webp';
  if (hex.startsWith('GIF8')) return 'gif';
  if (hex.startsWith('%PDF')) return 'pdf';
  return null;
}
