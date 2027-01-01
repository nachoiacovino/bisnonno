// Everything the online app needs, without the internet: Postgres in memory, and files in a map.
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { door as makeDoor } from '../lib/server/door.js';
import { google as makeGoogle } from '../lib/server/google.js';
import { online } from '../lib/server/online.js';
import { grant as makeGrant } from '../lib/server/grant.js';
import { mail } from '../lib/server/mail.js';
import { outside } from '../lib/server/mcp.js';
import { page as makePage } from '../lib/server/page.js';
import { research as makeResearch } from '../lib/server/research.js';
import { usage } from '../lib/server/usage.js';
import { trees } from '../lib/trees.ts';
import { PageError } from '../lib/web.js';

const schema = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8');

export async function world() {
  const pgl = await PGlite.create();
  await pgl.exec(schema);
  const db = { query: (t, v) => pgl.query(t, v), tx: (fn) => pgl.transaction((x) => fn((t, v) => x.query(t, v))) };
  const files = new Map();
  const blobs = { get: async (p) => files.get(p) ?? null, put: async (p, b) => { files.set(p, Buffer.from(b)); }, del: async (l) => { for (const p of l) files.delete(p); }, clear: async (x) => { for (const k of files.keys()) if (k.startsWith(x)) files.delete(k); }, origin: 'https://files.example', link: async (p, how = {}) => `https://files.example/${p}?${new URLSearchParams({ read: 1, ...(how.type && { type: how.type }) })}`, room: async (p, size) => `https://files.example/${p}?room=${size}` };
  /** The storage, as somebody outside sees it: only with the address it gave, and only for what that one is for. */
  const far = async (at, { method = 'GET', body } = {}) => { const u = new URL(at), p = u.pathname.slice(1), b = body === undefined ? null : Buffer.from(body); if (u.origin !== blobs.origin) throw new Error('not the storage'); if (method === 'PUT') { if (Number(u.searchParams.get('room')) !== b.length) return new Response('', { status: 403 }); files.set(p, b); return new Response(''); } if (!u.searchParams.get('read')) return new Response('', { status: 403 }); return files.has(p) ? new Response(files.get(p)) : new Response('', { status: 404 }); };
  const door = makeDoor({ db, secret: 's'.repeat(40) });
  // Google, answering whatever the test left in says.
  const says = {}, heard = [], jwt = (c) => `x.${Buffer.from(JSON.stringify(c)).toString('base64url')}.x`;
  const google = makeGoogle({ id: 'client', secret: 'shh', ask: async (_, { body }) => { heard.push(Object.fromEntries(body)); return says.status ? new Response('', { status: says.status }) : Response.json({ id_token: jwt(says.claims) }); } });
  // Pages of the internet that the test made up: agents' own pages, and records to open.
  const net = new Map(), web = { open: async (url) => { if (!net.has(url)) throw new PageError('missing', 'The site answered 404.'); const x = net.get(url); return { url, type: 'text/html', body: Buffer.from(x) }; } };
  const grant = makeGrant({ db, door, read: async (url) => { if (!net.has(url)) throw new Error('nothing there'); return net.get(url); } });
  const research = makeResearch({ db, door });
  // OpenPanel, which only writes down what it was sent.
  const sent = [], sending = [], counts = usage({ id: 'id', secret: 'shh', site: 'https://x.example', db, hash: door.hash, later: (p) => sending.push(p), ask: async (_, r) => { sent.push({ headers: r.headers, ...JSON.parse(r.body).payload, raw: r.body }); return new Response(''); } });
  const counted = async () => { await Promise.all(sending.splice(0)); return sent; };
  const app = online({ db, blobs, door, grant, research, google, count: counts.count });
  const origin = 'https://x.example';
  const kept = new Map(), n = { at: 0 }, store = { get: async (p) => kept.get(p) ?? null, put: async (p, text, tag) => { if (tag && kept.get(p)?.tag !== tag) throw new Error('conflict'); kept.set(p, { text, tag: String(++n.at) }); }, del: async (list) => { for (const p of list) kept.delete(p); } };
  // Emails, which are only written down. down: the one who sends them doesn't answer.
  const mails = Object.assign([], { down: false }), posting = [], mailer = mail({ db, door, site: origin, later: (p) => posting.push(p), post: async (m) => { if (mails.down) throw new Error('down'); mails.push(m); } }), mailed = async () => { await Promise.all(posting.splice(0)); return mails; };
  // What the server does once an agent was answered. meanwhile: something that happens while it waits.
  const following = [], quiet = {}, followed = async () => { await Promise.all(following.splice(0).map((f) => f())); };
  const shared = trees(store, store, mailer.wrote, (id, owns) => sheet.byHand(id, owns)), sheet = makePage({ db, trees: shared }), out = outside({ db, door, grant, research, online: app, page: sheet, web, blobs, count: counts.count, later: (work) => following.push(work), rest: async () => { await quiet.meanwhile?.(); } });
  const go = (path, init = {}) => out(new Request(origin + path, init), '9.9.9.9');
  const call = async (path, body, { cookie, headers } = {}) => {
    const [p, q = ''] = path.split('?');
    const r = await app.handle(new Request(`${origin}/api/app/${p}/?${q}`, { method: body === undefined ? 'GET' : 'POST', headers: { cookie: cookie ?? '', ...(body === undefined ? {} : { origin, 'content-type': 'application/json' }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), `${p}/`, '1.2.3.4');
    const raw = Buffer.from(await r.arrayBuffer());
    let json; try { json = JSON.parse(raw); } catch { /* a file */ }
    return { status: r.status, headers: r.headers, body: json, raw };
  };
  async function person(email) {
    const r = await call('enter', { link: await door.link(email) }), cookie = r.headers.get('set-cookie').split(';')[0];
    const me = { cookie, get: (p) => call(p, undefined, { cookie }), post: (p, b = {}) => call(p, b, { cookie }), state: async () => (await call('state', undefined, { cookie })).body };
    /** Connects an agent the way a real one does: finds the door, asks, the person says yes, and it gets its tokens. */
    me.agent = async ({ can = ['write'], id = 'https://agent.example/client.json', name = 'Tester', to = 'http://127.0.0.1:5050/back', scope } = {}) => {
      if (id.startsWith('https://') && !net.has(id)) net.set(id, { client_id: id, client_name: name, redirect_uris: ['http://127.0.0.1/back', 'https://agent.example/back'], token_endpoint_auth_method: 'none' });
      const verifier = randomBytes(32).toString('base64url'), q = new URLSearchParams({ response_type: 'code', client_id: id, redirect_uri: to, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', state: 'st', resource: `${origin}/mcp`, ...(scope && { scope }) });
      const r = await go(`/api/oauth/authorize/?${q}`), ask = r.headers.get('set-cookie').split(';')[0], both = `${cookie}; ${ask}`;
      const { asked } = (await call('ask', undefined, { cookie: both })).body, { to: back } = (await call('ask', { id: asked.id, ok: true, can }, { cookie: both })).body, code = new URL(back).searchParams.get('code');
      const swap = (more) => go('/api/oauth/token/', { method: 'POST', body: new URLSearchParams({ client_id: id, ...more }) }), first = { grant_type: 'authorization_code', code, redirect_uri: to, code_verifier: verifier }, tokens = await (await swap(first)).json();
      const a = { tokens, swap, first, back, asked, async rpc(method, params, { token = a.tokens.access_token, headers } = {}) { const r = await go('/mcp', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...headers }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }); return { status: r.status, headers: r.headers, body: await r.json().catch(() => null) }; },
        /** Uses a tool: the words it says, or throws them when it refuses. */
        async use(tool, args = {}) { const { body } = await a.rpc('tools/call', { name: tool, arguments: args }), r = body.result; if (!r) throw new Error(body.error.message); const text = r.content.map((x) => x.text ?? '').join('\n'); if (r.isError) throw new Error(text); return Object.assign(new String(text), { content: r.content }); },
        async see(tool, args) { const t = String(await a.use(tool, args)); return JSON.parse(t.slice(t.indexOf('\n') + 1)); } };
      return a;
    };
    return me;
  }
  /** To Google and back. claims: what Google says about the person. back: changes the way back. */
  async function trip(claims, { back = {}, cookie, status } = {}) {
    const go = await call('google'), to = new URL(go.headers.get('location')), q = to.searchParams;
    Object.assign(says, { status, claims: { iss: 'https://accounts.google.com', aud: 'client', nonce: q.get('nonce'), exp: Date.now() / 1000 + 600, email_verified: true, sub: 'g-1', email: 'ana@example.com', ...claims } });
    const r = await call(`google-back?${new URLSearchParams({ code: 'abc', state: q.get('state'), ...back })}`, undefined, { cookie: cookie ?? go.headers.get('set-cookie').split(';')[0] });
    const set = r.headers.getSetCookie();
    return { go, to, sent: heard.at(-1), status: r.status, where: r.headers.get('location'), set, cookie: set.find((c) => /^__Host-bisnonno=/.test(c))?.split(';')[0] };
  }
  return { far, blobs, research, followed, quiet, mailer, mails, mailed, counts, counted, go, net, shared, origin, db, files, trip, app, door, call, person, close: () => pgl.close() };
}
