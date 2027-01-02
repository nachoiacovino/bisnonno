/**
 * Shared trees. Everything arrives encrypted: the key is in the part of the link that browsers never send.
 * Two secrets are checked here, and only their hashes are kept:
 *   gate   comes from the key, so only somebody with the whole link can open the tree or comment
 *   owner  only in the owner's link: replace the tree, remove comments, delete everything
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { MAX_PICS } from './limits.js';

export interface Store {
  get(path: string): Promise<{ text: string; tag: string } | null>;
  /** tag: only write if nobody changed it since. Throws Conflict. */
  put(path: string, text: string, tag?: string): Promise<void>;
  del(paths: string[]): Promise<void>;
  /** An address to read one from, or to leave one of this size, without it passing through here. */
  link?(path: string): Promise<string>;
  room?(path: string, size: number): Promise<string>;
}
export class Conflict extends Error {}
export class No extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

/** own: it came with the owner's key. */
interface Note { id: string; at: string; data: string; by: string; own?: true }
/** loose: parts of a big tree that arrived and aren't in use yet. young: when each picture arrived that no version has used yet. */
interface Meta { gate: string; owner: string; made: string; changed: string; notes: Note[]; pics?: string[]; loose?: string[]; young?: Record<string, number> }

/** A message can't be bigger than this, so a bigger tree comes in parts: the first one in the database, and the others next to the photos. Five parts are about 250,000 people. */
export const MAX_TREE = 4_000_000;
const MAX_PARTS = 5;
/** The app and our server can be sending a new version at the same time. Neither takes away what the other has just brought. */
const YOUNG = 15 * 60_000;
const MAX_NOTE = 12_000, MAX_NOTES = 1000, MAX_PIC = 1_800_000;
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const same = (secret: unknown, hashed: string) => typeof secret === 'string' && timingSafeEqual(Buffer.from(hash(secret)), Buffer.from(hashed));
const text = (v: unknown, max: number, what: string) => { if (typeof v !== 'string' || !v || v.length > max || !/^[\w-]+$/.test(v)) throw new No(400, `Wrong ${what}`); return v; };
const token = (v: unknown, what: string) => { const t = text(v, 64, what); if (t.length < 32) throw new No(400, `Wrong ${what}`); return t; };

/** Photos go in pics, which holds bigger things. wrote: somebody who doesn't keep the tree left a comment. owns says whether a secret is the owner's. byHand: a file took the place of the tree, and it isn't the account's. */
export function trees(store: Store, pics: Store = store, wrote?: (id: string, owns: (owner: unknown) => boolean) => void, byHand?: (id: string, owns: (owner: unknown) => boolean) => Promise<void>) {
  const picture = (id: string, pic: string) => `trees/${id}/${pic}.txt`;
  const tree = (id: string) => `trees/${id}.txt`, about = (id: string) => `trees/${id}.json`;
  async function meta(id: unknown, gate?: unknown) {
    const key = text(id, 32, 'link'), found = await store.get(about(key));
    // The same answer for a wrong link and a wrong key.
    if (!found) throw new No(404, 'There is no tree here');
    const m: Meta = JSON.parse(found.text);
    if (gate !== undefined && !same(gate, m.gate)) throw new No(404, 'There is no tree here');
    return { id: key, m, tag: found.tag };
  }
  /** Two people can comment at once: read again and retry. */
  async function edit(id: unknown, change: (m: Meta) => void) {
    for (let i = 0; i < 6; i++) {
      const x = await meta(id);
      change(x.m);
      try { return await store.put(about(x.id), JSON.stringify(x.m), x.tag); } catch (e) { if (!(e instanceof Conflict)) throw e; await new Promise((r) => setTimeout(r, 40 + Math.random() * 120 * (i + 1))); }
    }
    throw new No(409, 'Busy, try again');
  }
  /** The first part says which ones follow, so nobody ever opens half of one tree and half of another. */
  const parts = async (id: string) => { const t = await store.get(tree(id)); if (!t) return null; const [first, rest] = t.text.split('|'); return { first, rest: rest ? rest.split(',') : [] }; };
  const owns = (owner: unknown, m: Meta) => { if (!same(owner, m.owner)) throw new No(403, 'Only the person who shared it can do that'); };
  /** What was sent, or an address to leave it at. Nobody here can read it either way, so there is nothing else to look at than its size. */
  async function bring(path: string, b: Record<string, unknown>, max: number, what: string) {
    if (b.data !== undefined || !pics.room) { await pics.put(path, text(b.data, max, what)); return {}; }
    if (!Number.isSafeInteger(b.size) || (b.size as number) < 1 || (b.size as number) > max) throw new No(400, `Wrong ${what}`);
    return { at: await pics.room(path, b.size as number) };
  }
  /** What is there, or where to get it when the browser can go by itself. */
  async function give(path: string, b: Record<string, unknown>, what: string) {
    if (b.direct === true && pics.link) return { at: await pics.link(path) };
    const found = await pics.get(path);
    if (!found) throw new No(404, `There is no ${what} here`);
    return { data: found.text };
  }
  const open = (n: Note) => ({ id: n.id, at: n.at, data: n.data, ...(n.own && { own: n.own }) });

  return {
    /** A new link needs an account, so whoever makes one can be reached. Those made before that keep working, and nothing else asks for one. */
    async create(b: Record<string, unknown>, user: { id: string } | null) {
      if (!user) throw new No(401, 'A link needs an account');
      const data = text(b.tree, MAX_TREE, 'tree'), id = randomBytes(12).toString('base64url'), now = new Date().toISOString();
      const m: Meta = { gate: hash(token(b.gate, 'key')), owner: hash(token(b.owner, 'owner')), made: now, changed: now, notes: [] };
      await store.put(tree(id), data);
      await store.put(about(id), JSON.stringify(m));
      return { id };
    },
    async open(b: Record<string, unknown>) {
      const { id, m } = await meta(b.id, b.gate ?? null), t = await parts(id);
      if (!t) throw new No(404, 'There is no tree here');
      return { tree: t.first, ...(t.rest.length && { parts: t.rest }), changed: m.changed, notes: m.notes.map(open) };
    },
    /** One more part of a big tree, on its way up. It counts once the tree is replaced with it. */
    async part(b: Record<string, unknown>) {
      const { id, m } = await meta(b.id, b.gate ?? null);
      owns(b.owner, m);
      if ((m.loose?.length ?? 0) >= MAX_PARTS * 3) throw new No(400, 'Too many parts');
      const part = randomBytes(9).toString('base64url');
      const where = await bring(picture(id, part), b, MAX_TREE, 'tree');
      await edit(id, (x) => { (x.loose ??= []).push(part); });
      return { part, ...where };
    },
    async slice(b: Record<string, unknown>) {
      const { id } = await meta(b.id, b.gate ?? null), t = await parts(id), part = text(b.part, 32, 'part');
      if (!t?.rest.includes(part)) throw new No(404, 'There is no part here');
      return give(picture(id, part), b, 'part');
    },
    async notes(b: Record<string, unknown>) { return { notes: (await meta(b.id, b.gate ?? null)).m.notes.map(open) }; },
    async note(b: Record<string, unknown>) {
      const { id, m: now } = await meta(b.id, b.gate ?? null);
      if (b.owner !== undefined) owns(b.owner, now);
      const n: Note = { ...(b.owner !== undefined && { own: true as const }), id: randomBytes(9).toString('base64url'), at: new Date().toISOString(), data: text(b.data, MAX_NOTE, 'comment'), by: hash(token(b.writer, 'writer')) };
      await edit(b.id, (m) => { if (m.notes.length >= MAX_NOTES) throw new No(400, 'This tree has too many comments'); m.notes.push(n); });
      // quiet: they only said who they are in the tree. The words are locked, so the page has to say it.
      if (!n.own && b.quiet !== true) wrote?.(id, (owner) => same(owner, now.owner));
      return open(n);
    },
    async unnote(b: Record<string, unknown>) {
      await meta(b.id, b.gate ?? null);
      await edit(b.id, (m) => {
        const n = m.notes.find((x) => x.id === b.note);
        if (!n) return;
        if (!same(b.writer, n.by)) owns(b.owner, m);
        m.notes = m.notes.filter((x) => x !== n);
      });
      return {};
    },
    async replace(b: Record<string, unknown>) {
      const { id, m } = await meta(b.id, b.gate ?? null);
      owns(b.owner, m);
      if (Array.isArray(b.pics) && b.pics.length > MAX_PICS) throw new No(400, 'This tree has too many pictures');
      const first = text(b.tree, MAX_TREE, 'tree'), rest = Array.isArray(b.parts) ? b.parts.map((p) => text(p, 32, 'part')) : [], was = await parts(id);
      if (rest.length >= MAX_PARTS || rest.some((p) => !m.loose?.includes(p))) throw new No(400, 'Wrong tree');
      await store.put(tree(id), rest.length ? `${first}|${rest.join(',')}` : first);
      const over = [...(was?.rest ?? []), ...(m.loose ?? []).filter((p) => !rest.includes(p))];
      // Photos nobody uses any more go away with the old version.
      const used = Array.isArray(b.pics) ? new Set(b.pics) : null, mine = new Set(Array.isArray(b.mine) ? b.mine : []), theirs = (p: string) => !mine.has(p) && Date.now() - (m.young?.[p] ?? 0) < YOUNG, old = used ? (m.pics ?? []).filter((p) => !used.has(p) && !theirs(p)) : [];
      await edit(id, (x) => { x.changed = new Date().toISOString(); delete x.loose; if (used) { x.pics = (x.pics ?? []).filter((p) => !old.includes(p)); x.young = Object.fromEntries(Object.entries(x.young ?? {}).filter(([p]) => !used.has(p) && !old.includes(p))); } });
      if (old.length + over.length) await pics.del([...old, ...over].map((p) => picture(id, p)));
      // The tree is locked, so the page has to say it.
      if (b.hand === true) await byHand?.(id, (owner) => same(owner, m.owner));
      return {};
    },
    async picture(b: Record<string, unknown>) {
      const { id, m } = await meta(b.id, b.gate ?? null);
      owns(b.owner, m);
      const pic = randomBytes(9).toString('base64url');
      // While a newer version goes up, the pictures of the old one are still here. They leave when it's replaced.
      if ((m.pics?.length ?? 0) >= MAX_PICS * 2) throw new No(400, 'This tree has too many pictures');
      const where = await bring(picture(id, pic), b, MAX_PIC, 'picture');
      await edit(id, (x) => { (x.pics ??= []).push(pic); (x.young ??= {})[pic] = Date.now(); });
      return { pic, ...where };
    },
    async look(b: Record<string, unknown>) {
      const { id, m } = await meta(b.id, b.gate ?? null), pic = text(b.pic, 32, 'picture');
      if (!m.pics?.includes(pic)) throw new No(404, 'There is no picture here');
      return give(picture(id, pic), b, 'picture');
    },
    /** Signed addresses for many pictures at once, so opening an album doesn't make one request per photo. */
    async looks(b: Record<string, unknown>) {
      const { id, m } = await meta(b.id, b.gate ?? null);
      if (!Array.isArray(b.pics) || !b.pics.length || b.pics.length > 60) throw new No(400, 'Wrong picture');
      const wanted = [...new Set(b.pics.map((p) => text(p, 32, 'picture')))], have = new Set(m.pics);
      if (b.direct !== true || !pics.link) return {};
      const link = pics.link;
      return { at: Object.fromEntries(await Promise.all(wanted.filter((p) => have.has(p)).map(async (p) => [p, await link(picture(id, p))]))) };
    },
    async remove(b: Record<string, unknown>) {
      const { id, m } = await meta(b.id, b.gate ?? null);
      owns(b.owner, m);
      const all = [...(m.pics ?? []), ...(m.loose ?? []), ...((await parts(id))?.rest ?? [])];
      if (all.length) await pics.del(all.map((p) => picture(id, p)));
      await store.del([tree(id), about(id)]);
      return {};
    },
  };
}
