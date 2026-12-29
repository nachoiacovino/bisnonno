// The family in a normal folder: family.json, log.jsonl, chat.json and the pages somebody added.
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readJson, writeJson } from './files.js';
import { EMPTY, Refused, Tree } from './tree.js';

export { Refused, kindOf, year } from './tree.js';
const rowsIn = (log) => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');

export class Family extends Tree {
  constructor(dir) {
    const log = join(dir, 'log.jsonl');
    mkdirSync(join(dir, 'pages'), { recursive: true });
    super({
      data: readJson(join(dir, 'family.json'), structuredClone(EMPTY)), chat: readJson(join(dir, 'chat.json'), []),
      rows: rowsIn(log), pages: readdirSync(join(dir, 'pages')),
    });
    this.dir = dir;
    this.#seen = this.#stamp();
  }
  #seen;
  #stamp() { try { const s = statSync(join(this.dir, 'family.json')); return `${s.mtimeMs} ${s.size} ${s.ino}`; } catch { return ''; } }

  /** An agent from outside can change the folder too. Reads it again when somebody did. */
  refresh(sure = false) {
    const now = this.#stamp();
    if (now === this.#seen && !sure) return false;
    this.load({ data: readJson(join(this.dir, 'family.json'), structuredClone(EMPTY)), rows: rowsIn(join(this.dir, 'log.jsonl')), pages: readdirSync(join(this.dir, 'pages')) });
    this.#seen = now;
    return true;
  }
  /** Says that our own AI has the tree, so nobody writes under it. One that was left behind stops counting. */
  busy(on) { const f = join(this.dir, 'working'); if (on) writeFileSync(f, String(process.pid)); else rmSync(f, { force: true }); }
  working() { try { process.kill(Number(readFileSync(join(this.dir, 'working'), 'utf8')), 0); return true; } catch { return false; } }

  /** Keeps every write back until it's known whether all of it worked. */
  hold() {
    let changed = false; const rows = [];
    this.save = () => { changed = true; }; this.saveRow = (r) => rows.push(r);
    return (ok) => { delete this.save; delete this.saveRow; if (!ok) return void this.refresh(true); if (changed) this.save(); for (const r of rows) this.saveRow(r); };
  }

  save() { writeJson(join(this.dir, 'family.json'), this.data); this.#seen = this.#stamp(); }
  saveChat() { writeJson(join(this.dir, 'chat.json'), this.chat); }
  saveRow(row) { appendFileSync(join(this.dir, 'log.jsonl'), JSON.stringify(row) + '\n', { mode: 0o600 }); }
  savePage(id, bytes) { writeFileSync(this.pagePath(id), bytes, { mode: 0o600 }); }
  readPage(id) { return readFile(this.pagePath(id)); }
  pagePath(id) { if (!/^g\d+\.(jpg|png|webp|gif|pdf)$/.test(id ?? '')) throw new Refused(`${id} is not a page.`); return join(this.dir, 'pages', id); }

  /** Keeps the last 50. */
  snapshot() {
    const from = join(this.dir, 'family.json'), dir = join(this.dir, 'history');
    if (!existsSync(from)) return;
    mkdirSync(dir, { recursive: true });
    copyFileSync(from, join(dir, `${stamp()}.json`));
    for (const f of readdirSync(dir).sort().slice(0, -50)) unlinkSync(join(dir, f));
  }
  /** Kept for good, next to the new one. */
  setAside() { const name = `before-import-${stamp()}.json`; copyFileSync(join(this.dir, 'family.json'), join(this.dir, name)); return name; }
}
