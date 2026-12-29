// The app on somebody's own computer, with the finished page (run `pnpm build` first).
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import next from 'next';
import { createApp } from '../lib/computer.js';

const home = new URL('../', import.meta.url).pathname;
test('the page only runs its own scripts, and shows nothing without the link', { skip: !existsSync(join(home, '.next/BUILD_ID')) && 'not built' }, async (t) => {
  process.env.NODE_ENV = 'production'; process.env.BISNONNO_HERE = '1';
  const pages = next({ dev: false, dir: home });
  await pages.prepare();
  const app = createApp({ dir: mkdtempSync(join(tmpdir(), 'bis-')), page: pages.getRequestHandler() }), url = await app.listen(0), { origin } = new URL(url);
  t.after(async () => { app.close(); await pages.close(); });
  assert.match(await (await fetch(origin)).text(), /Open it from the terminal/);
  const cookie = (await fetch(url, { redirect: 'manual' })).headers.get('set-cookie').split(';')[0], get = (path) => fetch(origin + path, { headers: { cookie } });
  const page = await get('/'), rules = page.headers.get('content-security-policy'), pass = /'nonce-([^']+)'/.exec(rules)?.[1], html = await page.text();
  assert.match(rules, /default-src 'none'; script-src 'self' 'nonce-[^']+';/);
  assert.doesNotMatch(/script-src[^;]*/.exec(rules)[0], /unsafe/);
  const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
  assert.ok(scripts.length > 2);
  for (const s of scripts) assert.ok(s.includes(`nonce="${pass}"`), s);
  // Each time it's another pass.
  assert.notEqual((await get('/')).headers.get('content-security-policy'), rules);
  // The rest of the website isn't here, and neither is the code.
  for (const p of ['/tree/', '/app/', '/api/app/state', '/_next/../package.json', '/_next/%2e%2e/package.json', '/lib/tree.js']) assert.equal((await get(p)).status, 404, p);
});
