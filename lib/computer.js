import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import http from 'node:http';
import { extname } from 'node:path';
import { Agent } from './agent.js';
import { Auth, AuthError } from './auth.js';
import { Family, Refused } from './family.js';
import { toGedcom } from './gedcom.js';
import { hang, readWithPictures } from './import.js';
import { apart, merge } from './merge.js';
import { Model, ModelError, usual } from './model.js';
import { Web } from './web.js';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.pdf': 'application/pdf' };
/** Only the page's own scripts run: each time it's drawn they carry a new pass. */
const csp = (pass) => `default-src 'none'; script-src 'self' 'nonce-${pass}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`;
const CSP = csp('none');
const BODY = 80 * 1024 * 1024;

export function createApp({ dir, demo = false, auth = new Auth(), model = new Model({ auth }), web = new Web(), page: draw = null }) {
  const family = new Family(dir);
  const secret = randomBytes(24).toString('base64url');
  const listeners = new Set();
  const emit = (type, data = {}) => { const line = `data: ${JSON.stringify({ type, ...data })}\n\n`; for (const r of listeners) r.write(line); };
  const agent = new Agent({ family, model, web, emit });
  // An agent from outside works on the same folder (bisnonno --mcp). Show what it does, and never write over it.
  const watch = setInterval(() => { if (!agent.busy && family.refresh()) emit('tree'); }, 1500);
  watch.unref();
  let models = null, port = 0, joined = null;

  const state = () => ({ demo, folder: dir, account: auth.status(), busy: !!agent.busy, family: family.data, chat: family.chat, log: family.rows.filter((r) => r.type === 'search' || r.type === 'second').slice(-200) });
  const reset = () => { models = null; emit('account'); };
  async function choose() {
    models ??= await model.list();
    const saved = auth.status().model;
    return usual(models, saved);
  }
  const problem = (e) => ({ code: e.code ?? 'failed', message: e.message });

  const routes = {
    'GET /api/state': async () => state(),
    'GET /api/models': async () => { const chosen = await choose(); return { models, chosen }; },
    'POST /api/model': async ({ id }) => { if (!models?.some((m) => m.id === id)) throw new Refused('Unknown model.'); auth.setModel(id); return {}; },
    'POST /api/login': async () => ({ url: await auth.start(`http://127.0.0.1:${port}/auth/callback`) }),
    'POST /api/key': async ({ key }) => {
      if (!/^sk-[\w-]{20,}$/.test(key ?? '')) throw new Refused('That doesn\'t look like an OpenAI key.');
      auth.setKey(key);
      try { models = await model.list(); } catch (e) { auth.setKey(null); throw e; }
      reset();
      return {};
    },
    'POST /api/logout': async () => { agent.stop(); const confirmed = await auth.signOut(); reset(); return { confirmed }; },
    'POST /api/welcomed': async () => { auth.setWelcomed(); return {}; },
    'POST /api/stop': async () => { agent.stop(); return {}; },
    'POST /api/chat': async ({ text = '', files = [] }) => {
      if (agent.busy) throw new Refused('Still working on the last message.');
      if (typeof text !== 'string' || !Array.isArray(files) || (!text.trim() && !files.length)) throw new Refused('Write something first.');
      if (files.length > 6) throw new Refused('Six pages at a time.');
      const modelId = await choose();
      const pages = files.map((f) => family.addPage(Buffer.from(String(f), 'base64')));
      family.busy(true);
      agent.turn({ text: text.trim().slice(0, 20_000), pages, modelId }).finally(() => family.busy(false)).catch((e) => {
        if (e instanceof AuthError) reset();
        else if (!(e instanceof ModelError || e instanceof Refused)) console.error(e);
        emit('problem', problem(e));
      });
      return {};
    },
    'POST /api/import': async ({ file: data, name, replace }) => {
      if (agent.busy) throw new Refused('Still working on the last message.');
      if (typeof data !== 'string') throw new Refused('Choose a file first.');
      if (Object.keys(family.data.people).length && replace !== true) throw new Refused('There is already a family here.');
      const { data: tree, report, files } = await readWithPictures(new Uint8Array(Buffer.from(data, 'base64')), String(name ?? 'tree.ged')), pages = new Map();
      for (const [path, b] of files) try { pages.set(path, family.addPage(Buffer.from(b))); } catch (e) { if (!(e instanceof Refused)) throw e; }
      const kept = family.replace(hang(tree, tree.pictures ?? [], (path) => pages.get(path)));
      emit('tree');
      return { ...report, kept };
    },
    'POST /api/root': async ({ id }) => { family.setRoot(id); emit('tree'); return {}; },
    'POST /api/reread': async ({ child, parent }) => { const modelId = await choose(); family.busy(true); agent.reread({ child, parent, modelId }).finally(() => family.busy(false)).catch((e) => emit('problem', problem(e))); return {}; },
    'POST /api/photo': async ({ id, file: data }) => {
      const before = family.person(id).photo;
      family.setPhoto(id, data ? family.addPage(Buffer.from(String(data), 'base64')) : null);
      emit('tree');
      return { before };
    },
    'POST /api/check': async ({ child, parent, ok, known }) => { family.check(child, parent, ok === true, known === true); emit('tree'); return {}; },
    'POST /api/merge': async ({ keep, drop }) => { if (agent.busy) throw new Refused('Still working on the last message.'); const was = structuredClone(family.data); family.snapshot(); merge(family, { keep, drop }); joined = { was, now: JSON.stringify(family.data) }; emit('tree'); return {}; },
    /** Takes back the last one, while nothing else has changed. */
    'POST /api/unmerge': async () => { if (!joined || JSON.stringify(family.data) !== joined.now) throw new Refused('Something changed there again after that. Undo the newer change first.'); family.data = joined.was; joined = null; family.save(); emit('tree'); return {}; },
    'POST /api/apart': async ({ a, b }) => { apart(family, { a, b }); emit('tree'); return {}; },
    'POST /api/task': async ({ id, done, sent }) => { if (typeof sent === 'boolean') family.sentTask(id, sent); else family.finishTask(id, done); emit('tree'); return {}; },
  };

  const send = (res, status, body, headers = {}) => { res.writeHead(status, { 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', ...headers }); res.end(body); };
  const json = (res, status, body) => send(res, status, JSON.stringify(body), { 'Content-Type': TYPES['.html'].replace('text/html', 'application/json') });
  const page = (res, title, text) => send(res, 200, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="only light"><title>Bisnonno</title><style>:root{color-scheme:only light}body{max-width:32rem;margin:16vh auto;padding:0 1.5rem;font:1.1rem/1.5 Georgia,serif}h1{font-weight:400}</style><body><h1>${title}</h1><p>${text}</p>`, { 'Content-Type': TYPES['.html'] });
  const equal = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
  const inside = (req) => equal(/(?:^|; )bisnonno=([^;]*)/.exec(req.headers.cookie ?? '')?.[1] ?? '', secret);
  const file = (res, path) => {
    if (!existsSync(path)) return json(res, 404, { message: 'Not here.' });
    res.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", 'Cache-Control': 'no-cache' });
    createReadStream(path).pipe(res);
  };

  const server = http.createServer(async (req, res) => {
    try {
      // Only this computer, by this exact address: another website can't reach in through a borrowed name.
      if (req.headers.host !== `127.0.0.1:${port}`) return send(res, 421, 'Wrong address');
      const url = new URL(req.url, `http://127.0.0.1:${port}`), route = `${req.method} ${url.pathname}`;
      if (route === 'GET /auth/callback') {
        try { await auth.finish(url.searchParams); reset(); return page(res, 'You\'re in', 'Go back to the Bisnonno tab. You can close this one.<br><br><span lang="es">Listo. Volvé a la pestaña de Bisnonno. Podés cerrar esta.</span>'); } catch (e) {
          emit('problem', problem(e));
          return page(res, 'That didn\'t work', 'Go back to the Bisnonno tab to see why and try again.<br><br><span lang="es">No funcionó. Volvé a la pestaña de Bisnonno para ver por qué.</span>');
        }
      }
      if (route === 'GET /' && equal(url.searchParams.get('k') ?? '', secret)) return send(res, 303, '', { Location: '/', 'Set-Cookie': `bisnonno=${secret}; HttpOnly; SameSite=Strict; Path=/` });
      if (draw && /^GET \/(?:_next\/static\/[\w./~-]+|favicon\.svg|map\.json)$/.test(route) && !url.pathname.includes('..')) return draw(req, res);
      if (!inside(req)) return page(res, 'Open it from the terminal', 'Use the link Bisnonno printed when it started.');
      if (route === 'GET /' && draw) {
        const rules = csp(randomBytes(16).toString('base64'));
        // Next reads the pass from here and puts it on its scripts.
        req.headers['content-security-policy'] = rules;
        for (const [k, v] of Object.entries({ 'Content-Security-Policy': rules, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' })) res.setHeader(k, v);
        req.url = '/computer/';
        return draw(req, res);
      }
      if (route === 'GET /api/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
        res.write(': hello\n\n');
        listeners.add(res);
        return res.on('close', () => listeners.delete(res));
      }
      if (route === 'GET /api/tree.ged') return send(res, 200, toGedcom(family.data, { pictures: url.searchParams.get('pictures') === '1' }), { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': 'attachment; filename="family.ged"' });
      if (route.startsWith('GET /pages/')) return file(res, family.pagePath(url.pathname.slice(7)));
      const run = Object.hasOwn(routes, route) && routes[route];
      if (!run) return json(res, 404, { message: 'Not here.' });
      let body = {};
      if (req.method === 'POST') {
        if (req.headers.origin !== `http://127.0.0.1:${port}` || !req.headers['content-type']?.startsWith('application/json')) return json(res, 403, { message: 'Not from here.' });
        const parts = [];
        let size = 0;
        for await (const c of req) { size += c.length; if (size > BODY) throw new Refused('Those files are too big.'); parts.push(c); }
        try { body = JSON.parse(Buffer.concat(parts)); } catch { throw new Refused('That message was broken.'); }
      }
      if (!agent.busy) family.refresh();
      return json(res, 200, await run(body ?? {}));
    } catch (e) {
      const known = e instanceof Refused || e instanceof AuthError || e instanceof ModelError;
      if (!known) console.error(e);
      if (res.headersSent) return res.end();
      return json(res, known ? 400 : 500, known ? problem(e) : { code: 'failed', message: 'Something broke. The terminal has the details.' });
    }
  });

  return {
    family, agent, auth, server,
    /** Tries the usual port first, so the address stays the same between runs. */
    listen: (wanted = 4848) => new Promise((ok, no) => {
      server.once('error', (e) => (e.code === 'EADDRINUSE' && wanted ? ok(null) : no(e)));
      server.listen(wanted, '127.0.0.1', () => { port = server.address().port; ok(`http://127.0.0.1:${port}/?k=${secret}`); });
    }).then((u) => u ?? new Promise((ok) => server.listen(0, '127.0.0.1', () => { port = server.address().port; ok(`http://127.0.0.1:${port}/?k=${secret}`); }))),
    close: () => { clearInterval(watch); agent.stop(); for (const r of listeners) r.end(); server.close(); server.closeAllConnections(); },
  };
}
