// A family kept in the database (tiny pointers & locks) and Cloudflare R2 (tree, patches & snapshots). The rules are the app's own: ../tree.js.
import { randomBytes } from 'node:crypto';
import { diff, still, undo } from '../changes.js';
import { MAX_PAGES } from '../limits.js';
import { Refused, Tree } from '../tree.js';
import { readBlob, writeBlob } from './packed.js';

/** Somebody else saved it first. Read it again and repeat. */
export class Conflict extends Error { name = 'Conflict'; }
const HISTORY = 20;
/** About 70,000 people. A copy of a big tree takes a few megabytes, so fewer are kept. */
const MAX_TREE = 40_000_000, FEW = 3, MAX_PATCH = 4_000_000, CHANGES = 3000;
/** Who and what a change was about, in a few words. */
const about = (patch, people) => { const said = [...new Set(patch.filter((c) => c.part !== 'root').map((c) => { const x = c.now ?? c.was; if (c.part === 'links') return [x.child, x.parent].map((id) => people[id]?.name).filter(Boolean).join(' ← '); return x.name ?? x.title ?? x.why ?? (c.part === 'said' ? String(x).slice(0, 80) : ''); }).filter(Boolean))]; return said.slice(0, 3).map((x) => x.slice(0, 80)).join(' · ') + (said.length > 3 ? ` +${said.length - 3}` : ''); };
const fileDate = (d) => Object.values(d.sources ?? {}).map((s) => s.kind === 'file' && /^Imported on (\d{4}-\d\d-\d\d)/.exec(s.says)?.[1]).filter(Boolean).sort().at(-1) ?? null;
const nonce = (n = 6) => randomBytes(n).toString('base64url');
/** Compact summary kept in Postgres so listing changes and admin stats never download full patches. */
const patchSummary = (at, patch, isImport) => {
  const touched = patch.slice(0, 20).map((c) => `${c.part} ${c.key}`);
  const people = [];
  if (!isImport) {
    const seen = new Set();
    for (const c of patch) if (c.part === 'people' && !seen.has(c.key)) { seen.add(c.key); people.push([c.key, c.was === null]); }
  }
  return { at, touched, ...(people.length && { people }) };
};

export class CloudTree extends Tree {
  #new = { rows: [], pages: [], old: [], gone: [] };
  #dirty = false;
  #was;
  #at = null;
  #prev = null;
  /** Whose change this is: null for the person. */
  hand = { who: null, agent: null, what: 'page' };

  /**
   * chat: deprecated AI chat (only load for UI/export). log: true for all log rows, 'opened' for opened URLs only, false to skip.
   * @param {any} db
   * @param {any} blobs
   * @param {string} id
   * @param {{ chat?: boolean, log?: boolean | 'opened', pages?: boolean }} [opts]
   */
  static async load(db, blobs, id, { chat = false, log = false, pages = true } = {}) {
    const [tree, chatRes, logRes, pagesRes] = await Promise.all([
      db.query('select data, version, share from trees where id = $1', [id]),
      chat ? db.query('select message from (select id, message from chat where tree_id = $1 order by id desc limit 400) x order by id', [id]) : { rows: [] },
      log === 'opened'
        ? db.query("select entry from log where tree_id = $1 and entry->>'type' = 'opened' order by id", [id])
        : log
          ? db.query('select entry from (select id, entry from log where tree_id = $1 order by id desc limit 5000) x order by id', [id])
          : { rows: [] },
      pages ? db.query('select id from pages where tree_id = $1', [id]) : { rows: [] },
    ]);
    if (!tree.rows.length) throw new Refused('That tree is gone.');
    const raw = tree.rows[0].data, text = await readBlob(blobs, raw);
    const t = new CloudTree({ data: JSON.parse(text), chat: chatRes.rows.map((r) => r.message), rows: logRes.rows.map((r) => r.entry), pages: pagesRes.rows.map((r) => r.id) });
    // Only somebody who changes the tree needs to know how it was, and with a big one it takes a while.
    t.#was = () => { const as = new Tree({ data: JSON.parse(text) }); return still(as.data); };
    t.#at = typeof raw?.at === 'string' ? raw.at : null;
    t.#prev = typeof raw?.prev === 'string' ? raw.prev : null;
    return Object.assign(t, { db, blobs, id, version: tree.rows[0].version, share: tree.rows[0].share });
  }

  save() { this.#dirty = true; }
  saveRow(r) { this.#new.rows.push(r); }
  savePage(id, bytes) { if (this.pages.size > MAX_PAGES) throw new Refused('This tree has as many pages as it can hold.'); this.#new.pages.push([id, bytes]); }
  dropPage(id) { super.dropPage(id); if (this.#new.pages.some(([x]) => x === id)) this.#new.pages = this.#new.pages.filter(([x]) => x !== id); else this.#new.gone.push(id); }
  snapshot() { if (Object.keys(this.data.people).length) this.#new.old.push(JSON.stringify(this.data)); }
  setAside() { this.snapshot(); return 'yes'; }
  async readPage(id) {
    if (!this.pages.has(id)) throw new Refused(`There is no page ${id}.`);
    return this.#new.pages.find(([x]) => x === id)?.[1] ?? this.blobs.get(this.at(id));
  }
  at(id) { return `pages/${this.id}/${id}`; }

  /** Takes back one change, in the same breath as saying so. */
  undo(id, patch) {
    const row = patch[0]?.part === 'log' && patch[0].key;
    if (!row) undo(this, patch);
    this.also = async (q) => { if (row) await q('delete from log where id = $1 and tree_id = $2', [row, this.id]); await q('update changes set undone = now() where id = $1 and tree_id = $2', [id, this.id]); };
  }

  /** Everything since the last time, all or nothing. more(query) goes in the same breath. */
  async flush(more) {
    const n = this.#new, data = this.#dirty ? JSON.stringify(this.data) : null;
    if (data?.length > MAX_TREE) throw new Refused('This tree is too big for the website. The app on your computer has no limit.');
    const patch = data ? diff(this.#was(), this.data) : [];
    const { who, agent, what, undoable } = this.hand;
    const patchText = patch.length ? JSON.stringify(patch) : null;
    if (patchText && undoable && patchText.length > MAX_PATCH) throw new Refused('That change is too big to undo later. Do it in smaller steps.');
    const keepPatch = patchText && patchText.length <= MAX_PATCH;

    // Upload tree, patch, snapshots, and new pages to R2 (zero-egress storage) before the short DB transaction.
    const nextAt = data ? `trees/${this.id}/v${this.version + 1}-${nonce()}.br` : null;
    const patchAt = keepPatch ? `changes/${this.id}/${nonce(8)}.br` : null;
    const oldAts = n.old.map(() => `history/${this.id}/${nonce(8)}.br`);
    const uploaded = [...(nextAt ? [nextAt] : []), ...(patchAt ? [patchAt] : []), ...oldAts];

    await Promise.all([
      ...n.pages.map(([id, bytes]) => this.blobs.put(this.at(id), bytes)),
      ...(nextAt ? [writeBlob(this.blobs, nextAt, data)] : []),
      ...(patchAt ? [writeBlob(this.blobs, patchAt, patchText)] : []),
      ...n.old.map((old, i) => writeBlob(this.blobs, oldAts[i], old)),
    ]);

    const fd = data ? fileDate(this.data) : null;
    const treePointer = nextAt ? JSON.stringify({ at: nextAt, ...(this.#at && { prev: this.#at }), n: Object.keys(this.data.people).length, ...(fd && { file: fd }) }) : null;
    const patchPointer = patchAt ? JSON.stringify(patchSummary(patchAt, patch, what === 'import' || what === 'import_tree')) : null;

    const pruned = [];
    let version;
    try {
      version = await this.db.tx(async (query) => {
        let v = this.version;
        if (treePointer) {
          const { rows } = await query('update trees set data = $2, version = version + 1, changed = now() where id = $1 and version = $3 returning version', [this.id, treePointer, v]);
          if (!rows.length) throw new Conflict('Somebody changed the tree');
          v = rows[0].version;
          if (patch.length) {
            await query('insert into changes (tree_id, who, agent, what, about, patch) values ($1, $2, $3, $4, $5, $6)', [this.id, who, agent, what, about(patch, this.data.people), patchPointer]);
            const goneChanges = await query("delete from changes where tree_id = $1 and id <= (select id from changes where tree_id = $1 order by id desc offset $2 limit 1) returning patch->>'at' as at", [this.id, CHANGES]);
            for (const r of goneChanges.rows) if (r.at) pruned.push(r.at);
          }
        }
        for (const r of n.rows) {
          const { rows: [{ id }] } = await query('insert into log (tree_id, entry) values ($1, $2) returning id', [this.id, JSON.stringify(r)]);
          // A search is a change too: it can be seen and taken back.
          if (r.type === 'search') await query("insert into changes (tree_id, who, agent, what, about, patch) values ($1, $2, $3, 'log_search', $4, $5)", [this.id, who, agent, [r.place, r.record, r.years].filter(Boolean).join(', ').slice(0, 240), JSON.stringify([{ part: 'log', key: String(id) }])]);
        }
        for (const [id, bytes] of n.pages) await query('insert into pages (tree_id, id, size) values ($1, $2, $3)', [this.id, id, bytes.length]);
        if (n.gone.length) await query('delete from pages where tree_id = $1 and id = any($2)', [this.id, n.gone]);
        for (const oldAt of oldAts) await query('insert into history (tree_id, data) values ($1, $2)', [this.id, JSON.stringify({ at: oldAt })]);
        if (oldAts.length) {
          const goneHist = await query("delete from history where tree_id = $1 and id not in (select id from history where tree_id = $1 order by id desc limit $2) returning data->>'at' as at", [this.id, n.old.some((x) => x.length > 5_000_000) ? FEW : HISTORY]);
          for (const r of goneHist.rows) if (r.at) pruned.push(r.at);
        }
        await more?.(query);
        return v;
      });
    } catch (e) {
      if (uploaded.length) await this.blobs.del(uploaded).catch(() => {});
      throw e;
    }

    const oldPrev = nextAt ? this.#prev : null;
    if (nextAt) { this.#prev = this.#at; this.#at = nextAt; }
    this.version = version;
    // Delete 2-versions-ago tree blob (never the immediately previous one, which in-flight readers may still fetch), plus dropped pages & pruned history/patches.
    const cleanup = [...n.gone.map((id) => this.at(id)), ...(oldPrev ? [oldPrev] : []), ...pruned];
    if (cleanup.length) await this.blobs.del(cleanup).catch((e) => console.error('cleanup:', e));
    this.#new = { rows: [], pages: [], old: [], gone: [] };
    this.#dirty = false;
    if (data) { this.#was = () => still(JSON.parse(data)); }
  }
}
