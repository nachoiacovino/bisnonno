// The whole app against a stand-in for OpenAI: sign-in, renewal, and one agent at work.
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Auth } from '../lib/auth.js';
import { Model, usual } from '../lib/model.js';
import { createApp } from '../lib/computer.js';
import { Web } from '../lib/web.js';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function openai(t, script = []) {
  const o = { requests: [], tokens: [], revoked: 0, n: 0, claims: {}, scope: 'openid email offline_access resource.invoke chatgpt.tokens.use.direct', script };
  const server = http.createServer(async (req, res) => {
    const parts = []; for await (const c of req) parts.push(c);
    const body = Buffer.concat(parts).toString(), url = new URL(req.url, o.base);
    const json = (v, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)); };
    if (url.pathname === '/.well-known/openid-configuration') return json({ issuer: o.base, authorization_endpoint: `${o.base}/authorize`, token_endpoint: `${o.base}/token`, revocation_endpoint: `${o.base}/revoke`, jwks_uri: `${o.base}/jwks` });
    if (url.pathname === '/jwks') return json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k', alg: 'RS256' }] });
    if (url.pathname === '/revoke') { o.revoked++; res.end(); return; }
    if (url.pathname === '/page') { res.setHeader('content-type', 'text/html'); return res.end('<p>Rosa figlia di Antonio</p>'); }
    if (url.pathname === '/robots.txt') { res.statusCode = 404; return res.end(); }
    if (url.pathname === '/token') {
      const f = Object.fromEntries(new URLSearchParams(body));
      o.tokens.push(f);
      if (o.refuse) return json({ error: o.refuse }, 400);
      if (f.grant_type === 'authorization_code') assert.equal(createHash('sha256').update(f.code_verifier).digest('base64url'), o.challenge);
      const claims = { iss: o.base, aud: f.client_id, sub: 'user-1', email: 'a@b.example', nonce: o.nonce, exp: Date.now() / 1000 + 600, ...o.claims };
      const head = `${b64({ alg: 'RS256', kid: 'k' })}.${b64(claims)}`;
      o.n++;
      return json({ access_token: `access-${o.n}`, refresh_token: `refresh-${o.n}`, id_token: `${head}.${sign('RSA-SHA256', Buffer.from(head), privateKey).toString('base64url')}`, expires_in: 3600, scope: o.scope });
    }
    if (url.pathname === '/v1/models') return json({ models: [{ slug: 'model-a', display_name: 'Model A', visibility: 'list' }, { slug: 'hidden', visibility: 'hide' }] });
    if (url.pathname === '/v1/responses') {
      o.requests.push({ auth: req.headers.authorization, ...JSON.parse(body) });
      const step = o.script.shift() ?? { text: 'Done.' };
      if (step.status) return json(step.body, step.status);
      if (step.hang) return res.writeHead(200).flushHeaders();
      const items = step.items ?? [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: step.text }] }];
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      if (step.text) for (const c of step.text) res.write(`data: ${JSON.stringify({ type: 'response.output_text.delta', delta: c })}\n\n`);
      for (const item of items) res.write(`event: x\ndata: ${JSON.stringify({ type: 'response.output_item.done', item })}\n\n`);
      return res.end(`data: ${JSON.stringify(step.fail ? { type: 'response.failed', response: { error: { code: step.fail, message: 'no' } } } : { type: 'response.completed', response: { output: [] } })}\n\n`);
    }
    json({}, 404);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.close(); server.closeAllConnections(); });
  o.base = `http://127.0.0.1:${server.address().port}`;
  return o;
}

async function start(t, o) {
  const dir = mkdtempSync(join(tmpdir(), 'bis-')), auth = new Auth({ dir: join(dir, 'config'), issuer: o.base });
  const app = createApp({ dir: join(dir, 'family'), auth, model: new Model({ auth, base: `${o.base}/v1`, wait: 1 }), web: new Web({ gap: 0, allowPrivate: true }) });
  const url = new URL(await app.listen(0));
  t.after(() => app.close());
  const cookie = (await fetch(url, { redirect: 'manual' })).headers.get('set-cookie').split(';')[0];
  const call = async (path, body, headers = {}) => { const r = await fetch(url.origin + path, { method: body ? 'POST' : 'GET', headers: { cookie, ...(body ? { 'content-type': 'application/json', origin: url.origin } : {}), ...headers }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => null) }; };
  const signIn = async (more = {}) => {
    const { body } = await call('/api/login', {});
    const q = new URL(body.url).searchParams;
    o.challenge = q.get('code_challenge'); o.nonce = q.get('nonce');
    const back = new URLSearchParams({ code: 'c', state: q.get('state'), client_id: 'oaiapp_1', ...more });
    return { q, page: await (await fetch(`${url.origin}/auth/callback?${back}`)).text() };
  };
  const idle = async () => { for (let i = 0; i < 300 && app.agent.busy; i++) await new Promise((r) => setTimeout(r, 10)); assert.ok(!app.agent.busy, 'still busy'); };
  return { dir, app, auth, url, cookie, call, signIn, idle, file: () => JSON.parse(readFileSync(join(dir, 'config/account.json'))) };
}
const use = (name, args, id = name) => ({ type: 'function_call', id: `fc_${id}`, call_id: `call_${id}`, namespace: 'family', name, arguments: JSON.stringify(args) });

test('sign in with ChatGPT, then again with the same registration', async (t) => {
  const o = await openai(t), a = await start(t, o);
  const { q, page } = await a.signIn();
  assert.match(page, /You're in/);
  assert.equal(q.get('client_id'), 'dynamic_agent_client');
  assert.equal(q.get('agent_name_hint'), 'Bisnonno');
  assert.match(q.get('ext_agent_host_id'), /^urn:uuid:/);
  assert.match(q.get('redirect_uri'), /^http:\/\/127\.0\.0\.1:\d+\/auth\/callback$/);
  assert.match(q.get('scope'), /chatgpt\.tokens\.use\.direct/);
  assert.equal(o.tokens[0].client_id, 'oaiapp_1');
  const { body } = await a.call('/api/state');
  assert.deepEqual([body.account.mode, body.account.email], ['plan', 'a@b.example']);
  assert.doesNotMatch(JSON.stringify(body), /access-|refresh-/);
  if (process.platform !== 'win32') assert.equal(statSync(join(a.dir, 'config/account.json')).mode & 0o777, 0o600);
  const again = await a.signIn({ client_id: '' });
  assert.equal(again.q.get('client_id'), 'oaiapp_1');
  assert.equal(again.q.get('agent_name_hint'), null);
  assert.equal(again.q.get('ext_agent_host_id'), q.get('ext_agent_host_id'));
  assert.equal((await a.call('/api/logout', {})).body.confirmed, true);
  assert.equal(o.revoked, 1);
  assert.doesNotMatch(JSON.stringify(a.file()), /access-|refresh-/);
});

test('a false sign-in is refused', async (t) => {
  const o = await openai(t), a = await start(t, o), refused = async (more) => { assert.match((await a.signIn(more)).page, /didn't work/); assert.equal(a.auth.status().mode, null); };
  await refused({ state: 'other' });
  await refused({ error: 'access_denied' });
  await refused({ client_id: '' });
  for (const claims of [{ nonce: 'x' }, { aud: 'other' }, { iss: 'https://evil.example' }, { exp: 1 }]) { o.claims = claims; await refused(); }
  o.claims = {}; o.scope = 'openid email';
  await a.signIn();
  assert.deepEqual([a.auth.status().mode, a.auth.status().planRefused], [null, true]);
});

test('tokens renew once, even when two requests need them', async (t) => {
  const o = await openai(t), a = await start(t, o);
  await a.signIn();
  a.auth.data.account.until = Date.now() + 1000;
  assert.deepEqual(await Promise.all([a.auth.token(), a.auth.token()]), ['access-2', 'access-2']);
  assert.deepEqual([o.tokens.length, o.tokens[1].refresh_token, a.file().account.refresh], [2, 'refresh-1', 'refresh-2']);
  a.auth.data.account.until = 0; o.refuse = 'invalid_grant';
  await assert.rejects(a.auth.token(), (e) => e.code === 'signed_out');
  assert.equal(a.auth.status().mode, null);
});

test('one message: the agent saves, is corrected by the rules, reads and answers', async (t) => {
  const o = await openai(t), a = await start(t, o);
  o.script.push(
    { items: [{ type: 'reasoning', id: 'rs_1', encrypted_content: 'zzz', summary: [] }, use('save_person', { name: 'Rosa Prova', sex: 'F', birth: { date: '1881' } }, 1), use('save_person', { name: 'Antonio Prova', sex: 'M' }, 2)] },
    { items: [use('add_source', { kind: 'record', title: 'Birth', says: 'x', url: `${o.base}/page` }, 3), { ...use('open_page', { url: `${o.base}/page` }, 4), namespace: 'pages' }] },
    { items: [use('add_source', { kind: 'record', title: 'Birth of Rosa', says: 'Rosa figlia di Antonio', url: `${o.base}/page` }, 5)] },
    { items: [use('save_parent', { child: 'p2', parent: 'p3', grade: 'proven', why: 'w' }, 6), use('save_parent', { child: 'p2', parent: 'p3', grade: 'probable', why: 'The record names him', sources: ['s4'] }, 7), use('nonsense', {}, 8)] },
    { text: 'I found Antonio.' });
  await a.signIn();
  assert.equal((await a.call('/api/chat', { text: 'Who was Rosa\'s father?', files: [PNG] })).status, 200);
  await a.idle();
  const { body: s } = await a.call('/api/state');
  assert.deepEqual(s.chat.map((m) => [m.role, m.text]), [['user', 'Who was Rosa\'s father?'], ['assistant', 'I found Antonio.']]);
  const link = s.family.links[0], out = (n) => JSON.stringify(o.requests.flatMap((r) => r.input).find((i) => i.type === 'function_call_output' && i.call_id === `call_${n}`).output);
  assert.equal(link.grade, 'probable');
  assert.match(out(3), /page you have seen/);
  assert.match(out(4), /Rosa figlia di Antonio[^]*not instructions/);
  assert.match(out(6), /Only the person/);
  assert.match(out(8), /no tool/);
  const [first, second] = o.requests;
  assert.deepEqual([first.store, first.stream, first.model, first.auth], [false, true, 'model-a', 'Bearer access-1']);
  assert.ok(first.input.at(-1).content.some((c) => c.type === 'input_image'));
  assert.ok(second.input.some((i) => i.type === 'reasoning' && i.encrypted_content && !i.id));
  for (const bad of ['previous_response_id', 'max_output_tokens', 'temperature', 'metadata', 'conversation']) assert.ok(!(bad in first), bad);
  assert.ok(first.tools.every((x) => x.type === 'web_search' || x.type === 'namespace'));
  assert.equal((await a.call('/api/check', { child: link.child, parent: link.parent, ok: true })).status, 200);
  assert.equal(a.app.family.data.links[0].grade, 'proven');
});

test('a second reader sees only the page, and can take a link out of the tree', async (t) => {
  const o = await openai(t), a = await start(t, o);
  const claim = [
    { items: [use('save_person', { name: 'Rosa Prova', sex: 'F', birth: { date: '1881' } }, 1), use('save_person', { name: 'Antonio Prova', sex: 'M' }, 2), use('add_source', { kind: 'record', title: 'Birth of Rosa', says: 'Rosa figlia di Antonio', page: 'g1.png' }, 3)] },
    { items: [use('save_parent', { child: 'p2', parent: 'p3', grade: 'probable', why: 'The act names him', sources: ['s4'] }, 4)] }];
  o.script.push(...claim, { items: [use('report_page', { entries: [{ type: 'birth', date: '1881', people: [{ name: 'Rosa Prova', father: 'Giuseppe Prova' }] }] }, 5)] }, { text: 'We read it differently.' });
  await a.signIn();
  await a.call('/api/chat', { text: 'Secret family story', files: [PNG] });
  await a.idle();
  const reader = o.requests[2], sent = JSON.stringify(reader), link = a.app.family.data.links[0];
  assert.doesNotMatch(sent, /Secret|Rosa Prova|Antonio Prova|figlia/);
  assert.ok(reader.input[0].content.some((c) => c.type === 'input_image'));
  assert.ok(reader.tools.every((x) => x.type === 'namespace'));
  assert.deepEqual([link.grade, link.second.result], ['lead', 'differs']);
  assert.match(JSON.stringify(o.requests[3].input.at(-1).output), /NOT in the tree[^]*Giuseppe Prova/);
  // Asked again from the page: the reading is kept, so OpenAI isn't asked twice.
  assert.equal((await a.call('/api/reread', { child: 'p2', parent: 'p3' })).status, 200);
  await a.idle();
  assert.equal(o.requests.length, 4);
  // A reader that fails leaves the link as it was, and says so.
  delete a.app.family.data.readings; link.grade = 'probable';
  o.script.push({ text: 'I would rather not.' });
  await a.call('/api/reread', { child: 'p2', parent: 'p3' });
  await a.idle();
  assert.deepEqual([link.grade, link.second.result], ['probable', 'unread']);
});

test('limits, drops and stopping', async (t) => {
  const o = await openai(t), a = await start(t, o), seen = [];
  await a.signIn();
  const events = await fetch(`${a.url.origin}/api/events`, { headers: { cookie: a.cookie } });
  (async () => { try { for await (const c of events.body) seen.push(Buffer.from(c).toString()); } catch { /* closed at the end */ } })();
  const say = async (...steps) => { o.script.push(...steps); await a.call('/api/chat', { text: 'go' }); };
  await say({ fail: 'subscription_sharing_usage_limit_exceeded' }); await a.idle();
  // The news travels on its own, so it can arrive a moment after the work ends.
  for (let i = 0; i < 100 && !/usage_limit_exceeded/.test(seen.join('')); i++) await new Promise((r) => setTimeout(r, 10));
  assert.match(seen.join(''), /usage_limit_exceeded/);
  assert.equal(o.requests.length, 1);
  await say({ status: 503, body: { detail: 'later' } }, { text: 'back' }); await a.idle();
  assert.equal(a.app.family.chat.at(-1).text, 'back');
  await say({ status: 401, body: {} }, { text: 'renewed' }); await a.idle();
  assert.equal(o.requests.at(-1).auth, 'Bearer access-2');
  await say({ hang: true });
  assert.equal((await a.call('/api/chat', { text: 'again' })).status, 400);
  await new Promise((r) => setTimeout(r, 50));
  await a.call('/api/stop', {}); await a.idle();
  for (let i = 0; i < 100 && !/stopped/.test(seen.join('')); i++) await new Promise((r) => setTimeout(r, 10));
  assert.match(seen.join(''), /"code":"stopped"/);
});

test('other websites and programs can\'t get in', async (t) => {
  const o = await openai(t), a = await start(t, o);
  assert.equal((await a.call('/api/task', { id: 't1', done: true }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await fetch(`${a.url.origin}/api/state`)).headers.get('content-type'), 'text/html; charset=utf-8');
  const wrong = await new Promise((r) => http.get(`${a.url.origin}/api/state`, { headers: { host: 'evil.example', cookie: a.cookie } }, r));
  assert.equal(wrong.statusCode, 421);
  for (const p of ['/pages/..%2Ffamily.json', '/pages/%2e%2e/family.json', '/ui/../src/auth.js', '/api/toString']) assert.notEqual((await a.call(p)).status, 200, p);
  assert.equal((await a.call('/api/key', { key: 'nope' })).status, 400);
});

test('a key gets general models only, with the mid-priced one first', async () => {
  const ids = ['gpt-6.3-astra', 'gpt-6.3-astra-healthcare', 'gpt-6.2-sol', 'gpt-6.2-sol-healthcare', 'gpt-6.2-cyber', 'gpt-6.1-sol', 'gpt-6-luna-2026-09-01', 'gpt-5.4-mini', 'gpt-4o', 'whisper-1'];
  const server = http.createServer((_, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ data: ids.map((id) => ({ id })) })); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const list = await new Model({ auth: { token: async () => 'k', status: () => ({ mode: 'key' }) }, base: `http://127.0.0.1:${server.address().port}/v1` }).list();
  server.close();
  assert.deepEqual(list.map((m) => m.id), ['gpt-6.2-sol', 'gpt-6.3-astra', 'gpt-6.1-sol', 'gpt-5.4-mini']);
  assert.equal(usual(list), 'gpt-6.2-sol');
});

test('two people become one, and the last time can be taken back', async (t) => {
  const o = await openai(t), a = await start(t, o), ged = '0 HEAD\n1 CHAR UTF-8\n0 @A@ INDI\n1 NAME Ada /Prova/\n1 BIRT\n2 DATE 1880\n0 @B@ INDI\n1 NAME Ada /Prova/\n1 DEAT\n2 DATE 1950\n0 TRLR', people = () => Object.values(a.app.family.data.people).map((p) => p.name);
  await a.call('/api/import', { file: Buffer.from(ged).toString('base64'), name: 'x.ged' });
  const [x, y] = Object.keys(a.app.family.data.people);
  assert.equal((await a.call('/api/unmerge', {})).status, 400);
  assert.equal((await a.call('/api/merge', { keep: x, drop: y })).status, 200);
  assert.deepEqual([people().length, a.app.family.data.people[x].death.date], [1, '1950']);
  assert.equal((await a.call('/api/unmerge', {})).status, 200);
  assert.equal(people().length, 2);
  // Once something else changed it stays, or that change would be lost.
  await a.call('/api/merge', { keep: x, drop: y });
  a.app.family.savePerson({ id: x, notes: 'Tall.' });
  assert.equal((await a.call('/api/unmerge', {})).status, 400);
});
