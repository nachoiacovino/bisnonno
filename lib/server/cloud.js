// A family kept in the database instead of a folder. The rules are the app's own: ../tree.js.
import { diff, still, undo } from '../changes.js';
import { Refused, Tree } from '../tree.js';
import { pack, unpack } from './packed.js';

/** Somebody else saved it first. Read it again and repeat. */
export class Conflict extends Error {}
export const HISTORY = 20;
/** About 70,000 people. A copy of a big tree takes a few megabytes, so fewer are kept. */
const MAX_TREE = 40_000_000, FEW = 3, MAX_PAGES = 1000, MAX_PATCH = 4_000_000, CHANGES = 3000;
/** Who and what a change was about, in a few words. */
const about = (patch, people) => { const said = [...new Set(patch.filter((c) => c.part !== 'root').map((c) => { const x = c.now ?? c.was; if (c.part === 'links') return [x.child, x.parent].map((id) => people[id]?.name).filter(Boolean).join(' ← '); return x.name ?? x.title ?? x.why ?? (c.part === 'said' ? String(x).slice(0, 80) : ''); }).filter(Boolean))]; return said.slice(0, 3).map((x) => x.slice(0, 80)).join(' · ') + (said.length > 3 ? ` +${said.length - 3}` : ''); };

export class CloudTree extends Tree {
  #new = { chat: [], rows: [], pages: [], old: [], gone: [] };
  #dirty = false;
  #was;
  /** Whose change this is: null for the person. */
  hand = { who: null, agent: null, what: 'page' };

  static async load(db, blobs, id) {
    const [tree, chat, rows, pages] = await Promise.all([
      db.query('select data, version, share from trees where id = $1', [id]),
      db.query('select message from (select id, message from chat where tree_id = $1 order by id desc limit 400) x order by id', [id]),
      db.query('select entry from (select id, entry from log where tree_id = $1 order by id desc limit 5000) x order by id', [id]),
      db.query('select id from pages where tree_id = $1', [id]),
    ]);
    if (!tree.rows.length) throw new Refused('That tree is gone.');
    const text = unpack(tree.rows[0].data), t = new CloudTree({ data: JSON.parse(text), chat: chat.rows.map((r) => r.message), rows: rows.rows.map((r) => r.entry), pages: pages.rows.map((r) => r.id) });
    // Only somebody who changes the tree needs to know how it was, and with a big one it takes a while.
    t.#was = () => { const as = new Tree({ data: JSON.parse(text) }); return still(as.data); };
    return Object.assign(t, { db, blobs, id, version: tree.rows[0].version, share: tree.rows[0].share });
  }

  save() { this.#dirty = true; }
  saveChat(m) { this.#new.chat.push(m); }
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
    await Promise.all(n.pages.map(([id, bytes]) => this.blobs.put(this.at(id), bytes)));
    const version = await this.db.tx(async (query) => {
      let v = this.version;
      if (data) {
        const { rows } = await query('update trees set data = $2, version = version + 1, changed = now() where id = $1 and version = $3 returning version', [this.id, pack(data), v]);
        if (!rows.length) throw new Conflict('Somebody changed the tree');
        v = rows[0].version;
        if (patch.length) {
          const text = JSON.stringify(patch), { who, agent, what, undoable } = this.hand;
          if (undoable && text.length > MAX_PATCH) throw new Refused('That change is too big to undo later. Do it in smaller steps.');
          await query('insert into changes (tree_id, who, agent, what, about, patch) values ($1, $2, $3, $4, $5, $6)', [this.id, who, agent, what, about(patch, this.data.people), text.length > MAX_PATCH ? null : text]);
          await query('delete from changes where tree_id = $1 and id <= (select id from changes where tree_id = $1 order by id desc offset $2 limit 1)', [this.id, CHANGES]);
        }
      }
      for (const m of n.chat) await query('insert into chat (tree_id, message) values ($1, $2)', [this.id, JSON.stringify(m)]);
      for (const r of n.rows) {
        const { rows: [{ id }] } = await query('insert into log (tree_id, entry) values ($1, $2) returning id', [this.id, JSON.stringify(r)]), { who, agent } = this.hand;
        // A search is a change too: it can be seen and taken back.
        if (r.type === 'search') await query("insert into changes (tree_id, who, agent, what, about, patch) values ($1, $2, $3, 'log_search', $4, $5)", [this.id, who, agent, [r.place, r.record, r.years].filter(Boolean).join(', ').slice(0, 240), JSON.stringify([{ part: 'log', key: String(id) }])]);
      }
      for (const [id, bytes] of n.pages) await query('insert into pages (tree_id, id, size) values ($1, $2, $3)', [this.id, id, bytes.length]);
      if (n.gone.length) await query('delete from pages where tree_id = $1 and id = any($2)', [this.id, n.gone]);
      for (const old of n.old) await query('insert into history (tree_id, data) values ($1, $2)', [this.id, pack(old)]);
      if (n.old.length) await query('delete from history where tree_id = $1 and id not in (select id from history where tree_id = $1 order by id desc limit $2)', [this.id, n.old.some((x) => x.length > 5_000_000) ? FEW : HISTORY]);
      await more?.(query);
      return v;
    });
    this.version = version;
    // The files go once nothing points at them anymore. One that stays behind takes space, and nothing else.
    if (n.gone.length) await this.blobs.del(n.gone.map((id) => this.at(id))).catch((e) => console.error('page:', e));
    this.#new = { chat: [], rows: [], pages: [], old: [], gone: [] };
    this.#dirty = false;
    if (data) { this.#was = () => still(JSON.parse(data)); }
  }
}
