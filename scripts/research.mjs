// Our own agent, in the tree of somebody who has Bisnonno research on (lib/server/research.js). The code comes from /admin/, works once, and opens that one tree for an hour.
//   node scripts/research.mjs enter <code>
//   node scripts/research.mjs tools [name]            what it can do, or how to use one
//   node scripts/research.mjs call <tool> [json|@file]
//   node scripts/research.mjs file <path>...          leaves scans there, and says what each one is called
//   node scripts/research.mjs leave                   when it's done, before the hour is
// What opens the tree stays in a file that only this user can read, and is never printed. SITE=http://localhost:4331 to try it on this computer.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';

const [what, first, ...rest] = process.argv.slice(2), at = process.env.RESEARCH_KEEP ?? join(homedir(), '.config/bisnonno-research/access.json');
const stop = (x) => { console.error(x); process.exit(1); };
const open = () => { let k; try { k = JSON.parse(readFileSync(at, 'utf8')); } catch { /* said below */ } return k?.until > Date.now() ? k : stop('Not in any tree, or the hour is over. Ask for a new code.'); };
const form = (path, site, body) => fetch(`${site}/api/oauth/${path}/`, { method: 'POST', body: new URLSearchParams(body) });

async function rpc(method, params) {
  const { site, token } = open(), r = await fetch(`${site}/mcp`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  if (r.status === 401) { rmSync(at, { force: true }); stop('That tree is closed: they turned it off, or the hour is over.'); }
  const { result, error } = await r.json();
  return result ?? stop(error?.message ?? `It answered ${r.status}.`);
}
async function call(name, args) {
  const r = await rpc('tools/call', { name, arguments: args }), said = r.content.map((c) => c.text ?? `[${c.type}]`).join('\n');
  return r.isError ? stop(said) : said;
}

if (what === 'enter' && first) {
  const site = (process.env.SITE ?? 'https://bisnonno.com').replace(/\/$/, ''), r = await form('research', site, { code: first }), got = await r.json().catch(() => ({}));
  if (!got.access_token) stop(got.error_description ?? `It answered ${r.status}.`);
  mkdirSync(dirname(at), { recursive: true, mode: 0o700 });
  rmSync(at, { force: true });
  writeFileSync(at, JSON.stringify({ site, token: got.access_token, until: Date.now() + got.expires_in * 1000 }), { mode: 0o600 });
  console.log(`In, for ${got.expires_in / 60} minutes. Start with: call read_tree`);
} else if (what === 'tools') {
  const { tools } = await rpc('tools/list');
  console.log(first ? JSON.stringify(tools.find((t) => t.name === first) ?? stop(`There is no ${first}.`), null, 1) : tools.map((t) => `${t.name}: ${t.description}`).join('\n'));
} else if (what === 'call' && first) {
  const given = rest[0]?.startsWith('@') ? readFileSync(rest[0].slice(1), 'utf8') : rest[0] ?? '{}';
  console.log(await call(first, JSON.parse(given)));
} else if (what === 'file' && first) {
  for (const path of [first, ...rest]) {
    // The address it gives is on the website it came from, and nothing goes to another one.
    const { site } = open(), to = /https?:\/\/\S+\/api\/drop\/[\w-]{43}/.exec(await call('upload_link', {}))?.[0];
    if (!to || new URL(to).host !== new URL(site).host) stop('No address to leave files at.');
    const r = await fetch(to, { method: 'PUT', body: readFileSync(path) }), said = (await r.text()).trim();
    if (!r.ok) stop(`${basename(path)}: ${said}`);
    console.log(`${basename(path)}: ${said}`);
  }
} else if (what === 'leave') {
  const { site, token } = open();
  await form('revoke', site, { token });
  rmSync(at, { force: true });
  console.log('Out.');
} else stop('enter <code> | tools [name] | call <tool> [json|@file] | file <path>... | leave');
