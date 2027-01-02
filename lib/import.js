/** @import { Family, Report } from './types.ts' */
// Reads a GEDCOM file, the format every genealogy program can save. It only reads: nothing here touches the family.
// The website uses it too, so it works in a browser.
import { plainDate } from './calendars.js';
import { isLang } from './langs.js';
import { decode } from './letters.js';
import { Refused, refOf, union } from './shared.js';
import { programOf } from './programs.js';
import { COUPLE, LIFE } from './tags.js';
import { doubts, inOrder, misfit, range, twins } from './years.js';

export { decode, plainDate };

const MAX = 200 * 1024 * 1024, GED = /\.(ged|gedcom)$/i;
const latin = (b) => new TextDecoder('latin1').decode(b);

/** MyHeritage and others send the file inside a zip. GEDCOM 7 puts the pictures there too. @param {Uint8Array} b @param {RegExp} [wanted] @returns {Promise<Map<string, Uint8Array<ArrayBuffer>>>} */
export async function unzip(b, wanted = GED) {
  const damaged = new Refused('That zip is damaged.'), v = new DataView(b.buffer, b.byteOffset, b.byteLength), tail = Math.max(0, b.length - 66_000), end = latin(b.subarray(tail)).lastIndexOf('PK\x05\x06') + tail;
  const found = new Map();
  let total = 0;
  try {
    if (end < tail) throw damaged;
    let at = v.getUint32(end + 16, true);
    for (let n = v.getUint16(end + 10, true); n > 0 && v.getUint32(at, true) === 0x02014b50; n--) {
      const method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), nameLength = v.getUint16(at + 28, true), local = v.getUint32(at + 42, true);
      const name = new TextDecoder().decode(b.subarray(at + 46, at + 46 + nameLength));
      if ((wanted.test(name) || GED.test(name)) && !name.startsWith('__MACOSX')) {
        const from = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true), data = b.subarray(from, from + size);
        if (v.getUint16(at + 8, true) & 1) throw new Refused('That zip has a password. Take it out of the zip first, and bring the file that was inside.');
        if (method !== 0 && method !== 8) throw damaged;
        const parts = method ? [] : [data];
        if (method) for (const r = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(); ;) {
          const { done, value } = await r.read();
          if (done) break;
          total += value.length;
          if (total > MAX) throw new Refused('That tree is too big.');
          parts.push(value);
        }
        found.set(name, new Uint8Array(await new Blob(parts).arrayBuffer()));
      }
      at += 46 + nameLength + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    }
  } catch (e) { throw e instanceof Refused ? e : damaged; }
  if (![...found.keys()].some((n) => GED.test(n))) throw new Refused('There is no GEDCOM file in that zip.');
  return found;
}

/** Lines into a tree of { tag, id, value, kids }. */
export function parse(text) {
  const top = { kids: [] }, path = [top];
  for (const raw of text.replace(/^\ufeff/, '').split(/\r\n|\n|\r/)) {
    const m = /^\s*(\d{1,2})\s+(?:@([^@]+)@\s+)?([A-Za-z0-9_]+)(?: (.*))?$/.exec(raw);
    // Some programs forget CONT when a note has line breaks. "12 Main Street" is a line like that too: a level can only go up by one.
    if (!m || (path.length > 1 && Number(m[1]) > path.length) || (/[a-z]/.test(m[3]) && /^(NOTE|TEXT)$/.test(path.at(-1).tag))) {
      const last = path.at(-1);
      // The end of the file, as an AI sometimes writes it.
      if (/^\s*(TRLR|TRAILER)\s*$/i.test(raw)) continue;
      if (raw.trim() && last !== top) last.value += `\n${raw}`;
      continue;
    }
    const level = Number(m[1]), tag = m[3].toUpperCase(), value = m[4] ?? '';
    const parent = path[Math.min(level, path.length - 1)];
    if (tag === 'CONC' || tag === 'CONT') { if (parent !== top) parent.value += (tag === 'CONT' ? '\n' : '') + value; continue; }
    const node = { tag, id: m[2], value, kids: [] };
    parent.kids.push(node);
    path.length = Math.min(level, path.length - 1) + 1;
    path.push(node);
  }
  return top.kids;
}

/** Where a letter would have gone: many programs keep it apart from the place. */
const address = (a) => a && [a.value.replace(/\s*\n\s*/g, ', '), ...(a.value.trim() ? [] : ['ADR1', 'CITY', 'STAE', 'CTRY'].map((t) => kid(a, t)?.value))].filter(Boolean).join(', ');
/** The first web address in a text. A bracket at the end only belongs to it when it was opened inside, as in Wikipedia's. */
function link(text) { let a = /https?:\/\/[^\s<>"]+/.exec(text)?.[0].replace(/[.,;]+$/, ''); while (a?.endsWith(')') && a.split(')').length > a.split('(').length) a = a.slice(0, -1); return a; }
const kid = (n, ...tags) => { for (const t of tags) { const k = n?.kids.find((x) => x.tag === t); if (k) return k; } };
const kids = (n, tag) => n.kids.filter((k) => k.tag === tag);
/** Who a line points to. A broken line after it, which was joined to it, doesn't change that. */
const ref = (n) => /^@([^@]+)@[ \t]*(?:\n|$)/.exec(n?.value.trim() ?? '')?.[1];
const SIGNS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
/** Some programs save what was a web page: &amp; is only a &. */
const signs = (s) => (s.includes('&') ? s.replace(/&(?:#(\d{2,6})|(amp|lt|gt|quot|apos|nbsp));/g, (all, n, k) => (k ? SIGNS[k] : Number(n) < 0x110000 ? String.fromCodePoint(Number(n)) : all)) : s);
/** What doesn't fit ends in …, so nobody thinks that was all. */
const clip = (s, max) => { const t = s && signs(s.replaceAll('@@', '@')).trim(); return t ? (t.length > max ? `${t.slice(0, max - 1)}…` : t) : undefined; };
/** Only the marks of a web page. "<unknown>" is what somebody wrote. */
const untagged = (s) => s?.replace(/<(?:br|\/p|\/li|\/div)\b[^>]*>/gi, '\n').replace(/<\/?(?:a|b|i|u|p|em|h[1-6]|hr|li|ol|td|th|tr|ul|div|img|pre|sub|sup|body|font|html|span|small|table|tbody|strong|blockquote)\b[^>]*>/gi, ' ');
/** The worst that can happen to somebody's story is losing its end, so there's plenty of room. */
const NOTES = 8000;

/** N49.42 or -58.4 */
const degrees = (n) => { const m = /^([NSEW]?)\s*(-?\d+(?:\.\d+)?)$/i.exec(n?.value.trim() ?? ''); return m ? Number(m[2]) * (/[SW]/i.test(m[1]) ? -1 : 1) : NaN; };
/** What the file itself asks to keep private. */
const secret = (n) => /privacy|confidential/i.test(kid(n, 'RESN')?.value ?? '') || kid(n, '_PRIV')?.value.trim() === 'Y';
/** Parents that aren't so by birth. "Mother" isn't "other". */
const NOT_BIRTH = /adopt|foster|step|guardian|seal|sponsor|related|candidate|\bother\b/;
const SOLDIER = /^_(MILT|MILI|MILITARY|MILITARY_SERVICE)$/;
/** Notes that programs keep for themselves: numbers, colours, when it was saved. Emails, phones and identity numbers stay out too, because a tree gets shared. */
const INNER = /^_(UID|UPD|UPDATED?|SEN|PPEXCLUDE|PREF|PRIM|PHOTO|INC|SOSA.*|HME|ROOT|RINS?|CREA.*|SCHEMA|USER.*|TODO|TASK|TAG\d*|COLOR|COLOUR|FSI?D|FSFTID|AP?ID|APID|OID|WTN|LKID|PHOTO_.*|PRIV|LIVING|LVG|FLGS?|FLAGS?|MAR|NAME|AKA|MARNM|DCAUSE|SHOW|SURE|SORT|PROOF|E?MAIL|EMAIL|PHONE?|FAX|URL|WEB|WWW|WEBTAG|ADDR|IDNO|SSN|GENI.*|MERGE.*|PARTY|SCBK|STYLE|CROP|DATE|PLACE|TYPE|TREE|ENV|OBJE|FILE|LINK)$/;
/** Somebody's own words, and not a number or a yes. */
const readable = (n) => !!(kid(n, 'DATE') || kid(n, 'PLAC') || kid(n, 'NOTE')) || (/\p{L}{3,}/u.test(n.value) && /\s/.test(n.value.trim()) && !/^\d{1,2} [A-Z]{3} \d{4}/.test(n.value));

const isZip = (b) => b[0] === 0x50 && b[1] === 0x4b, theTree = (files) => [...files].find(([n]) => GED.test(n))[1];
/** A .ged or a .zip with one inside. */
export const readTree = async (bytes, name, today) => fromGedcom(isZip(bytes) ? theTree(await unzip(bytes)) : bytes, name, today);
/** The same, with the pictures that came in the zip. files: what each picture's path holds.
 * @param {Uint8Array} bytes @param {string} [name] @param {Date} [today] @returns {Promise<{ data: Family, report: Report, files: Map<string, Uint8Array<ArrayBuffer>> }>}
 */
export async function readWithPictures(bytes, name, today) {
  const inside = isZip(bytes) ? await unzip(bytes, /\.(jpe?g|png|webp)$/i) : null, { data, report, pictures } = fromGedcom(inside ? theTree(inside) : bytes, name, today), files = new Map();
  const base = (p) => p.split(/[\\/]/).pop();
  for (const p of pictures) { const hit = inside && [...inside].find(([n]) => n === p.path || base(n) === base(p.path)); if (hit) files.set(p.path, hit[1]); }
  if (files.size) data.pictures = pictures.filter((p) => files.has(p.path));
  return { data, report, files };
}

/** Puts the pictures of a file where they belong, once each one is a page of the tree: with its document, next to a name, or in the album. pageOf(path): its page, or nothing when it didn't come. */
export function hang(data, pictures, pageOf) {
  const byRef = new Map(Object.values(data.people).map((p) => [refOf(p), p]));
  delete data.pictures;
  for (const { path, paper, face, ...p } of pictures) {
    const page = pageOf(path);
    if (!page) continue;
    if (paper) { Object.assign(data.sources[paper], { page, ...(p.marks && { marks: p.marks }) }); continue; }
    for (const r of face ?? []) if (byRef.has(r)) byRef.get(r).photo ??= page;
    // A face on its own, with nothing written about it, is only a face.
    if (!(face?.length && face.length === p.people.length && !p.text && !p.date && !p.place && !p.credit && (!p.title || byRef.get(face[0])?.name === p.title))) (data.pictures ??= []).push({ page, ...p });
  }
  return data;
}
/** The file as people, links and sources of our own. Throws Refused when it isn't a family tree. */
export function fromGedcom(bytes, fileName = 'tree.ged', today = new Date()) {
  const records = parse(decode(bytes));
  if (!records.some((r) => r.tag === 'INDI' && (r.id || r.kids.length)) || !/^(HEAD|INDI)$/.test(records[0].tag)) throw new Refused('That is not a GEDCOM file with people in it.');
  const byId = new Map(records.filter((r) => r.id).toReversed().map((r) => [`${r.tag} ${r.id}`, r]));
  const data = { version: 1, root: null, next: 1, people: {}, links: [], sources: {}, tasks: [] };
  const id = (p) => `${p}${data.next++}`;
  const add = (s) => { const x = { id: id('s'), kind: 'file', ...s }; data.sources[x.id] = x; return x.id; };
  const file = add({ title: clip(fileName, 200) ?? 'tree.ged', says: `Imported on ${today.toISOString().slice(0, 10)}. Nobody has checked it here.` });

  // One source for each book and page the file cites.
  const cited = new Map();
  const cite = (node) => node.kids.flatMap((k) => (k.tag === 'SOUR' ? [k] : k.kids.filter((x) => x.tag === 'SOUR'))).map((c) => {
    const src = byId.get(`SOUR ${ref(c)}`), page = clip(kid(c, 'PAGE')?.value, 300), text = clip(untagged(kid(kid(c, 'DATA'), 'TEXT')?.value ?? kid(c, 'TEXT')?.value ?? kid(src, 'TEXT')?.value), 4000);
    const title = clip(src ? kid(src, 'TITL', 'ABBR')?.value : c.value, 200), repo = kid(src, 'REPO'), house = byId.get(`REPO ${ref(repo)}`);
    // Who wrote it and which archive has it. It's what somebody needs to go and check.
    const where = clip([kid(src, 'AUTH')?.value, kid(src, 'PUBL')?.value, kid(kid(src, 'DATA'), 'AGNC')?.value, clip(kid(house, 'NAME')?.value ?? (ref(repo) ? '' : repo?.value), 200), kid(repo, 'CALN')?.value].map((x) => x?.trim()).filter((x, i, all) => x && !/^https?:\/\/\S+$/.test(x) && all.indexOf(x) === i).join(' · '), 600);
    if (!title && !page && !text) return null;
    const key = JSON.stringify([ref(c), title, page, text]);
    if (!cited.has(key)) cited.set(key, add({ title: [title, page].filter(Boolean).join(', ').slice(0, 300) || 'Source without a title', says: text ?? page ?? title, ...(where && { where }), url: link([page, kid(c, 'WWW')?.value, text, kid(src, 'PUBL')?.value, kid(src, 'WWW')?.value].filter(Boolean).join(' ')) }));
    // A photo or a scan of the paper itself.
    const scan = src && kids(src, 'OBJE').map(picture).find(Boolean);
    if (scan && !scan.paper) { scan.paper = cited.get(key); scan.title ??= data.sources[scan.paper].title; }
    return cited.get(key);
  }).filter(Boolean);

  const noteOf = (n) => untagged(n && ref(n) ? byId.get(`NOTE ${ref(n)}`)?.value ?? byId.get(`SNOTE ${ref(n)}`)?.value : n?.value) || undefined, tellAll = (n) => n.kids.filter((k) => k.tag === 'NOTE' || k.tag === 'SNOTE').map(noteOf).filter(Boolean);
  // Places with coordinates go on the map. _LOC is how German programs keep a place with its own notes.
  const spots = new Map();
  const spot = (plac, name) => {
    const loc = byId.get(`_LOC ${ref(kid(plac, '_LOC'))}`), map = kid(plac, 'MAP') ?? kid(loc, 'MAP'), at = [degrees(kid(map, 'LATI')), degrees(kid(map, 'LONG'))];
    if (!at.every(Number.isFinite) || Math.abs(at[0]) > 85 || Math.abs(at[1]) > 180) return undefined;
    const key = loc?.id ?? name;
    if (!spots.has(key)) { const l = { id: id('l'), name: clip(kid(loc, 'NAME')?.value, 200) ?? name, at, notes: clip(noteOf(kid(loc, 'NOTE')), 2000) }; (data.places ??= {})[l.id] = l; spots.set(key, l.id); }
    return spots.get(key);
  };
  const happened = (e, cites = true) => { if (!e || secret(e)) return undefined; const plac = kid(e, 'PLAC', '_PLACE'), day = kid(e, 'DATE', '_DATE'), date = plainDate(day?.value) ?? clip(kid(day, 'PHRASE')?.value, 90), place = clip(plac?.value || address(kid(e, 'ADDR')), 200)?.replace(/\s*,(\s*,)*\s*/g, ', ').replace(/^, |, $/g, ''), at = place && spot(plac, place); const sort = Number(kid(e, '_SORT')?.value) || undefined, says = cites && (date || place) ? [...new Set(cite({ kids: kids(e, 'SOUR') }))] : []; return date || place ? { date, place, ...(at && { at }), ...(sort && { sort }), ...(says.length && { sources: says }) } : undefined; };
  /** The first one that says something. what: when it isn't the thing itself but the closest we have, like a baptism for a birth. */
  const event = (n, tag, ...near) => { for (const t of [tag, ...near]) for (const k of kids(n, t)) { const e = happened(k); if (e) return { ...e, ...(t !== tag && { what: t }) }; } };
  const sureOf = (n) => /^(proven|probable|lead|context)$/.exec(kid(n, '_SURE')?.value.trim() ?? '')?.[0];
  /** What an event says beyond when and where: its own words and its notes. "Y" only means that it happened. */
  const roles = (n) => kids(n, 'ASSO').map((a) => [clip(kid(a, 'RELA', 'ROLE')?.value, 200), clip(kid(a, 'PHRASE')?.value, 200) ?? called(ref(a))].filter(Boolean).join(': ')).filter(Boolean);
  /** The name somebody has in the file, before everybody is in. */
  const called = (r) => { const n = byId.get(`INDI ${r}`); return n && nameOf(kid(n, 'NAME') ?? { value: '', kids: [] }); };
  const temple = (e) => [kid(e, 'TEMP')?.value, /^(BAPL|CONL|WAC|INIL|ENDL|SLGC|SLGS)$/.test(e.tag) && kid(e, 'STAT')?.value].filter(Boolean).join(', ');
  const words = (e, used) => clip([e.value.trim() !== 'Y' && e.value.trim() !== used && !ref(e) && untagged(e.value), kid(e, 'CAUS')?.value, temple(e), ...roles(e), ...tellAll(e)].filter(Boolean).join('\n'), NOTES);
  /** What a program added of its own and somebody wrote. We don't know what each one means, so it comes with the file's own word. */
  const extras = (r) => r.kids.filter((e) => /^_[A-Z]/.test(e.tag) && !INNER.test(e.tag) && !SOLDIER.test(e.tag) && !COUPLE.includes(e.tag) && !secret(e) && readable(e)).map((e) => ({ what: '_MORE', ...happened(e), text: clip([`${clip(kid(e, 'TYPE')?.value, 100) ?? e.tag.slice(1).toLowerCase().replaceAll('_', ' ')}${words(e) ? ': ' : ''}${words(e) ?? ''}`].join(''), NOTES) }));
  /** Everything else that happened to somebody, in the order of the file. */
  const life = (r, birth, death) => {
    const main = [[birth, 'BIRT', '_BIRT'], [death, 'DEAT', '_DEAT']], same = (a, b) => a.date === b.date && a.place === b.place;
    const more = r.kids.filter((e) => LIFE.includes(e.tag) || SOLDIER.test(e.tag)).map((e) => {
      if (kid(e, '_MORE')) return { tag: e.tag, what: '_MORE', ...happened(e), text: [kid(e, 'TYPE')?.value, words(e)].filter(Boolean).join(': ') };
      const custom = /^(EVEN|FACT)$/.test(e.tag), type = clip(kid(e, 'TYPE')?.value, 200), what = type ?? (custom ? clip(e.value.trim() === 'Y' ? '' : e.value, 200) : null) ?? (SOLDIER.test(e.tag) ? 'MILI' : e.tag);
      return { tag: e.tag, what, ...happened(e), text: words(e, custom && !type ? e.value.trim() : null), sure: sureOf(e) };
    }).filter((e) => (e.date || e.place || e.text) && !main.some(([m]) => m?.what === e.tag && same(m, e) && !e.text) && !(e.tag === 'OCCU' && !e.date && !e.place)).map(({ tag, ...e }) => e);
    // Files with two births or two deaths disagree with themselves. Both are shown.
    for (const [m, tag, other] of main) for (const k of kids(r, tag)) { const e = happened(k); if (e && m && !m.what && !same(m, e)) more.push({ what: other, ...e, text: words(k) }); }
    // Godparents, witnesses and neighbours: people next to somebody who aren't their parents.
    for (const a of kids(r, 'ASSO')) { const text = roles({ kids: [a] })[0]; if (text) more.push({ what: '_ASSO', text: [text, ...tellAll(a)].join('\n'), ...(byId.has(`INDI ${ref(a)}`) && { with: ref(a) }) }); }
    more.push(...extras(r));
    return more.slice(0, 200);
  };

  const pictures = [], shown = new Map();
  const picture = (n) => {
    const m = ref(n) ? byId.get(`OBJE ${ref(n)}`) : n, path = clip(kid(m, 'FILE')?.value, 500);
    if (!path || !/\.(jpe?g|png|webp)$/i.test(path)) return null;
    if (!shown.has(m)) {
      const from = kid(m, 'SOUR'), said = ref(from) ? byId.get(`SOUR ${ref(from)}`) : from, web = [kid(from, 'PAGE')?.value, kid(said, 'PUBL')?.value, said?.value].filter(Boolean).join(' ');
      const p = { path, title: clip(kid(m, 'TITL')?.value ?? kid(kid(m, 'FILE'), 'TITL')?.value, 300), text: clip(noteOf(kid(m, 'NOTE')), 2000), ...happened(m, false), credit: clip(ref(from) ? kid(said, 'TITL')?.value : from?.value, 300), url: link(web), sure: sureOf(m), people: [] };
      // Where each thing is on a page: left, top, width and height as parts of 1, and what it says.
      const marks = kids(m, '_MARK').map((k) => { const [, x, y, w, t, text] = /^([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+) (.+)$/s.exec(k.value) ?? [], at = [x, y, w, t].map(Number); return { at, text: clip(text, 300) }; }).filter((k) => k.text && k.at.every((n) => n >= 0 && n <= 1)).slice(0, 60);
      if (marks.length) p.marks = marks;
      shown.set(m, p); pictures.push(p);
    }
    return shown.get(m);
  };
  const mine = new Map(), dead = new Set(), private_ = new Set(), recordOf = new Map();
  const nameOf = (n) => clip(n.value.replace(/[/_]/g, ' ').replace(/\s+/g, ' ').replace(/ +,/g, ',') || [kid(n, 'GIVN')?.value, kid(n, 'SURN')?.value].filter(Boolean).join(' '), 200);
  for (const r of records) if (r.tag === 'INDI') {
    // A few files repeat a number, or forget it. Nobody is left out because of that.
    let key = r.id ?? `?${data.next}`;
    while (mine.has(key)) key += '~';
    const names = kids(r, 'NAME').map(nameOf).filter(Boolean), end = clip(kid(kid(r, 'NAME'), 'NSFX')?.value.replaceAll('/', ''), 40);
    if (names[0] && end && !names[0].toLowerCase().includes(end.toLowerCase())) names[0] += ` ${end}`;
    const said = clip(/\/([^/]+)\//.exec(kid(r, 'NAME')?.value ?? '')?.[1].replaceAll('_', ' ') ?? kid(kid(r, 'NAME'), 'SURN')?.value, 100), surname = said && names[0]?.includes(said) ? said : undefined;
    const others = [...names.slice(1), ...kids(r, 'NAME').flatMap((n) => n.kids.filter((k) => /^(_AKA|_MARNM|TRAN|ROMN|FONE|_HEB)$/.test(k.tag)).map(nameOf)), ...kids(r, 'ALIA').filter((n) => !ref(n)).map(nameOf)].filter((n) => n && n !== names[0]);
    const sex = /^[MF]/i.exec(kid(r, 'SEX')?.value ?? '')?.[0].toUpperCase(), cause = clip(kid(kid(r, 'DEAT'), 'CAUS')?.value ?? kid(r, '_DCAUSE')?.value, 300);
    const notes = [...new Set(others)].map((n) => `Also: ${n}.`).concat(kids(r, 'NAME').flatMap((n) => kids(n, 'NICK')).map((n) => `Nickname: ${n.value}.`), kids(r, 'OCCU').map((n) => n.value && !happened(n) && `Work: ${n.value}.`), cause && `Cause of death: ${cause}.`, tellAll(r), [...kids(r, 'NAME'), ...kids(r, 'BIRT').slice(0, 1), ...kids(r, 'DEAT').slice(0, 1)].filter((n) => !secret(n)).flatMap(tellAll)).filter(Boolean).join('\n');
    const p = { id: id('p'), ref: key, name: names[0] ?? '?', ...(surname && { surname }), sex, birth: event(r, 'BIRT', 'BAPM', 'CHR'), death: event(r, 'DEAT', 'BURI', 'CREM'), living: false, notes: clip(notes, NOTES), sources: [...new Set(cite(r))] };
    // The family agreed to show where somebody alive was born. Never when.
    if (p.birth?.place && kid(kid(r, 'BIRT'), '_SHOW')?.value.trim() === 'Y') p.birth.show = true;
    const more = life(r, p.birth, p.death);
    if (more.length) p.life = more;
    for (const o of [r, ...r.kids].flatMap((k) => kids(k, 'OBJE'))) { const x = picture(o); if (x && !x.people.includes(key)) x.people.push(key); if (x && kid(o, '_PRIM')?.value.trim() === 'Y') (x.face ??= []).push(key); }
    data.people[p.id] = p;
    mine.set(key, p); recordOf.set(p, r);
    if (r.kids.some((k) => /^(DEAT|BURI|CREM|PROB)$/.test(k.tag) && !/^n(o)?$/i.test(k.value.trim()))) dead.add(p);
    if (secret(r)) private_.add(p);
  }

  // Families
  const pairs = [], latest = new Map(), before = (p, y) => { if (Number.isFinite(y) && !(latest.get(p) <= y)) latest.set(p, y); };
  for (const f of records) if (f.tag === 'FAM') {
    const parents = [...new Set(f.kids.filter((k) => k.tag === 'HUSB' || k.tag === 'WIFE').map((k) => { const p = mine.get(ref(k)); if (p && !p.sex && !kid(recordOf.get(p), 'SEX')) p.sex = k.tag === 'HUSB' ? 'M' : 'F'; return p; }).filter(Boolean))].slice(0, 2);
    const own = cite({ kids: kids(f, 'SOUR') }), shared = f.kids.filter((e) => COUPLE.includes(e.tag) && !secret(e) && !/^n(o)?$/i.test(e.value.trim())).map((e) => { const type = clip(kid(e, 'TYPE')?.value, 200), own = /^(EVEN|FACT)$/.test(e.tag), what = own ? (kid(e, '_MORE') ? '_MORE' : type) ?? (e.value.trim() === 'Y' ? undefined : clip(e.value, 200)) ?? (happened(e) || words(e) ? e.tag : undefined) : e.tag; if (what === '_MORE') return { what, ...happened(e), text: [kid(e, 'TYPE')?.value, words(e)].filter(Boolean).join(': ') }; return what && { what, ...happened(e), text: words(e, own && !type ? e.value.trim() : null) }; }).filter((e) => e && (!/^(CENS|RESI|NCHI|SLGS)$/.test(e.what) || e.date || e.place || e.text)).concat(extras(f)), said = clip(tellAll(f).filter((x) => !/, child of .+: (proven|probable)\. /.test(x)).join('\n'), NOTES);
    for (const p of parents) {
      const other = parents.find((x) => x !== p)?.ref;
      if (other) (p.with ??= []).push(other);
      for (const e of shared) { (p.life ??= []).push({ ...e, with: other }); p.sources = union(p.sources, e.sources); }
      p.sources = union(p.sources, cite({ kids: f.kids.filter((e) => COUPLE.includes(e.tag)) }));
      if (said) (p.life ??= []).push({ what: '_PAIR', text: said, with: other });
    }
    for (const c of kids(f, 'CHIL')) {
      const child = mine.get(ref(c));
      if (!child) continue;
      const how = kids(recordOf.get(child), 'FAMC').find((x) => ref(x) === f.id), kind = kid(how, 'PEDI')?.value;
      // Only what is cited for this child in this family. The paper of the wedding says nothing about who was born later.
      const sources = [...own, ...cite({ kids: [c, how].filter(Boolean) })], denied = /disproven/i.test(kid(how, 'STAT')?.value ?? '');
      for (const parent of parents) if (parent !== child) {
        const as = (kind ?? kid(c, parent.sex === 'F' ? '_MREL' : '_FREL')?.value ?? '').toLowerCase();
        pairs.push({ child, parent, family: f, sources, denied, said: kids(c, '_PROOF').map((x) => x.value.split(' ')).find(([who]) => mine.get(who?.replaceAll('@', '')) === parent)?.[1], adopted: NOT_BIRTH.test(as) ? as : null });
      }
    }
  }
  // The family by blood first, so an adoption never takes its place.
  pairs.sort((a, b) => !!(a.adopted || a.denied) - !!(b.adopted || b.denied));
  const placed = new Map(), up = new Map(), parents = new Set(), odd = [];
  // Nobody without children yet can be anybody's ancestor, and that's most people.
  const above = (from, target) => { if (from === target) return true; if (!parents.has(target)) return false; const seen = new Set([from]); for (const p of seen) for (const q of up.get(p) ?? []) { if (q === target) return true; seen.add(q); } return false; };
  for (const { child, parent, family, sources, said, adopted, denied } of pairs) {
    if (placed.get(child)?.has(parent)) continue;
    const here = [...(placed.get(child)?.values() ?? [])].filter((x) => x.solid);
    // Nobody has to be born to those who adopted them, but they still had to be alive.
    const wrong = (!adopted && misfit(child, parent)) || (above(parent, child) ? 'It would make somebody their own ancestor.' : null);
    const second = denied ? 'Your file says this was disproven.' : adopted ? `Marked as "${adopted}" in your file.` : here.some((x) => x.family !== family) && (here.length >= 2 || here.some((x) => x.family !== family && parent.sex && x.sex === parent.sex)) ? 'Your file has other parents for this person too.' : null;
    if (wrong) odd.push({ id: child.id, name: child.name, why: wrong });
    // Only our own files carry this mark, so it's something the person had already proven. It never saves an impossible link.
    const solid = !wrong && !second, proven = solid && said === 'proven';
    data.links.push({ child: child.id, parent: parent.id, grade: proven ? 'proven' : solid ? 'probable' : 'lead', ...(/^(proven|probable|family)$/.test(said) ? { said } : {}), why: `It was in your file${/^(proven|probable|family)$/.test(said) ? ` as ${said}` : ''}. ${wrong ?? second ?? (proven ? 'Nobody has read the document again here.' : 'Nobody has checked it against a document here.')}`, sources: [...new Set([file, ...sources])] });
    if (!placed.has(child)) placed.set(child, new Map());
    placed.get(child).set(parent, { solid, sex: parent.sex, family });
    if (solid) { up.set(child, [...(up.get(child) ?? []), parent]); parents.add(parent); }
  }

  // Who may be alive: nobody recorded a death, and they could have been born less than 110 years ago.
  // Without a birth, the latest it could be: before anything that happened to them, a generation before their children, and not long after their parents.
  const known = new Set();
  for (const p of Object.values(data.people)) {
    const b = range(p.birth?.date);
    if (b && Number.isFinite(b[1])) { latest.set(p, b[1]); known.add(p); continue; }
    for (const e of p.life ?? []) before(p, (range(e.date)?.[1] ?? NaN) - (e.what === 'MARR' ? 14 : 0));
    before(p, range(p.death?.date)?.[1] ?? NaN);
  }
  const lines = [...up].flatMap(([child, all]) => all.map((parent) => [child, parent]));
  for (let i = 0, moved = true; moved && i < 60; i++) {
    moved = false;
    const lower = (p, y) => { if (!known.has(p) && Number.isFinite(y) && !(latest.get(p) <= y)) { latest.set(p, y); moved = true; } };
    for (const [child, parent] of lines) { lower(parent, latest.get(child) - 14); lower(child, latest.get(parent) + 50); }
  }
  let unsure = 0;
  const now = today.getFullYear();
  for (const p of Object.values(data.people)) if (!dead.has(p) || private_.has(p)) {
    const y = latest.get(p);
    if (y === undefined && !private_.has(p)) unsure++;
    p.living = private_.has(p) || y === undefined || y >= now - 110;
    // We hide them to be safe. It doesn't mean we know they're alive.
    if (p.living && (private_.has(p) || !known.has(p) || y < now - 90)) p.maybe = true;
  }
  for (const p of Object.values(data.people)) if (p.life) inOrder(p.life);
  // Pictures of places and papers that belong to nobody in particular.
  for (const r of records) if (r.tag === 'OBJE') picture(r);
  // Our own records: the stories of the family, and what we would like to ask it. Other programs skip them.
  const told = (tag) => records.filter((r) => r.tag === tag).map((r) => ({ title: clip(kid(r, 'TITL')?.value, 300), text: clip(kid(r, 'TEXT')?.value, 8000) })).filter((x) => x.title || x.text);
  const stories = told('_STORY'), questions = told('_ASK');
  // What we know of the relatives who come from the same couple.
  const branches = records.filter((r) => r.tag === '_BRANCH').map((r) => ({ title: clip(kid(r, 'TITL')?.value, 300), text: clip(kid(r, 'TEXT')?.value, 8000), sure: sureOf(r), people: kids(r, '_WHO').map(ref).filter((x) => mine.has(x)), ...(kid(r, '_PLACE') && { places: kids(r, '_PLACE').map((p) => spot(p, clip(p.value, 200))).filter(Boolean) }) })).filter((x) => x.title || x.text);
  if (branches.length) data.branches = branches;
  if (stories.length) data.stories = stories;
  if (questions.length) data.questions = questions;
  // Which books were searched, also where nothing was found.
  const searched = told('_SEARCH');
  if (searched.length) data.searched = searched;
  // The same words in other languages.
  for (const r of records) if (r.tag === '_SAID' && isLang(r.value.trim())) { const from = clip(kid(r, 'FROM')?.value, 8000), to = clip(kid(r, 'TO')?.value, 8000); if (from && to) ((data.said ??= {})[r.value.trim()] ??= {})[from] = to; }
  // Some programs say who the tree is about.
  data.root = (mine.get(ref(kid(records[0], '_HME', '_ROOT'))) ?? Object.values(data.people)[0]).id;
  const all = Object.values(data.people), strange = all.flatMap((p) => doubts(p, now, up.get(p)).map((why) => ({ id: p.id, name: p.name, why }))), twice = twins(data.people);
  const maker = records[0].tag === 'HEAD' ? kid(records[0], 'SOUR') : undefined;
  return { data, report: {
    program: programOf(`${maker?.value ?? ''} ${kid(maker, 'NAME')?.value ?? ''} ${kid(maker, 'CORP')?.value ?? ''}`), people: all.length, links: data.links.length, sources: cited.size, living: all.filter((p) => p.living).length, unsure, odd: odd.slice(0, 50), oddCount: odd.length,
    // Dates that can't be right, people who are probably there twice, and parents with no document behind them.
    doubts: strange.slice(0, 50), doubtCount: strange.length, twins: twice.slice(0, 50).map(([a]) => ({ id: a, name: data.people[a].name, born: data.people[a].birth.date })), twinCount: twice.length, bare: data.links.filter((l) => l.grade !== 'lead' && l.sources.length < 2).length, solid: data.links.filter((l) => l.grade !== 'lead').length, proven: data.links.filter((l) => l.grade === 'proven').length,
  }, pictures };
}
