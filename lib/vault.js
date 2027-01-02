// @ts-check
/** @import { Family, Grade, NewNote, Note, Picture } from './types.ts' */
// Locks and opens a shared tree in the browser. The key travels in the link, after the #, and never reaches a server.
import { far, near } from './direct.js';
import { sureOf } from './proof.js';
import { asSearched, onlySaid } from './said.js';
import { refOf, union } from './shared.js';

/** @typedef {{ title: string, data: Family, kept?: boolean, account?: boolean }} Kept What a link holds. kept: somebody put the file there by hand. account: it follows an account. */
/** @typedef {{ id?: string, whole?: boolean, pics?: Record<string, string> }} Share The account's side of a link (trees.share). */
/** @typedef {{ page: string, key: string, size: number, put: (file: string) => void }} Todo A picture that has to go up. */
/** @typedef {{ lock: CryptoKey, gate: string }} Keys */

const b64 = (/** @type {Uint8Array} */ u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''); };
const un64 = (/** @type {string} */ s) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
export const secret = (n = 32) => b64(crypto.getRandomValues(new Uint8Array(n)));
const through = async (/** @type {Uint8Array<ArrayBuffer>} */ bytes, /** @type {CompressionStream | DecompressionStream} */ stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const text = new TextEncoder(), plain = new TextDecoder();

/** @param {string} key @returns {Promise<Keys>} */
async function derive(key) {
  const base = await crypto.subtle.importKey('raw', un64(key), 'HKDF', false, ['deriveKey', 'deriveBits']);
  const how = (/** @type {string} */ info) => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: text.encode(info) });
  return { lock: await crypto.subtle.deriveKey(how('bisnonno tree'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']), gate: b64(new Uint8Array(await crypto.subtle.deriveBits(how('bisnonno gate'), base, 256))) };
}
/** kind keeps a comment from being passed off as a tree, or the other way round. @param {CryptoKey} lock @param {string} kind @param {unknown} value */
async function seal(lock, kind, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), packed = await through(text.encode(JSON.stringify(value)), new CompressionStream('gzip'));
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text.encode(kind) }, lock, packed)), out = new Uint8Array(12 + body.length);
  out.set(iv); out.set(body, 12);
  return b64(out);
}
/** @param {CryptoKey} lock @param {string} kind @param {string} data */
async function unseal(lock, kind, data) {
  const b = un64(data);
  return JSON.parse(plain.decode(await through(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: text.encode(kind) }, lock, b.subarray(12))), new DecompressionStream('gzip'))));
}

/** A request that never comes back counts as being offline. A picture takes a moment, and sending a whole tree from a phone can take a while. @param {string} what @param {object} body */
export async function call(what, body, wait = what === 'look' || what === 'looks' ? 30_000 : 180_000) {
  let r;
  try { r = await fetch('/api/trees/', { signal: AbortSignal.timeout(wait), method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ do: what, ...body }) }); } catch { throw Object.assign(new Error('offline'), { status: 0 }); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.message ?? 'failed'), { status: r.status });
  return j;
}

/** A message to the server can't be bigger, so a big tree goes in parts of this size. */
const PART = 3_900_000, PARTS = 5;
/** All of it but the start goes next to the pictures, where the browser gets it without passing through our server. A small one isn't worth it. */
const START = 1000, SMALL = 30_000;
const startOf = (/** @type {string} */ whole) => (whole.length < SMALL ? whole.length : whole.length > PART * (PARTS - 1) ? PART : START);

/** The parts of a note that can be there or not. Whatever else somebody put in is left out. @param {Partial<Note>} n @returns {Partial<Note>} */
const said = ({ is, to, who, on, agent }) => ({
  ...(is && ['me', 'fix', 'done'].includes(is) && { is }), ...(typeof to === 'string' && { to }), ...(typeof who === 'string' && { who }), ...(agent === true && { agent: true }),
  ...(on && ['picture', 'place', 'story', 'question'].includes(on.what) && typeof on.title === 'string' && { on: { what: on.what, title: on.title.slice(0, 200), ...(typeof on.id === 'string' && { id: on.id }) } }),
});
/** A tree somebody shared, once opened. via: how to reach the store. The browser goes over the internet, and our server is already there. */
export class Shared {
  /** Made from the key the first time they're needed. @type {Keys | undefined} */
  keys;
  /** Pictures opened already, by name. @type {Map<string, Promise<string>>} */
  #seen = new Map();
  /** Pictures sent since, which no version uses yet. @type {string[]} */
  #mine = [];
  /** Pictures waiting for one batch of direct storage links. @type {Map<string, { ok: (u: string | null) => void, no: (e: unknown) => void }[]>} */
  #want = new Map();
  /** @param {{ id: string, key: string, owner?: string, via?: (what: string, body: object) => Promise<any> }} link */
  constructor({ id, key, owner, via = call }) { this.id = id; this.key = key; this.owner = owner; this.via = via; }
  /** @param {Omit<Kept, 'data'> & { data: Pick<Family, 'people' | 'links' | 'sources'> & Partial<Family> }} value */
  static async create(value) {
    const s = new Shared({ id: '', key: secret(), owner: secret() }), { lock, gate } = await s.#open(), whole = await seal(lock, 'tree', value), big = whole.length > PART;
    if (whole.length > PART * PARTS) throw Object.assign(new Error('Wrong tree'), { status: 413 });
    s.id = (await call('create', { tree: big ? await seal(lock, 'tree', { title: value.title, data: { people: {}, links: [], sources: {} } }) : whole, gate, owner: s.owner })).id;
    if (big) try { await s.replace(value, whole); } catch (e) { await s.remove().catch(() => {}); throw e; }
    return s;
  }
  /** @param {string} hash */
  static from(hash) { const m = /^#([\w-]{16})\.([\w-]{43})(?:\.([\w-]{43}))?$/.exec(hash); return m && new Shared({ id: m[1], key: m[2], owner: m[3] }); }
  async #open() { return this.keys ??= await derive(this.key); }
  /** @param {string} base */
  link(base, { owner = false } = {}) { return `${base}#${this.id}.${this.key}${owner && this.owner ? `.${this.owner}` : ''}`; }
  /** @param {string} what */
  async #with(what, body = {}) { return this.via(what, { id: this.id, gate: (await this.#open()).gate, ...body }); }
  /** Something big, straight from the storage when the browser can go there. Our own server is already inside. @param {string} what @param {object} body @returns {Promise<string>} */
  async #bring(what, body) {
    if (this.via !== call || !near()) return (await this.#with(what, body)).data;
    const { at, data } = await this.#with(what, { ...body, direct: true });
    return data ?? await (await far(at))?.text() ?? (await this.#with(what, body)).data;
  }
  /** Something big, to the storage. Gives back what the server said, with its name there. @param {string} what @param {string} data */
  async #send(what, data) {
    const mine = { owner: this.owner };
    if (this.via === call && near() && data.length > SMALL) { const said = await this.#with(what, { size: data.length, ...mine }); if (await far(said.at, { method: 'PUT', body: data })) return said; }
    return this.#with(what, { data, ...mine });
  }
  /** @param {{ id: string, at: string, data: string, own?: boolean }[]} list @returns {Promise<Note[]>} */
  async #notes(list) { const { lock } = await this.#open(); return (await Promise.all(list.map(async (n) => { try { const v = await unseal(lock, 'note', n.data); return { id: n.id, at: n.at, name: String(v.name), text: String(v.text), person: v.person ?? null, ...said(v), ...(n.own === true && { own: true }) }; } catch { return null; } }))).filter((n) => n !== null); }
  /** @returns {Promise<{ value: Kept, notes: Note[] }>} */
  async open(again = false) {
    const r = await this.#with('open');
    let whole = r.tree;
    // A new version can take the place of this one before all of it has come.
    try { for (const part of r.parts ?? []) whole += await this.#bring('slice', { part }); } catch (e) { if (again || /** @type {{ status?: number }} */ (e).status !== 404) throw e; return this.open(true); }
    return { value: await unseal((await this.#open()).lock, 'tree', whole), notes: await this.#notes(r.notes) };
  }
  async notes() { return this.#notes((await this.#with('notes')).notes); }
  /** lib/talk.js says what each part means. Whoever has the owner's key speaks as the one who keeps the tree. @param {Omit<NewNote, 'person'> & { person?: string | null }} n @param {string} writer @returns {Promise<{ id: string }>} */
  async note({ name, text: words, person = null, ...more }, writer) { return this.#with('note', { data: await seal((await this.#open()).lock, 'note', { name, text: words, person, ...said(more) }), writer, ...(more.is === 'me' && { quiet: true }), ...(this.owner && { owner: this.owner }) }); }
  /** @param {string} note @param {string} writer */
  unnote(note, writer) { return this.#with('unnote', { note, writer, owner: this.owner }); }
  /** @param {Parameters<typeof Shared.create>[0]} value @param {string} [sealed] */
  async replace(value, sealed) {
    const whole = sealed ?? await seal((await this.#open()).lock, 'tree', value), parts = [];
    if (whole.length > PART * PARTS) throw Object.assign(new Error('Wrong tree'), { status: 413 });
    const start = startOf(whole);
    for (let at = start; at < whole.length; at += PART) parts.push((await this.#send('part', whole.slice(at, at + PART))).part);
    return this.#with('replace', { tree: whole.slice(0, start), ...(parts.length && { parts }), pics: [...Object.values(value.data.people ?? {}).map((p) => p.photo), ...(value.data.pictures ?? []).map((p) => p.file)].filter(Boolean), ...(this.#mine.length && { mine: this.#mine }), ...(value.kept === true && { hand: true }), owner: this.owner });
  }
  /** dataUrl in, name of the locked picture out. @param {string} dataUrl @returns {Promise<string>} */
  async addPicture(dataUrl) { const { pic } = await this.#send('picture', await seal((await this.#open()).lock, 'picture', dataUrl)); this.#mine.push(pic); return pic; }
  /** Coalesces concurrent picture requests in one tick into a single looks batch when direct storage is available. @param {string} pic @returns {Promise<string | null>} */
  #link(pic) {
    return new Promise((ok, no) => {
      const first = !this.#want.size, list = this.#want.get(pic) ?? [];
      list.push({ ok, no });
      this.#want.set(pic, list);
      if (first) setTimeout(() => { void this.#flush(); }, 0);
    });
  }
  async #flush() {
    const all = [...this.#want.entries()];
    this.#want.clear();
    for (let i = 0; i < all.length; i += 60) {
      const batch = all.slice(i, i + 60);
      try {
        const { at } = await this.#with('looks', { pics: batch.map(([p]) => p), direct: true });
        for (const [pic, waiters] of batch) {
          if (!at) for (const w of waiters) w.ok(null);
          else if (Object.hasOwn(at, pic)) for (const w of waiters) w.ok(at[pic]);
          else for (const w of waiters) w.no(Object.assign(new Error('There is no picture here'), { status: 404 }));
        }
      } catch (e) {
        const stale = /** @type {{ status?: number, message?: string }} */ (e).status === 400 && /** @type {{ message?: string }} */ (e).message === 'Unknown action';
        for (const [, waiters] of batch) for (const w of waiters) if (stale) w.ok(null); else w.no(e);
      }
    }
  }
  /** @param {string} pic */
  picture(pic) {
    const open = async () => {
      let data;
      if (this.via === call && near()) {
        const at = await this.#link(pic);
        if (at) data = await (await far(at))?.text();
      }
      data ??= await this.#bring('look', { pic });
      const url = await unseal((await this.#open()).lock, 'picture', data);
      if (!/^data:image\/(jpeg|png|webp);base64,/.test(url)) throw new Error('not a picture');
      return url;
    };
    const known = this.#seen.get(pic) ?? open().catch((e) => { this.#seen.delete(pic); throw e; });
    this.#seen.set(pic, known);
    return known;
  }
  remove() { return this.#with('remove', { owner: this.owner }); }
}

/** What goes out when details of people who may be alive stay home: their name, and where they sit. @param {Family} data @returns {Family} */
export function withoutLiving(data) {
  const people = /** @type {Family['people']} */ (Object.fromEntries(Object.entries(data.people).map(([k, p]) => [k, p.living ? { id: p.id, ref: p.ref, name: p.name, sex: p.sex, photo: p.photo, living: true, ...(p.maybe && { maybe: true }), sources: [], ...(p.birth?.show && { birth: { place: p.birth.place, at: p.birth.at, show: true, ...(p.birth.sort && { sort: p.birth.sort }) } }) } : p])));
  const links = data.links.map((l) => (people[l.child].living || people[l.parent].living ? { ...l, why: '', sources: [], second: undefined } : l));
  const used = new Set([...Object.values(people).flatMap((p) => p.sources), ...links.flatMap((l) => l.sources)]);
  const alive = new Set(Object.values(people).filter((p) => p.living).map(refOf)), out = /** @type {Partial<Family>} */ ({}), shy = (/** @type {{ with?: string }} */ e) => !!e.with && alive.has(e.with);
  // A wedding tells as much about one as about the other.
  for (const [k, p] of Object.entries(people)) if (p.life?.some(shy)) people[k] = { ...p, life: p.life.filter((e) => !shy(e)) };
  // A picture of somebody who may be alive stays home. One of a place or a paper goes.
  if (data.pictures) out.pictures = data.pictures.filter((x) => !x.people.some((p) => alive.has(p)) && (!x.paper || used.has(x.paper)));
  if (data.places) { const at = new Set([...Object.values(people).flatMap((p) => [p.birth, p.death, ...(p.life ?? [])]), ...(out.pictures ?? [])].map((e) => e?.at).concat((data.branches ?? []).flatMap((b) => b.places ?? []))); out.places = Object.fromEntries(Object.entries(data.places).filter(([k]) => at.has(k))); }
  for (const k of /** @type {const} */ (['stories', 'questions', 'branches', 'searched', 'said'])) if (data[k]) Object.assign(out, { [k]: data[k] });
  // The list of things to do, and what the second reader wrote, are nobody else's business.
  return onlySaid({ ...(data.title && { title: data.title }), version: data.version, root: data.root, next: data.next, tasks: [], people, links, sources: Object.fromEntries(Object.entries(data.sources).filter(([k]) => used.has(k))), ...out });
}

/**
 * The account's tree as the family sees it. todo: the pictures that have to go up first, each with where its new name goes.
 * title: the name of the tree, which can be translated like the rest.
 * whole: also the scans, the album and where we looked. Links made before those existed don't get them until the person says so.
 * @param {Family} family @param {{ whole?: boolean, log?: (Parameters<typeof asSearched>[0] & { type: string })[], title?: string }} [how]
 */
export function forFamily(family, { whole = false, log = [], title } = {}) {
  const d = { ...structuredClone(family), title }, todo = /** @type {Todo[]} */ ([]);
  d.pictures = whole ? [...(d.pictures ?? []), ...Object.values(d.sources).filter((s) => s.page && !s.page.endsWith('.pdf')).map((s) => /** @type {Picture} */ ({ paper: s.id, page: s.page, title: s.title, ...(s.says && s.says !== s.title && { text: s.says }), people: [], ...(s.marks && { marks: s.marks }) }))] : undefined;
  if (whole) {
    const alive = Object.values(d.people).filter((p) => p.living).map((p) => p.name);
    const rows = log.filter((r) => r.type === 'search').map(asSearched).filter((r) => !alive.some((n) => `${r.title} ${r.text}`.includes(n)));
    if (rows.length) d.searched = [...(d.searched ?? []), ...rows.toReversed()];
  }
  const data = withoutLiving(d);
  for (const l of data.links) { if (l.grade !== 'lead') l.said = sureOf(l); if (l.second) l.second = { result: l.second.result }; delete l.proposed; delete l.doubted; delete l.by; delete l.via; }
  for (const x of Object.values(data.sources)) { delete x.page; delete x.marks; delete x.by; }
  for (const p of Object.values(data.people)) if (p.photo) todo.push({ page: p.photo, key: p.photo, size: 900, put: (file) => { p.photo = file; } });
  for (const x of data.pictures ?? []) if (x.page) { const { page } = x; delete x.page; todo.push({ page, key: `s:${page}`, size: 1500, put: (file) => { x.file = file; } }); }
  return { data, todo };
}
/** A picture that didn't make it leaves no empty frame. @param {Family} data */
export const settle = (data) => { for (const p of Object.values(data.people)) if (/^g\d+\.\w+$/.test(p.photo ?? '')) delete p.photo; if (data.pictures) data.pictures = data.pictures.filter((x) => x.file); return data; };
/** Every picture and photo of a tree in a link, by the name it has there. @param {Family | undefined} data */
export const filesOf = (data) => union((data?.pictures ?? []).map((p) => p.file), Object.values(data?.people ?? {}).map((p) => p.photo)).filter((x) => !!x).map(String);
/** The pictures of the link that are really there. A file put there by hand takes the old ones away, and the account doesn't hear about it. @param {Kept} value @param {Share} share */
export const standing = (value, share) => { const there = new Set(filesOf(value.data)); return Object.fromEntries(Object.entries(share.pics ?? {}).filter(([, file]) => there.has(file))); };
/** A link that shows a file put there by hand can have things the account doesn't. It stays as it is until they are brought in or the person says to show the account instead, also when it followed the account before. @param {Kept} value @param {Share} share */
export const apart = (value, share) => !!(value.kept || (value.data?.pictures && !share.whole));
