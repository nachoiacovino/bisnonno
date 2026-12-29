#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { values: o } = parseArgs({ options: { folder: { type: 'string' }, demo: { type: 'boolean' }, port: { type: 'string' }, 'no-open': { type: 'boolean' }, mcp: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } });
if (o.help) {
  console.log(`bisnonno [--folder <path>] [--demo] [--port <n>] [--no-open] [--mcp]

  --folder   where the family is kept (default: ~/Bisnonno)
  --demo     look around with an invented family, without signing in
  --no-open  print the link and don't open the browser
  --mcp      let an agent such as Claude or Codex work on the folder. It starts this itself`);
  process.exit();
}
let dir = resolve(o.folder ?? join(homedir(), 'Bisnonno'));
if (o.demo) {
  dir = mkdtempSync(join(tmpdir(), 'bisnonno-demo-'));
  cpSync(fileURLToPath(new URL('../demo/', import.meta.url)), dir, { recursive: true });
}
if (o.mcp) {
  const { local } = await import('../lib/local.js'), { overLines } = await import('../lib/mcp.js');
  await overLines(local({ dir }));
  process.exit();
}

// The page is made once, and again when the code changes.
const home = fileURLToPath(new URL('../', import.meta.url)), made = join(home, '.next/BUILD_ID');
if (!existsSync(join(home, 'node_modules/next'))) { console.error('\n  First install what it needs: pnpm install\n'); process.exit(1); }
const newest = (path) => { const s = statSync(path); return s.isDirectory() ? Math.max(...readdirSync(path).map((f) => newest(join(path, f)))) : s.mtimeMs; };
if (!existsSync(made) || ['app', 'components', 'hooks', 'lib', 'styles', 'next.config.ts', 'package.json'].some((p) => newest(join(home, p)) > statSync(made).mtimeMs)) {
  console.log('\n  Getting ready. This takes a minute, only the first time and after an update.');
  const { status } = spawnSync(process.execPath, [join(home, 'node_modules/next/dist/bin/next'), 'build'], { cwd: home, stdio: ['ignore', 'ignore', 'inherit'] });
  if (status) process.exit(status);
}
process.env.NODE_ENV = 'production';
process.env.BISNONNO_HERE = '1';
process.env.NEXT_TELEMETRY_DISABLED = '1';
const { default: next } = await import('next'), { createApp } = await import('../lib/computer.js'), pages = next({ dev: false, dir: home });
await pages.prepare();
const app = createApp({ dir, demo: !!o.demo, page: pages.getRequestHandler() });
const url = await app.listen(o.port ? Number(o.port) : undefined);
console.log(`\n  Bisnonno is open at ${url}\n  ${o.demo ? 'This is an invented family. Changes are not kept.' : `Your family is kept in ${dir}`}\n  Close it with Ctrl+C.\n`);
if (!o['no-open']) {
  const [cmd, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]] : ['xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { app.close(); process.exit(); });
