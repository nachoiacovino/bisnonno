// The door for agents from outside: /mcp, the OAuth pages around it, and the addresses where they leave files.
// Everything goes through online.js, so an agent changes a tree the same way the page does. The tree always comes from the token, never from what was asked.
import { randomBytes } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { readTree } from '../import.js';
import { NIGHT, lookScript } from '../look.ts';
import { gather } from '../more.js';
import { speaker } from '../mcp.js';
import { MAX_FILE, allowed, bring, copyOf, prepare, sends } from '../tools.js';
import { MIME, Refused } from '../tree.js';
import { HEADERS, picture, slowly } from './answers.js';
import { Conflict } from './cloud.js';
import { about } from './grant.js';
import { size, whyNot } from '../programs.js';
import { library } from './library.js';
import { follower } from './follow.js';
import { MARK, NAME } from './research.js';
import { copyAt } from './online.js';
import { readPatch } from './packed.js';
import { small } from './small.js';
import { agentOf, stopWhy } from './usage.js';

const json = (body, status = 200, more = {}) => Response.json(body, { status, headers: { ...HEADERS, ...more } });
const plain = (text, status) => new Response(text, { status, headers: { ...HEADERS, 'Content-Type': 'text/plain; charset=utf-8' } });
const MAX_BODY = 4_400_000;
/** What was asked for, before anything else happens. */
const PER_HOUR = { all: 1500, write: 600, open_page: 60, add_page: 200, upload_link: 30, import_tree: 20, update_family_page: 30, export_tree: 60, copy_tree: 60, bring_family_page: 5 };

async function body(request, max) {
  const parts = []; let size = 0;
  for await (const c of request.body ?? []) { size += c.length; if (size > max) throw new Refused('That file is too big. Make it smaller than 3 MB.'); parts.push(c); }
  return Buffer.concat(parts);
}
const DROP = {
  en: { title: 'Add files to your tree', text: 'A family tree from another program (GEDCOM: .ged or .zip), or pictures and PDFs up to 3 MB each.', pick: 'Choose files', sending: 'Sending…', added: 'Added', people: 'people came in. Go back to your agent and tell it: "My tree is there."', page: 'Go back to your agent and tell it the files are there.', full: 'There is already a family in your tree. To put this file in its place, use Settings on bisnonno.com/app.', big: 'That file is too big. Bring it on bisnonno.com/app instead.', failed: 'It didn\'t work. Ask your agent for a new link.' },
  es: { title: 'Agregar archivos a tu árbol', text: 'Un árbol de otro programa (GEDCOM: .ged o .zip), o imágenes y PDF de hasta 3 MB cada uno.', pick: 'Elegir archivos', sending: 'Enviando…', added: 'Agregado', people: 'personas entraron. Volvé a tu agente y decile: "Mi árbol ya está."', page: 'Volvé a tu agente y decile que los archivos ya están.', full: 'Ya hay una familia en tu árbol. Para poner este archivo en su lugar, entrá a Ajustes en bisnonno.com/app.', big: 'Ese archivo es demasiado grande. Traelo en bisnonno.com/app.', failed: 'No funcionó. Pedile un enlace nuevo a tu agente.' },
  ru: { title: 'Добавить файлы в древо', text: 'Древо из другой программы (GEDCOM: .ged или .zip) либо изображения и PDF до 3 МБ каждый.', pick: 'Выбрать файлы', sending: 'Отправляем…', added: 'Добавлено', people: '— столько людей загружено. Вернитесь к агенту и напишите: «Моё древо на месте».', page: 'Вернитесь к агенту и скажите, что файлы на месте.', full: 'В древе уже есть семья. Чтобы заменить её этим файлом, откройте настройки на bisnonno.com/app.', big: 'Файл слишком большой. Загрузите его на bisnonno.com/app.', failed: 'Не получилось. Попросите у агента новую ссылку.' },
};
/** Runs on the page. A tree is text, so it's packed before it goes and a big one fits. */
const dropScript = (w) => `const w=${JSON.stringify(w).replace(/</g, '\\u003c')},list=document.querySelector('ul'),end=document.querySelector('#end'),as={accept:'application/json'},at=location.pathname;
const send=async(body)=>{try{const a=await fetch(at+'?room='+body.size),to=await a.text();if(a.ok&&(await fetch(to,{method:'PUT',body})).ok)return fetch(at+'?left='+to.split('?')[0].split('/').pop(),{method:'POST',headers:as})}catch{}return fetch(location.href,{method:'PUT',headers:as,body})};
document.querySelector('input').onchange=async(e)=>{let pages=0,people=0;end.textContent='';for(const f of [...e.target.files]){const li=document.createElement('li');li.textContent=f.name+': '+w.sending;list.append(li);try{
const text=/\\.ged(com)?$/i.test(f.name),body=text&&window.CompressionStream?await new Response(f.stream().pipeThrough(new CompressionStream('gzip'))).blob():f;
if(body.size>3000000){li.textContent=f.name+': '+w.big;continue}
const r=await send(body),j=await r.json().catch(()=>({}));
if(!r.ok){li.textContent=f.name+': '+(j.why==='full'?w.full:j.why==='big'?w.big:w.failed);continue}
li.textContent=f.name+': '+w.added;if(j.people)people=j.people;else pages++}catch{li.textContent=f.name+': '+w.failed}}
end.textContent=people?people+' '+w.people:pages?w.page:'';e.target.value=''}`;
function dropPage(request, storage) {
  const lang = ['es', 'ru'].find((l) => request.headers.get('accept-language')?.toLowerCase().startsWith(l)) ?? 'en', w = DROP[lang], nonce = randomBytes(12).toString('base64');
  return new Response(`<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>${w.title}</title><script nonce="${nonce}">${lookScript(NIGHT)}</script><style nonce="${nonce}">:root{color-scheme:only light}body{max-width:32rem;margin:12vh auto;padding:0 1rem;font:1.1rem/1.5 Georgia,serif;overflow-wrap:anywhere}input{font:inherit;max-width:100%;margin-top:.5rem}ul{padding-left:1.2rem}#end{font-weight:bold}</style><h1>${w.title}</h1><p>${w.text}</p><label>${w.pick}<br><input type="file" multiple accept=".ged,.gedcom,.gdz,.zip,image/png,image/jpeg,image/webp,image/gif,application/pdf"></label><ul></ul><p id="end" role="status"></p><script nonce="${nonce}">${dropScript(w)}</script>`, { headers: { ...HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'self' ${storage}; frame-ancestors 'none'` } });
}

const NEEDS_LOG = new Set(['read_tree', 'copy_tree', 'already_done', 'what_to_translate', 'translate', 'update_family_page', 'bring_family_page']);
const logMode = (name, args) => {
  if (NEEDS_LOG.has(name) || (name === 'list' && (args?.what === 'searches' || args?.what === 'translations'))) return true;
  if (name === 'save_many' && Array.isArray(args?.steps)) {
    if (args.steps.some((s) => s?.tool === 'translate')) return true;
    if (args.steps.some((s) => s?.tool === 'save_source' || (s?.tool === 'add_source' && s?.args?.url))) return 'opened';
    return false;
  }
  if (name === 'save_source' || (name === 'add_source' && args?.url)) return 'opened';
  return false;
};

/** A family tree, however the program wrote its letters, and not a picture. */
const isTree = (b) => /^(\ufeff|\xef\xbb\xbf|\xff\xfe|\xfe\xff)?\s*\0?\s*0\0? \0?H/.test(b.subarray(0, 40).toString('latin1')) || b.subarray(0, 4).toString('latin1') === 'PK\x03\x04';

/** later: runs something after the answer went out, and keeps the server up until it's done. rest: how it waits. @param {any} how */
export function outside({ db, door, grant, research, online, page, web, blobs, count = () => {}, later = () => {}, rest }) {
  const { No } = grant, more = library({ blobs }), { follow } = follower({ db, online, page, rest });
  // A signed address: what it opens, for which agent, and until when. It stops working when that agent is disconnected.
  const sign = (...what) => door.hash('file', ...what), HOUR = 3_600_000;
  const pageLink = (origin, tree, agent, until = Date.now() + HOUR) => (id) => `${origin}/api/file/${[tree, id.replace('.', '-'), agent, until, sign(tree, id, agent, until)].join('/')}`;
  const still = async (tree, agent) => (agent === MARK ? (await research.still(tree)) && { can: 'write' } : (await db.query('select a.can from agents a join trees t on t.user_id = a.user_id where a.id = $1 and t.id = $2', [agent, tree])).rows[0]);
  /** Where to get some pages in the next hour. Theirs come straight from the storage. Ours go through here, where turning the setting off stops them at once. */
  const linksTo = (me, tree, origin) => async (pages) => new Map(await Promise.all(pages.map(async (p) => [p, me.ours ? pageLink(origin, tree, me.id)(p) : await blobs.link(`pages/${tree}/${p}`, { type: MIME[p.split('.').pop()] })])));
  /** Whose change it is. Ours is asked about once more when it's saved. */
  const handOf = (me, what) => ({ who: me.name, agent: me.id, what, ...(me.ours && { undoable: true, holds: (q) => research.holds(q, me.key) }) });
  /** What we do doesn't use up what their own agents may do in an hour. */
  const whose = (me) => (me.ours ? `research ${me.user}` : me.user);

  const follows = (tree) => later(() => follow(tree).catch((e) => console.error('family page:', e)));

  async function mcp(request, url, ip) {
    // A browser always says which site it comes from. No other site has any business here.
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) return json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Not from here.' } }, 403);
    // Somebody opened the address in a browser: show them how to connect an agent.
    if (request.method === 'GET' && request.headers.get('accept')?.includes('text/html')) return new Response(null, { status: 302, headers: { ...HEADERS, Location: '/app/#agents' } });
    const meta = `resource_metadata="${url.origin}/.well-known/oauth-protected-resource/mcp"`, scope = about(url.origin).resource.scopes_supported.join(' ');
    const given = /^Bearer (.+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
    if (!given) return json({ error: 'unauthorized', message: 'Sign in first.' }, 401, { 'WWW-Authenticate': `Bearer ${meta}, scope="${scope}"` });
    // Streamable HTTP clients probe GET /mcp for SSE after connecting; refuse before touching the database.
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { ...HEADERS, Allow: 'POST' } });
    const me = (await grant.who(given)) ?? (await research.who(given));
    if (!me) {
      await door.limit(`token ${ip}`, 600);
      return json({ error: 'invalid_token', message: 'Sign in first.' }, 401, { 'WWW-Authenticate': `Bearer error="invalid_token", ${meta}, scope="${scope}"` });
    }
    await door.limit(`mcp ${whose(me)}`, PER_HOUR.all);
    let m;
    try { m = JSON.parse((await body(request, MAX_BODY)).toString('utf8')); } catch (e) { if (e instanceof Refused) throw e; return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'That is not JSON.' } }, 400); }
    const out = await speaker({ tools: () => allowed(me.can), call: (name, args) => counted(me, name, args, url.origin) })(m, (h) => request.headers.get(h) ?? undefined, true);
    if (out.needs) return json(out.body, 403, { 'WWW-Authenticate': `Bearer error="insufficient_scope", scope="${out.needs === 'write' ? 'tree:write' : 'family:page'}", ${meta}` });
    return out.body ? json(out.body, out.status) : new Response(null, { status: out.status, headers: HEADERS });
  }

  /** The same call, and it says that this tool was used, or that it stopped somebody: that's how we find out what is hard to use. */
  async function counted(me, name, args, origin) {
    // Ours isn't something that they did.
    if (me.ours) return call(me, name, args, origin);
    const agent = agentOf(me.name), tell = (what, how, once) => count(what, { agent, ...how }, { user: me.user, once });
    try {
      const out = await call(me, name, args, origin);
      if (out !== null) { tell('agent_worked', {}, ['worked', agent]); tell('agent_used', { tool: name }, ['used', agent, name]); }
      const came = name === 'import_tree' && /^(\d+) people came in/.exec(out)?.[1];
      if (came) count('tree_imported', { where: 'agent', people: size(Number(came)) }, { user: me.user });
      return out;
    } catch (e) {
      if (e instanceof Refused) { const why = stopWhy(e.message); tell('agent_stopped', { tool: name, why }, ['stopped', agent, name, why]); if (name === 'import_tree') count('tree_not_imported', { where: 'agent', why: whyNot(e.message) }, { user: me.user }); }
      throw e;
    }
  }
  async function call(me, name, args, origin) {
    const x = prepare(name, args, me.can);
    if (!x) return null;
    if (PER_HOUR[name]) await door.limit(`${name} ${whose(me)}`, PER_HOUR[name]);
    if (x.needs === 'write') await door.limit(`write ${whose(me)}`, PER_HOUR.write);
    const tree = await online.treeOf({ id: me.user });
    const ctx = {
      by: me.name, can: me.can, web, shared: null,
      library: more, changes: () => online.changes(tree, me.id),
      // Our addresses go through here, so for us the smaller copy weighs less.
      links: linksTo(me, tree, origin), small, shows: me.ours,
      async copyLink(t) {
        if (!me.ours) {
          const links = await linksTo(me, tree, origin)([...t.pages]), path = copyAt(tree, me.id);
          await blobs.put(path, JSON.stringify(copyOf(t, { link: (p) => links.get(p), more: await extra(t, me.can) }), null, 1), 'application/json');
          return blobs.link(path, { type: 'application/json; charset=utf-8', name: 'tree.json' });
        }
        const until = Date.now() + HOUR; return `${origin}/api/copy/${[tree, me.id, until, sign('copy', tree, me.id, until)].join('/')}`;
      },
      extra: (t) => extra(t, me.can),
      async uploadLink() { const token = randomBytes(32).toString('base64url'); await db.query('delete from uploads where until < now()'); await db.query("insert into uploads (hash, tree_id, agent_id, research_key, until) values ($1, $2, $3, $4, now() + interval '1 hour')", [door.hash('drop', token), tree, me.ours ? null : me.id, me.key ?? null]); return `${origin}/api/drop/${token}`; },
      async undo(t, id) {
        const { rows: [c] } = await db.query('select patch from changes where id = $1 and tree_id = $2 and agent = $3 and undone is null', [Number.isSafeInteger(id) ? id : 0, tree, me.id]);
        if (!c) throw new Refused(`There is no change ${id} of yours to undo. The others belong to somebody else.`);
        const patch = c.patch ? await readPatch(blobs, c.patch) : null;
        if (!patch) throw new Refused('That change was too big to keep, so it can\'t be undone here.');
        t.undo(id, patch);
        return 'Undone.';
      },
      comments: async (t, a) => { const said = await page.comments(t, a); await db.query('update users set seen = now() where id = $1', [me.user]); return said; }, answer: (t, a) => page.answer(t, a, me.name), publish: (t, a) => page.publish(t, a),
      async gather(t) {
        const { data, pictures } = await page.inside(t), n = await online.change(tree, (x) => { x.snapshot(); return gather(x, data, new Map([...pictures].map(([f, b]) => [f, x.addPage(b)]))); }, handOf(me, 'gather'));
        const now = await online.load(tree, { log: true });
        now.share = { ...now.share, whole: true };
        return `Brought in: ${n.people} people, ${n.places} places, ${n.photos} photos, ${n.scans} scans, ${n.stories} stories. Nothing that was here changed. ${await page.publish(now, {}, true)} From now on it follows the tree.`;
      },
    };
    const got = await x.before?.(x.args, ctx);
    if (name === 'research_guide' || name === 'upload_link') return x.work(null, x.args, ctx, got);
    const loadOpts = { log: logMode(name, x.args) };
    let needsFollow = false;
    const work = async () => {
      if (x.needs === 'write') return online.change(tree, async (t) => { ctx.shared = shareOf(t); const res = await x.work(t, x.args, ctx, got); needsFollow = !t.dry && !!t.share?.id; return res; }, handOf(me, name), loadOpts);
      const t = await online.load(tree, loadOpts);
      ctx.shared = shareOf(t);
      const res = await x.work(t, x.args, ctx, got);
      // Only catch up on reads when the tree actually has a family link that is behind and hasn't been tried for this version.
      if (name !== 'update_family_page' && name !== 'bring_family_page') needsFollow = !!(t.share?.id && Number(t.share.version) !== t.version && Number(t.share.tried) !== t.version);
      return res;
    }, out = await work();
    if (needsFollow) follows(tree);
    return out;
  }
  /** What a copy has besides the tree: what changed, and the comments if this agent may read them. */
  const extra = async (t, can) => ({ changes: await online.changes(t.id, null), ...(can.includes('family') && t.share && { comments: (await page.comments(t, { all: true }).catch(() => null))?.comments ?? [] }) });
  const shareOf = (t) => (t.share ? { title: t.share.title, up_to_date: t.share.version === t.version && !t.share.hand, ...(t.share.hand && { shows: 'A file that somebody put there by hand, so it doesn\'t follow this tree. The person can press "Show my tree instead" or "Bring everything here" in "Family"' }), scans_and_photos: !!t.share.whole, opens_in: t.share.reads ?? t.share.lang ?? 'en' } : 'The person hasn\'t shared it yet');

  /** Somebody leaves a file for an agent. Whoever has the address can only add. */
  async function drop(request, url, ip) {
    const token = /^\/api\/drop\/([\w-]{43})(?:\/[^/]*)?\/?$/.exec(url.pathname)?.[1], { rows: [u] } = token ? await db.query('select u.tree_id, u.agent_id, u.research_key, a.name, t.user_id from uploads u join trees t on t.id = u.tree_id left join agents a on a.id = u.agent_id where u.hash = $1 and u.until > now()', [door.hash('drop', token)]) : { rows: [] };
    const ours = !!u?.research_key;
    if (!u || (ours && !(await research.still(u.tree_id)))) { await door.limit(`drop ${ip}`, 100); return plain('This address has expired. Ask your agent for a new one.', 404); }
    const big = url.searchParams.get('room'), rooms = url.searchParams.get('rooms'), left = url.searchParams.get('left');
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) return plain('Not from here.', 403);
    // A place to leave one file (or up to 40 at once) without it coming through here. Then ?left= says they're there.
    if (request.method === 'GET' && rooms !== null) {
      const sizes = rooms ? rooms.split(',').map(Number) : [];
      if (!sizes.length || sizes.length > 40) throw new Refused('Send between 1 and 40 files at a time.');
      await door.limit(`room ${u.user_id}`, 400);
      return json({ rooms: await Promise.all(sizes.map((n) => online.room(u.tree_id, n))) });
    }
    if (request.method === 'GET' && big !== null) { await door.limit(`room ${u.user_id}`, 400); return plain((await online.room(u.tree_id, Number(big))).at, 200); }
    if (request.method === 'GET') return dropPage(request, blobs.origin);
    if (request.method !== 'PUT' && request.method !== 'POST') return plain('Send the file with PUT.', 405);
    const me = { user: u.user_id, name: ours ? NAME : u.name, id: ours ? MARK : u.agent_id, key: u.research_key, ours }, tell = (...x) => { if (!ours) count(...x); };
    await door.limit(`page ${whose(me)}`, PER_HOUR.add_page);
    // The page asks for a short answer, to say it in the person's language. An agent gets the whole one.
    const short = request.headers.get('accept')?.includes('application/json'), hand = handOf(me, 'upload');
    if (left !== null && left.includes(',')) {
      const names = left.split(',');
      if (names.length > 40) throw new Refused('Send between 1 and 40 files at a time.');
      const pages = await online.taken(u.tree_id, names, (all) => online.change(u.tree_id, (t) => all.map((x) => t.addPage(x)), hand));
      tell('picture_added', { where: 'agent' }, { user: u.user_id, once: ['picture'] });
      return json({ pages });
    }
    let b;
    try { b = left === null ? await body(request, MAX_FILE + 200_000) : await online.taken(u.tree_id, [left], async ([x]) => x); if (b[0] === 0x1f && b[1] === 0x8b) b = gunzipSync(b, { maxOutputLength: 60_000_000 }); } catch (e) { if (short) return json({ why: 'big' }, 400); throw e instanceof Refused ? e : new Refused('That tree is too big.'); }
    if (isTree(b)) {
      try {
        let shared = false;
        const file = await readTree(b, 'tree.ged'), said = await online.change(u.tree_id, (t) => { shared = !!t.share?.id; return bring(t, file); }, { ...hand, what: 'import_tree' });
        if (shared) follows(u.tree_id);
        tell('tree_imported', { where: 'agent', people: size(file.report.people), program: file.report.program }, { user: u.user_id });
        return short ? json({ people: file.report.people }) : plain(`${said}\n`, 200);
      } catch (e) {
        if (!(e instanceof Refused)) throw e;
        const full = /already a family/.test(e.message);
        if (!full) tell('tree_not_imported', { where: 'agent', why: whyNot(e.message) }, { user: u.user_id });
        if (short) return json({ why: full ? 'full' : /too big/.test(e.message) ? 'big' : 'another' }, 400);
        throw e;
      }
    }
    const page = await online.change(u.tree_id, (t) => t.addPage(b), hand);
    tell('picture_added', { where: 'agent' }, { user: u.user_id, once: ['picture'] });
    // An agent that learnt the long way before hears about the short one.
    return json({ page, ...(left === null && !short && { next_time: `Send the others straight to the storage, which is faster: ${sends(`${url.origin}/api/drop/${token}`)}; up FILE` }) });
  }
  /** A page too big to go inside an answer. The address is signed and lasts an hour. */
  async function file(url) {
    const [, tree, id, agent, until, sig] = /^\/api\/file\/([\w-]{16})\/(g\d+-\w+)\/([\w-]{12})\/(\d{13})\/([0-9a-f]{64})\/?$/.exec(url.pathname) ?? [], name = id?.replace('-', '.');
    if (!tree || Number(until) < Date.now() || !door.same(sig, sign(tree, name, agent, Number(until))) || !(await still(tree, agent))) return plain('This address has expired.', 404);
    const b = await blobs.get(`pages/${tree}/${name}`);
    return b ? picture(b, HEADERS) : plain('Not here.', 404);
  }

  /** The whole tree in one file. It can be bigger than an answer may be, so it goes out little by little. */
  async function copy(url) {
    const [, tree, agent, until, sig] = /^\/api\/copy\/([\w-]{16})\/([\w-]{12})\/(\d{13})\/([0-9a-f]{64})\/?$/.exec(url.pathname) ?? [], who = tree && Number(until) > Date.now() && door.same(sig, sign('copy', tree, agent, Number(until))) && await still(tree, agent);
    if (!who) return plain('This address has expired. Ask for it again with copy_tree.', 404);
    const t = await online.load(tree, { log: true }), text = Buffer.from(JSON.stringify(copyOf(t, { link: pageLink(url.origin, tree, agent), more: await extra(t, who.can.split(' ')) }), null, 1));
    return new Response(slowly(text), { headers: { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="tree.json"' } });
  }

  async function oauth(request, what, url, ip, cookie) {
    if (what === 'authorize') {
      if (request.method !== 'GET') return plain('Not here.', 405);
      await door.limit(`ask ${ip}`, 120);
      try {
        const { to, token, name } = await grant.ask(url.searchParams, url.origin);
        if (token) count('agent_asked', { agent: agentOf(name) }, { request, ip });
        return new Response(null, { status: 302, headers: { ...HEADERS, Location: to ?? '/connect/', ...(token && { 'Set-Cookie': cookie(url, '-ask', token, 900) }) } });
      } catch (e) { if (!(e instanceof No)) throw e; return plain(`${e.message}\n\nNothing was connected. You can close this page.`, 400); }
    }
    if (request.method !== 'POST') return json({ error: 'invalid_request' }, 405, { Allow: 'POST' });
    const b = (await body(request, 20_000)).toString('utf8');
    if (what === 'register') { await door.limit(`register ${ip}`, 60); let j; try { j = JSON.parse(b); } catch { throw new No('invalid_client_metadata', 'That is not JSON.'); } const known = await grant.register(j); count('agent_registered', { agent: agentOf(j?.client_name) }); return json(known, 201); }
    if (what === 'token') { await door.limit(`oauth ${ip}`, 1200); return json(await grant.token(new URLSearchParams(b), url.origin), 200, { Pragma: 'no-cache' }); }
    if (what === 'revoke') { await door.limit(`oauth ${ip}`, 1200); const f = new URLSearchParams(b); await grant.revoke(f); await research.leave(f.get('token')); return json({}); }
    // Our own agent, with the code from the admin's page. It isn't for anybody else, so it isn't in what we say about this door.
    if (what === 'research') {
      await door.limit(`research ${ip}`, 30);
      const got = await research.swap(new URLSearchParams(b).get('code'));
      if (!got) throw new No('invalid_grant', 'That code doesn\'t work: it was used, it\'s older than ten minutes, or the setting was turned off.');
      return json(got, 200, { Pragma: 'no-cache' });
    }
    return json({ error: 'invalid_request' }, 404);
  }

  /** Everything that isn't the page's own. cookie: how online.js writes one. */
  return async function handle(request, ip, url = new URL(request.url)) {
    const path = url.pathname.replace(/\/$/, '');
    try {
      if (path === '/.well-known/oauth-protected-resource' || path === '/.well-known/oauth-protected-resource/mcp') return json(about(url.origin).resource, 200, { 'Access-Control-Allow-Origin': '*' });
      if (path === '/.well-known/oauth-authorization-server') return json(about(url.origin).server, 200, { 'Access-Control-Allow-Origin': '*' });
      if (path === '/mcp') return await mcp(request, url, ip);
      if (path.startsWith('/api/oauth/')) return await oauth(request, path.slice(11), url, ip, online.bake);
      if (path.startsWith('/api/drop/')) return await drop(request, url, ip);
      if (path.startsWith('/api/file/') && request.method === 'GET') return await file(url);
      if (path.startsWith('/api/copy/') && request.method === 'GET') return await copy(url);
      return plain('Not here.', 404);
    } catch (e) {
      if (e instanceof No) return json({ error: e.error, error_description: e.message }, e.status);
      if (e instanceof Conflict) return json({ error: 'busy', message: 'Something else changed the tree. Try again.' }, 409);
      if (e instanceof Refused) return e.code === 'many' ? json({ error: 'slow_down', error_description: e.message, message: e.message }, 429, { 'Retry-After': '900' }) : plain(`${e.message}\n`, 400);
      console.error('outside:', e);
      return json({ error: 'server_error', message: 'Something broke on our side. Try again in a minute.' }, 500);
    }
  };
}
