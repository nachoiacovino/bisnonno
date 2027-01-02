// Everything in a tree besides people and their parents: what happened to them, places on the map, photos, stories and other languages.
// Each function takes the tree, changes it by the same rules for everybody, and throws Refused with what is missing.
import { rev } from './changes.js';
import { CALLED, ORDER, isLang } from './langs.js';
import { RANK, best, sureOf } from './proof.js';
import { wordsOf } from './said.js';
import { agrees, bare, fold, no, refOf, text, union } from './shared.js';
import { born, died, inOrder, range, year } from './years.js';

export { refOf };
const web = (u) => (/^https?:\/\//.test(u ?? '') ? String(u).slice(0, 1000) : undefined);
const whoIs = (t, ref) => Object.values(t.data.people).find((p) => refOf(p) === ref);

/** What can happen to somebody, and how it's kept. Anything else goes in its own words. */
export const EVENTS = { marriage: 'MARR', baptism: 'BAPM', lived: 'RESI', studied: 'EDUC', graduated: 'GRAD', left: 'EMIG', arrived: 'IMMI', citizenship: 'NATU', census: 'CENS', retired: 'RETI', burial: 'BURI', cremation: 'CREM' };
const EVENT_ALIASES = { ...EVENTS, married: 'MARR', wedding: 'MARR', wed: 'MARR', marr: 'MARR', baptised: 'BAPM', baptized: 'BAPM', christening: 'BAPM', bapm: 'BAPM', residence: 'RESI', resided: 'RESI', living: 'RESI', resi: 'RESI', education: 'EDUC', educ: 'EDUC', graduation: 'GRAD', grad: 'GRAD', emigration: 'EMIG', emigrated: 'EMIG', emig: 'EMIG', immigration: 'IMMI', immigrated: 'IMMI', immi: 'IMMI', naturalization: 'NATU', naturalized: 'NATU', natu: 'NATU', cens: 'CENS', retirement: 'RETI', reti: 'RETI', buried: 'BURI', buri: 'BURI', cremated: 'CREM', crem: 'CREM' };
const LISTS = { story: ['stories', 'h'], question: ['questions', 'q'], branch: ['branches', 'b'] };
const MAX = { places: 2000, pictures: 600, stories: 300, questions: 300, branches: 300, life: 80 };
const room = (list, what) => { if ((Array.isArray(list) ? list.length : Object.keys(list ?? {}).length) >= MAX[what]) no(`This tree has as many ${what} as it can hold (${MAX[what]}).`); };

/** The place with this name, if it's already on the map. */
const placeNamed = (t, name) => Object.values(t.data.places ?? {}).find((p) => fold(p.name) === fold(name));
export function place(t, id) { return Object.hasOwn(t.data.places ?? {}, id) ? t.data.places[id] : no(`There is no place ${id}. Use a place id such as l1 (from list places or save_place).`); }
/** Finds where something was: the place they chose, or the one that has that name. */
export function spot(t, { place: name, place_id: id }) { const p = id ? place(t, id) : text(name, 200) && placeNamed(t, name); return { place: text(name, 200) ?? p?.name, at: p?.id }; }

export function savePlace(t, { id, name, lat, lon, notes, sources }) {
  const old = id ? place(t, id) : null;
  if (!old && !text(name)) no('A place needs a name.');
  if (!old && placeNamed(t, name)) { const was = placeNamed(t, name); no(`${text(name)} is already here as ${was.id} (rev ${rev(was)}). Update that one with id and rev.`); }
  const at = [lat ?? old?.at[0], lon ?? old?.at[1]];
  if (!at.every(Number.isFinite) || Math.abs(at[0]) > 85 || Math.abs(at[1]) > 180) no('A place needs lat and lon in degrees, such as 40.62 and 15.06. Look them up, and never guess: a wrong pin sends the family to the wrong town.');
  if (!old) room(t.data.places, 'places');
  const says = union(old?.sources, t.sources(sources)), p = { id: old?.id ?? t.newId('l'), name: text(name, 200) ?? old.name, at, notes: text(notes) ?? old?.notes, ...(says.length && { sources: says }) };
  (t.data.places ??= {})[p.id] = p;
  // Whatever already happened there finds its pin.
  let joined = 0;
  for (const e of [...Object.values(t.data.people).flatMap((x) => [x.birth, x.death, ...(x.life ?? [])]), ...(t.data.pictures ?? [])]) if (e && !e.at && e.place && fold(e.place) === fold(p.name)) { e.at = p.id; joined++; }
  t.save();
  return { place: p, joined };
}

/** Everybody a thing happened to: a wedding is kept with both. */
const holders = (t, id) => Object.values(t.data.people).filter((p) => p.life?.some((e) => e.id === id));
export function event(t, id) { const p = holders(t, id)[0]; return p ? { person: p, event: p.life.find((e) => e.id === id) } : no(`There is no event ${id}.`); }
/** The other half of a wedding that came in a file, where each person had their own. */
const half = (t, p, e) => { const o = e.with && whoIs(t, e.with); return o?.life?.find((x) => x.id !== e.id && x.what === e.what && x.with === refOf(p) && x.date === e.date); };

export function saveEvent(t, { id, person, what, order, date, place: name, place_id, text: words, sure, partner, sources }) {
  const was = id ? event(t, id) : null, p = was?.person ?? t.person(person), old = was?.event;
  if (!old && !text(what)) no('Say what happened.');
  const kind = what ? EVENT_ALIASES[fold(what)] ?? text(what, 200) : old.what;
  if (/^(birth|born|death|died)$/i.test(kind)) no('Births and deaths go in save_person.');
  const where = name || place_id ? spot(t, { place: name, place_id }) : { place: old?.place, at: old?.at };
  const e = { what: kind, date: text(date, 60) ?? old?.date, place: where.place, ...(where.at && { at: where.at }), text: text(words, 1000) ?? old?.text, ...((sure ?? old?.sure) && { sure: sure ?? old.sure }), ...((order ?? old?.sort) && { sort: order ?? old.sort }) };
  if (!e.date && !e.place && !e.text) no('An event needs a date, a place or some words.');
  const at = range(e.date), [b, d] = [born(p), died(p)];
  if (at && b && at[1] < b[0]) no(`That is before ${p.name} was born.`);
  if (at && d && at[0] > d[1] + (/^(BURI|CREM)$/.test(kind) ? 2 : 0)) no(`That is after ${p.name} died.`);
  const other = partner ? t.person(partner) : e.what === 'MARR' && old?.with ? whoIs(t, old.with) : null;
  if (other && kind !== 'MARR') no('Only a marriage has a partner.');
  if (other === p) no('Nobody marries themselves.');
  if (kind === 'MARR') for (const x of [p, other]) { const xb = x && born(x); if (x && at && xb && at[1] - xb[0] < 12) no(`${x.name} would have been ${(year(e.date) ?? at[1]) - (year(x.birth?.date) ?? xb[0])} years old.`); }
  const same = old && agrees(old.date, e.date) && agrees(old.place, e.place), says = union(same && old.sources, t.sources(sources));
  if (says.length) e.sources = says;
  const copy = !old && p.life?.find((x) => x.what === kind && x.date === e.date && x.place === e.place && x.text === e.text);
  if (copy) no(`${p.name} already has that, as ${copy.id} (rev ${rev(copy)}). Update it with id and rev.`);
  const twin = old && half(t, p, old), ids = new Set([old?.id, twin?.id].filter(Boolean)), eid = old?.id ?? t.newId('e');
  // One that's only corrected keeps its place, or what has no date beside it would change order.
  const had = new Map(Object.values(t.data.people).map((x) => [x, (x.life ?? []).findIndex((y2) => ids.has(y2.id))]));
  for (const x of Object.values(t.data.people)) if (x.life?.some((y2) => ids.has(y2.id))) x.life = x.life.filter((y2) => !ids.has(y2.id));
  for (const x of [p, other].filter(Boolean)) {
    room(x.life, 'life');
    const life = [...(x.life ?? [])];
    life.splice(had.get(x) >= 0 ? had.get(x) : life.length, 0, { id: eid, ...e, ...(other && { with: refOf(x === p ? other : p) }) });
    x.life = inOrder(life);
    x.sources = union(x.sources, says);
  }
  t.save();
  return p.life.find((x) => x.id === eid);
}

export const picture = (t, id) => (t.data.pictures ?? []).find((p) => p.id === id) ?? no(`There is no photo ${id}.`);
/** Where each thing is on a scan, as parts of 1, and what it says there. */
export function marksOf(list) {
  if (!Array.isArray(list)) no('marks is a list.');
  return list.slice(0, 60).map((m) => { const at = [m.left, m.top, m.width, m.height]; if (!text(m.text) || !at.every((n) => Number.isFinite(n) && n >= 0 && n <= 1) || at[0] + at[2] > 1.001 || at[1] + at[3] > 1.001) no('Each mark needs left, top, width and height as parts of 1 (0.5 is the middle), and the text that is there.'); return { at, text: text(m.text, 300) }; });
}
export function savePicture(t, { id, position, page, title, text: words, date, place: name, place_id, people, credit, url, sure, sources }) {
  const old = id ? picture(t, id) : null;
  if (!old && !page) no('A photo needs its page: add it with add_page first.');
  if (page && (!t.pages.has(page) || page.endsWith('.pdf'))) no(`${page} is not a picture here.`);
  if (!old && !text(title)) no('Say what the photo shows.');
  if (!old) room((t.data.pictures ?? []).filter((x) => !x.paper), 'pictures');
  const where = name || place_id ? spot(t, { place: name, place_id }) : { place: old?.place, at: old?.at }, says = union(old?.sources, t.sources(sources));
  const p = { ...old, id: old?.id ?? t.newId('m'), ...((page ?? old?.page) && { page: page ?? old.page }), title: text(title, 300) ?? old?.title, text: text(words) ?? old?.text, date: text(date, 60) ?? old?.date, place: where.place, at: where.at, credit: text(credit, 300) ?? old?.credit, url: web(url) ?? old?.url, sure: sure ?? old?.sure, people: people ? [...new Set(people.map((x) => refOf(t.person(x))))] : old?.people ?? [], ...(says.length && { sources: says }) };
  if (old) Object.assign(old, p); else (t.data.pictures ??= []).push(p);
  if (position) put(t, 'pictures', old ?? p, position);
  t.save();
  return old ?? p;
}

/** Puts something in its place in the order, 1 first. */
function put(t, part, x, position) { const rest = t.data[part].filter((y) => y !== x && !y.paper), scans = t.data[part].filter((y) => y.paper); rest.splice(Math.max(0, Math.round(position) - 1), 0, x); rest.forEach((y, i) => { y.pos = i + 1; }); t.data[part] = [...rest, ...scans]; }

export const words = (t, what, id) => (t.data[LISTS[what][0]] ?? []).find((x) => x.id === id) ?? no(`There is no ${what} ${id}.`);
/** A story, something to ask the family, or what is known of a branch. */
export function saveWords(t, { what, id, position, title, text: said, people, places, sure, sources }) {
  const [part, prefix] = LISTS[what] ?? no('what is story, question or branch.'), old = id ? words(t, what, id) : null;
  if (!old && !text(title)) no('It needs a title.');
  if (!old && what !== 'question' && !text(said)) no('Write what it says.');
  if (!old) room(t.data[part], part);
  const says = union(old?.sources, t.sources(sources));
  const x = { id: old?.id ?? t.newId(prefix), title: text(title, 300) ?? old.title, text: text(said, 8000) ?? old?.text, ...(says.length && { sources: says }), ...(what === 'branch' && { people: people ? people.map((p) => refOf(t.person(p))) : old?.people ?? [], ...((places ?? old?.places)?.length && { places: places ? [...new Set(places.map((p) => place(t, p).id))] : old.places }), sure: sure ?? old?.sure }) };
  if (places && !places.length) delete old?.places;
  if (old) Object.assign(old, x); else (t.data[part] ??= []).push(x);
  if (position) put(t, part, old ?? x, position);
  t.save();
  return old ?? x;
}

export function saveSource(t, id, { title, says, url, page, told_by, marks, clear = [] }) {
  const s = Object.hasOwn(t.data.sources, id) ? t.data.sources[id] : no(`There is no source ${id}.`);
  if (page && !t.pages.has(page)) no(`There is no page ${page}.`);
  // Boxes drawn on one picture say nothing on another.
  if ((page && page !== s.page) || clear.includes('page')) delete s.marks;
  for (const k of clear) delete s[k];
  Object.assign(s, { title: text(title, 300) ?? s.title, says: text(says, 4000) ?? s.says, url: web(url) ?? s.url, page: page ?? s.page, told_by: text(told_by, 200) ?? s.told_by, ...(marks && { marks: marksOf(marks) }) });
  if (s.marks?.length && !s.page) no('Marks go on a scan, and this source has none.');
  t.save();
  return s;
}

/** The same words in another language. Names stay as they are. list: [{ from or key, to, same }]. here: what there is to translate, by its key. */
export function translate(t, lang, list, here = new Map()) {
  if (!isLang(lang)) no(`The language is ${ORDER.join(', ')}.`);
  const all = wordsOf(t.data);
  for (const { key, from, to, same } of list) {
    if (key && !here.has(key)) no(`Nothing in the tree has the key ${key}. If that text was changed since, what_to_translate has its new one.`);
    const f = key ? here.get(key) : text(from, 8000), g = same ? f : text(to, 8000);
    if (!f) no('Each one needs key or from.');
    if (to === undefined && !same) no(`Say in to how "${f.slice(0, 80)}" is in ${CALLED[lang]}, or same: true if it reads the same.`);
    if (!g) { delete t.data.said?.[lang]?.[f]; continue; }
    if (!key && !all.has(f)) no(`Nothing in the tree says exactly "${f.slice(0, 80)}". from has to be copied as it is.`);
    // A year that changes on the way is a mistake nobody in the family would notice.
    const lost = (f.match(/\d{4}/g) ?? []).find((y) => !g.includes(y));
    if (lost) no(`"${f.slice(0, 80)}" says ${lost}, and its translation doesn't. Keep every year as it is.`);
    ((t.data.said ??= {})[lang] ??= {})[f] = g;
  }
  t.save();
}

/** Takes something away. Nothing that something else stands on, and nothing the person proved. */
export function remove(t, what, id) {
  const d = t.data, drop = (part, x) => { d[part] = d[part].filter((y) => y !== x); }, everything = () => [...Object.values(d.people).flatMap((p) => [p.birth, p.death, ...(p.life ?? [])]), ...(d.pictures ?? [])].filter(Boolean);
  if (what === 'event') { const { person, event: e } = event(t, id), ids = new Set([id, half(t, person, e)?.id]); for (const p of Object.values(d.people)) if (p.life) { p.life = p.life.filter((x) => !ids.has(x.id)); if (!p.life.length) delete p.life; } }
  else if (what === 'photo') drop('pictures', picture(t, id));
  else if (LISTS[what]) drop(LISTS[what][0], words(t, what, id));
  else if (what === 'task') drop('tasks', d.tasks.find((x) => x.id === id) ?? no(`There is no task ${id}.`));
  else if (what === 'place') { place(t, id); for (const e of everything()) if (e.at === id) delete e.at; for (const b of d.branches ?? []) if (b.places) b.places = b.places.filter((x) => x !== id); delete d.places[id]; }
  else if (what === 'source') {
    if (!Object.hasOwn(d.sources, id)) no(`There is no source ${id}.`);
    const on = [...d.links.filter((l) => l.sources.includes(id)).map((l) => `the parents of ${d.people[l.child].name}`), ...everything().filter((e) => e.sources?.includes(id)).map((e) => e.date ?? e.place ?? e.title ?? 'an event'), ...[...(d.stories ?? []), ...(d.branches ?? []), ...Object.values(d.places ?? {})].filter((x) => x.sources?.includes(id)).map((x) => x.title ?? x.name)];
    if (on.length) no(`Something still stands on it: ${on.slice(0, 5).join(', ')}. Give those another source first.`);
    for (const p of Object.values(d.people)) p.sources = (p.sources ?? []).filter((s) => s !== id);
    if (d.pictures) d.pictures = d.pictures.filter((x) => x.paper !== id);
    delete d.sources[id];
  } else if (what === 'person') {
    const p = t.person(id), mine = d.links.filter((l) => l.child === id || l.parent === id);
    if (mine.some((l) => l.grade === 'proven')) no(`The person proved a link of ${p.name}. Only they can take them out.`);
    if (mine.length) no(`${p.name} still has parents or children here. Take those links away first with remove_parent, and say why.`);
    if (d.root === id && Object.keys(d.people).length > 1) no('The tree starts from them. Choose somebody else first with set_start.');
    for (const x of Object.values(d.people)) if (x.life) x.life = x.life.map((e) => (e.with === refOf(p) ? { ...e, with: undefined } : e));
    for (const x of [...(d.pictures ?? []), ...(d.branches ?? [])]) x.people = (x.people ?? []).filter((r) => r !== refOf(p));
    delete d.people[id];
    if (d.root === id) d.root = null;
  } else no('what is person, event, place, photo, story, question, branch, source or task.');
  t.save();
}

/**
 * Brings in what another copy of this tree has and this one doesn't: the family's link, when somebody put a richer file there by hand.
 * Nothing that is already here changes, except a parent that the other copy is surer about. from: that tree. pages: where its pictures are now.
 */
export function gather(t, from, pages) {
  const d = t.data, count = { people: 0, places: 0, photos: 0, scans: 0, stories: 0 }, spots = new Map(), papers = new Map(), who = new Map();
  if (!from?.people || !from.sources || !Array.isArray(from.links)) no('That is not a tree.');
  // The same tree can be here in another language. The words it comes with say which place is which, so nobody has to guess.
  const same = (a, b) => bare(a) === bare(b) || Object.values(from.said ?? {}).some((w) => w[b] && bare(w[b]) === bare(a));
  const full = (a, b) => !b || (a && !bare(b).includes(bare(a))) ? a : b, had = new Set(Object.values(d.sources));
  /** The same paper with its title in another language: the same address, the same first words and the same numbers. */
  const twin = (x) => { const by = (s) => JSON.stringify([bare(String(s.title).split(',')[0]), String(s.title).match(/\d+/g), s.url ?? '']), k = by(x), all = x.url || /\d/.test(x.title) ? [...had].filter((y) => by(y) === k) : []; return all.length === 1 ? all[0] : undefined; };
  for (const [id, x] of Object.entries(from.places ?? {})) {
    let mine = placeNamed(t, x.name);
    if (!mine) { mine = { id: t.newId('l'), name: x.name, at: x.at, notes: x.notes }; (d.places ??= {})[mine.id] = mine; count.places++; }
    mine.notes ??= x.notes;
    spots.set(id, mine.id);
  }
  const scans = new Map((from.pictures ?? []).filter((x) => x.paper && pages.has(x.file)).map((x) => [x.paper, x]));
  for (const [id, x] of Object.entries(from.sources)) {
    let mine = Object.values(d.sources).find((y) => y.title === x.title && y.says === x.says);
    if (!mine && (mine = twin(x))) {
      // What they put there by hand usually explains more. If each says something of its own, both stay.
      const mark = bare(mine.title).includes(bare(mine.says)) ? undefined : mine.says, says = full(mark, x.says);
      if (says === x.says) mine.says = x.says;
      else if (x.says && !bare(mark).includes(bare(x.says))) { mine.says = `${x.says}\n\n${mark}`; for (const w of Object.values(from.said ?? {})) if (w[x.says]) w[mine.says] = `${w[x.says]}\n\n${mark}`; }
      mine.title = x.title;
    }
    if (mine) had.delete(mine);
    else { mine = { ...x, id: t.newId('s') }; d.sources[mine.id] = mine; }
    const scan = scans.get(id);
    if (scan && !mine.page) { mine.page = pages.get(scan.file); if (scan.marks) mine.marks = scan.marks; count.scans++; }
    papers.set(id, mine.id);
  }
  const says = (list) => [...new Set((list ?? []).map((x) => papers.get(x)).filter(Boolean))], event = (e) => e && { ...e, id: e.id && t.newId('e'), at: spots.get(e.at), ...(e.sources && { sources: says(e.sources) }) };
  // Without a year, a name alone says who it is only when nobody else has it.
  const names = [from, d].map((y) => Object.values(y.people).map((p) => fold(p.name))), lone = (name) => names.every((l) => l.filter((y) => y === fold(name)).length === 1);
  for (const [id, x] of Object.entries(from.people)) {
    const shared = (a, b) => { const w = new Set(fold(a).split(/[^\p{L}]+/u)); return fold(b).split(/[^\p{L}]+/u).some((y) => y.length > 2 && w.has(y)); };
    let p = Object.values(d.people).find((y) => (refOf(y) === refOf(x) || y.also?.includes(refOf(x))) && fold(y.name) === fold(x.name)) ?? Object.values(d.people).find((y) => fold(y.name) === fold(x.name) && (year(y.birth?.date) ?? 0) === (year(x.birth?.date) ?? 0) && (year(x.birth?.date) || lone(x.name)))
      // Somebody whose name was corrected since: the same number in the file, and part of the name.
      ?? Object.values(d.people).find((y) => refOf(y) === refOf(x) && shared(y.name, x.name));
    if (!p) { p = { ...x, id: t.newId('p'), photo: undefined, birth: event(x.birth), death: event(x.death), life: undefined, sources: [] }; if (Object.values(d.people).some((y) => refOf(y) === refOf(x))) p.ref = undefined; d.people[p.id] = p; count.people++; }
    who.set(id, p);
    if (refOf(p) !== refOf(x) && !p.also?.includes(refOf(x))) p.also = [...(p.also ?? []), refOf(x)];
    if (x.photo && !p.photo && pages.has(x.photo)) p.photo = pages.get(x.photo);
    // Somebody chose to show the town where they were born. That and nothing else.
    if (p.living && x.birth?.show && !p.birth?.show) p.birth = { ...p.birth, place: x.birth.place, at: spots.get(x.birth.at), show: true, ...(x.birth.sort && { sort: x.birth.sort }) };
    if (p.living || x.living) continue;
    p.birth ??= event(x.birth); p.death ??= event(x.death); p.notes = full(p.notes, x.notes);
    for (const k of ['birth', 'death']) if (p[k]?.place && x[k]?.place && !p[k].at && same(p[k].place, x[k].place)) { p[k].at = spots.get(x[k].at); p[k].place = x[k].place; }
    p.sources = union(p.sources, says(x.sources));
  }
  const refs = new Map(Object.entries(from.people).map(([id, x]) => [refOf(x), refOf(who.get(id))])), people = (list) => (list ?? []).map((r) => refs.get(r)).filter(Boolean);
  for (const [id, x] of Object.entries(from.people)) {
    const p = who.get(id);
    if (p.living || x.living || !x.life?.length) continue;
    for (const e of p.life ?? []) e.at ??= spots.get(x.life.find((y) => y.place === e.place)?.at);
    // What is already here stays as it is. The same event can be here in other words, or with only its year, so only a date this person has nothing for is news.
    const day = (e) => /\d{4}(-\d\d){0,2}/.exec(e.date ?? '')?.[0], had = p.life?.length ? p.life.map(day).filter(Boolean) : null, news = x.life.filter((e) => !had || (day(e) && !had.some((y) => y.startsWith(day(e)) || day(e).startsWith(y))));
    if (news.length) p.life = [...(p.life ?? []), ...news.map((e) => ({ ...event({ ...e, id: 'new' }), ...(e.with && { with: refs.get(e.with) }) }))];
  }
  for (const l of from.links) {
    const [c, p] = [who.get(l.child), who.get(l.parent)];
    if (!c || !p || c === p) continue;
    const mine = t.link(c.id, p.id);
    if (mine) {
      // The surer answer stays. A lead is out of the tree for a reason, so it waits for somebody to look.
      if (mine.grade === 'probable' && RANK[sureOf(l)] < RANK[sureOf(mine)] && !t.impossible(c, p)) Object.assign(mine, { grade: l.grade, said: sureOf(l), why: l.why ?? mine.why, sources: union(mine.sources, says(l.sources)) });
      continue;
    }
    const both = d.links.filter((y) => y.child === c.id && y.grade !== 'lead').length >= 2;
    d.links.push({ child: c.id, parent: p.id, grade: l.grade === 'lead' || both || t.impossible(c, p) ? 'lead' : l.grade, ...(l.said && { said: l.said }), why: l.why, sources: says(l.sources) });
  }
  for (const x of from.pictures ?? []) if (!x.paper && pages.has(x.file) && !(d.pictures ?? []).some((y) => y.page === pages.get(x.file) || (y.title === x.title && y.date === x.date && y.url === x.url))) { const { file, mark, path, ...rest } = x; (d.pictures ??= []).push({ ...rest, id: t.newId('m'), page: pages.get(file), at: spots.get(x.at), people: people(x.people) }); count.photos++; }
  for (const [part, prefix] of [['stories', 'h'], ['questions', 'q'], ['branches', 'b'], ['searched', 'w']]) for (const x of from[part] ?? []) if (!(d[part] ?? []).some((y) => y.title === x.title)) { (d[part] ??= []).push({ ...x, id: t.newId(prefix), ...(x.people && { people: people(x.people) }), ...(x.places && { places: x.places.map((l) => spots.get(l)).filter(Boolean) }), ...(x.sources && { sources: says(x.sources) }) }); if (part === 'stories') count.stories++; }
  for (const [lang, words] of Object.entries(from.said ?? {})) (d.said ??= {})[lang] = { ...words, ...d.said?.[lang] };
  // Most of what came along may have been here already.
  const used = new Set([...Object.values(d.sources), ...(d.pictures ?? [])].map((x) => x.page).concat(Object.values(d.people).map((p) => p.photo), Object.keys(d.readings ?? {}), (t.chat ?? []).flatMap((m) => m.pages ?? [])));
  for (const page of new Set(pages.values())) if (!used.has(page)) t.dropPage(page);
  t.save();
  return count;
}

/** Takes parts of somebody away: birth, birth_date, birth_place, and the same for death, or their notes. */
export function clear(t, p, parts) {
  for (const part of parts) {
    const [k, half] = part.split('_');
    if (k === 'notes') delete p.notes;
    else if (!half) delete p[k];
    else if (p[k]) { delete p[k][half]; if (half === 'place') { delete p[k].at; delete p[k].show; } else delete p[k].what; if (!p[k].date && !p[k].place) delete p[k]; }
  }
  t.save();
}

/** What a source can hang from. person: whose it is. */
export function holder(t, what, id) {
  if (what === 'parent') { const [c, p] = id.split('>'); return { x: t.link(c, p) ?? no(`There is no link ${id}. Write it as child>parent.`), person: t.person(c) }; }
  if (what === 'event') { const { person, event: e } = event(t, id); return { x: e, person }; }
  if (what === 'place') return { x: place(t, id) };
  if (what === 'photo') return { x: picture(t, id) };
  if (LISTS[what]) return { x: words(t, what, id) };
  const p = t.person(id);
  return { x: what === 'person' ? p : p[what] ?? no(`${p.name} has no ${what} here.`), person: p };
}
/** Without the memory that says so, the family doesn't know it any more, unless the person confirmed it on the page. */
const fade = (t, l) => { if (l.said === 'family' && !l.checked && !l.sources.some((s) => t.data.sources[s]?.kind === 'memory')) delete l.said; };
export function dropSource(t, { source, what, id }) {
  const { x, person: p } = holder(t, what, id), left = (x.sources ?? []).filter((y) => y !== source);
  if (left.length === (x.sources ?? []).length) no(`${source} isn't on that.`);
  if (what === 'person') { const on = [p.birth, p.death, ...(p.life ?? [])].filter((e) => e?.sources?.includes(source)); if (on.length) no('One of their dates still stands on it. Take it off there first.'); }
  else if (!best(left, t.data.sources) && !(what === 'parent' && x.grade === 'lead') && !(what === 'photo' && /^(lead|context)$/.test(x.sure)) && !(what === 'place' && !x.notes)) no('Then nothing would say it. Add the right source first, or take it away.');
  const set = (y) => { if (left.length || ['person', 'parent'].includes(what)) y.sources = left; else delete y.sources; };
  // A wedding is kept with both.
  if (what === 'event') for (const q of holders(t, id)) set(q.life.find((e) => e.id === id)); else set(x);
  if (what === 'parent') fade(t, x);
  t.save();
}

/** Everything that stood on one source stands on another: for everybody, or only for some people. Never on a link the person proved. */
export function moveSource(t, from, to, only) {
  const d = t.data, who = only ? new Set(only.map((id) => t.person(id).id)) : null, moved = [], left = [];
  const swap = (x) => { x.sources = [...new Set(x.sources.map((s) => (s === from ? to : s)))]; };
  for (const p of Object.values(d.people)) {
    if (who && !who.has(p.id)) continue;
    if (p.living) { if (p.sources?.includes(from)) left.push(p.id); continue; }
    for (const [what, e] of [['birth', p.birth], ['death', p.death], ...(p.life ?? []).map((e) => [e.what, e])]) if (e?.sources?.includes(from)) { swap(e); moved.push({ person: p, what, date: e.date }); }
    for (const l of d.links) if (l.child === p.id && l.sources.includes(from)) { if (l.grade === 'proven') left.push(`${l.child}>${l.parent}`); else { swap(l); fade(t, l); moved.push({ person: p, what: 'parent', grade: l.grade }); } }
    if (p.sources?.includes(from)) { swap(p); if (d.links.some((l) => l.child === p.id && l.grade === 'proven' && l.sources.includes(from))) p.sources.push(from); moved.push({ person: p, what: 'person' }); }
  }
  if (!who) for (const x of [...(d.stories ?? []), ...(d.branches ?? []), ...(d.pictures ?? []), ...Object.values(d.places ?? {})]) if (x.sources?.includes(from)) { swap(x); moved.push({ what: x.title ?? x.name }); }
  t.save();
  return { moved, left };
}
