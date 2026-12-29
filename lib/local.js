// The same tools for the family in a folder on this computer: bisnonno --mcp. No account and no server, only the agent that starts it.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { diff, still, undo } from './changes.js';
import { Family } from './family.js';
import { speaker } from './mcp.js';
import { allowed, prepare } from './tools.js';
import { Refused } from './tree.js';
import { Web } from './web.js';

const CAN = ['write'];

export function local({ dir, by = 'Your agent', web = new Web() }) {
  const file = join(dir, 'changes.jsonl'), all = () => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
  const family = new Family(dir);
  const ctx = {
    by, can: CAN, web, shared: 'Only on bisnonno.com',
    changes: () => all().slice(-300).reverse().map(({ patch, ...x }) => ({ ...x, touched: patch.slice(0, 20).map((c) => `${c.part} ${c.key}`) })),
    undo(t, id) {
      const c = all().find((x) => x.id === id);
      if (!c) throw new Refused(`There is no change ${id}.`);
      undo(t, c.patch);
      return 'Undone.';
    },
  };
  async function call(name, args) {
    const x = prepare(name, args, CAN);
    if (!x) return null;
    const got = await x.before?.(x.args, ctx);
    // The app may have changed the folder since. Read it again right before, so nobody's work is lost.
    family.refresh();
    if (x.needs && family.working()) throw new Refused('Bisnonno\'s own AI is working on this tree. Try again in a minute.');
    const was = x.needs && still(family.data);
    let said;
    // One change is one write: all of it, or none.
    const keep = family.hold();
    try { said = await x.work(family, x.args, ctx, got); if (family.dry) { family.dry = false; keep(false); return said; } keep(true); } catch (e) { family.dry = false; keep(false); throw e; }
    const patch = was ? diff(was, family.data) : [];
    if (patch.length) appendFileSync(file, `${JSON.stringify({ id: (all().at(-1)?.id ?? 0) + 1, at: new Date().toISOString(), by, what: name, patch })}\n`, { mode: 0o600 });
    return said;
  }
  return speaker({ tools: () => allowed(CAN).filter((t) => t.name !== 'upload_link'), call });
}
