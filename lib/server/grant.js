// Lets agents from outside in, with OAuth 2.1 as MCP asks for it. The person signs in here, sees who is asking and chooses what to allow.
// Tokens are random and only their hashes are kept, so nothing in the database opens a tree.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { Refused } from '../tree.js';
import { isOurs } from './research.js';

const HOUR = 3600, KEEP = 60 * 24 * HOUR, GRACE = 60;
export const SCOPES = { 'tree:read': null, 'tree:write': 'write', 'family:page': 'family' };
const scopesOf = (can) => Object.entries(SCOPES).filter(([, c]) => c === null || can.includes(c)).map(([k]) => k).join(' ');
const split = (can) => can.split(' ').filter(Boolean);
/** Only for one that can change things. */
const withProof = (can, prove) => [...can.filter((x) => x !== 'prove'), ...(prove && can.includes('write') ? ['prove'] : [])];
const random = () => randomBytes(32).toString('base64url');
/** What goes back to the agent, in the words of OAuth. */
class No extends Error { constructor(error, message, status = 400) { super(message); Object.assign(this, { error, status }); } }

const loop = (u) => u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
/** Programs on a computer that open with an address of their own. Any other kind of address could run something. */
const APPS = ['cursor:', 'vscode:', 'vscode-insiders:', 'windsurf:', 'claude:'];
const address = (x) => { let u; try { u = new URL(x); } catch { return null; } return typeof x === 'string' && x.length < 600 && !u.hash && !u.username && !u.password && (u.protocol === 'https:' || loop(u) || APPS.includes(u.protocol)) ? u : null; };
/** The same address, letter by letter. Programs on a computer listen on a different port each time. */
const matches = (list, given) => { const g = address(given); return !!g && list.some((x) => { const u = address(x); return !!u && (x === given || (loop(u) && loop(g) && u.hostname === g.hostname && u.pathname === g.pathname && u.search === g.search)); }); };
/** What it calls itself. Our own name is only ours: whoever reads it in their history has to be able to believe it. */
const label = (x) => { const name = String(x ?? '').replace(/[\p{C}<>]/gu, '').trim().slice(0, 60); return !name || isOurs(name) ? 'An agent' : name; };

export function grant({ db, door, read }) {
  const known = new Map();
  /** Who is asking. Either their own page says it, or they introduced themselves before. */
  async function client(id) {
    if (typeof id !== 'string' || id.length > 500) throw new No('invalid_client', 'That program didn\'t say who it is.');
    if (!id.startsWith('https://')) {
      const { rows } = await db.query('select id, name, redirects from clients where id = $1', [id]);
      if (!rows.length) throw new No('invalid_client', 'We don\'t know that program. Remove Bisnonno from it and add it again.', 401);
      return { id, name: rows[0].name, redirects: rows[0].redirects };
    }
    const was = known.get(id);
    if (was && was.until > Date.now()) return was;
    let u, d;
    try { u = new URL(id); } catch { /* checked below */ }
    if (!u || u.pathname === '/' || u.hash || u.username || u.href !== id) throw new No('invalid_client', 'That program\'s address isn\'t right.');
    try { d = await read(id); } catch { throw new No('invalid_client', 'We couldn\'t open the page that says who that program is.'); }
    if (d?.client_id !== id || !Array.isArray(d.redirect_uris) || !d.redirect_uris.length || (d.token_endpoint_auth_method && d.token_endpoint_auth_method !== 'none' && !d.token_endpoint_auth_methods_supported?.includes('none'))) throw new No('invalid_client', 'That program\'s page isn\'t right.');
    const c = { id, name: label(d.client_name), redirects: d.redirect_uris.filter(address).slice(0, 20), until: Date.now() + 10 * 60_000 };
    if (known.size > 200) known.clear();
    known.set(id, c);
    return c;
  }

  const back = (a, origin, more) => { const u = new URL(a.redirect); for (const [k, v] of Object.entries({ ...more, ...(a.state != null && { state: a.state }), iss: origin })) u.searchParams.set(k, v); return u.href; };
  const ours = (resource, origin) => resource == null || [`${origin}/mcp`, `${origin}/mcp/`, origin, `${origin}/`].includes(resource);
  const hashed = (what, x) => door.hash(what, String(x ?? ''));

  async function issue(query, agent, can) {
    const access = random(), refresh = random();
    await query("insert into tokens (hash, agent_id, kind, until) values ($1, $3, 'access', now() + make_interval(secs => $4)), ($2, $3, 'refresh', now() + make_interval(secs => $5))", [hashed('access', access), hashed('refresh', refresh), agent, HOUR, KEEP]);
    await query('delete from tokens where agent_id = $1 and until < now()', [agent]);
    return { access_token: access, token_type: 'Bearer', expires_in: HOUR, refresh_token: refresh, scope: scopesOf(can) };
  }

  return {
    /** The start: checks who asks and where it would go back to, and leaves the question for the page. */
    async ask(q, origin) {
      const c = await client(q.get('client_id')), redirect = q.get('redirect_uri') ?? (c.redirects.length === 1 ? c.redirects[0] : null);
      if (!matches(c.redirects, redirect)) throw new No('invalid_request', 'That program wants to go back to an address that isn\'t its own.');
      const a = { redirect, state: q.get('state') }, stop = (error, error_description) => ({ to: back(a, origin, { error, error_description }) });
      if ((a.state?.length ?? 0) > 2000) throw new No('invalid_request', 'That message is too long.');
      if (q.get('response_type') !== 'code') return stop('unsupported_response_type', 'Only code');
      if (q.get('code_challenge_method') !== 'S256' || !/^[\w-]{43}$/.test(q.get('code_challenge') ?? '')) return stop('invalid_request', 'PKCE with S256 is needed');
      if (!ours(q.get('resource'), origin)) return stop('invalid_target', `The resource is ${origin}/mcp`);
      const wants = (q.get('scope') ?? '').split(' ').filter((x) => Object.hasOwn(SCOPES, x)), can = (wants.length ? wants : Object.keys(SCOPES)).map((x) => SCOPES[x]).filter(Boolean), token = random();
      await db.query('delete from asks where until < now()');
      await db.query("insert into asks (hash, client, name, redirect, challenge, state, can, until) values ($1, $2, $3, $4, $5, $6, $7, now() + interval '15 minutes')", [hashed('ask', token), c.id, c.name, redirect, q.get('code_challenge'), a.state, can.join(' ')]);
      return { token, name: c.name };
    },
    /** What the page shows before they decide. The name is what the program calls itself, so where it goes back to is always shown too. */
    async asked(token) {
      const { rows: [a] } = await db.query('select client, name, redirect, can from asks where hash = $1 and code is null and until > now()', [hashed('ask', token)]);
      if (!a) return null;
      const u = new URL(a.redirect);
      return { id: hashed('shown', token).slice(0, 16), name: a.name, host: u.protocol === 'https:' ? u.hostname : loop(u) ? null : u.protocol.slice(0, -1), known: a.client.startsWith('https://') ? new URL(a.client).hostname : null, wants: split(a.can) };
    },
    /** They decided. can: what they allow, never more than what was asked. prove: marking a parent as proven when they say so. No agent can ask for that, so it isn't in the scopes. */
    async decide(token, user, { id, ok, can = [] }, origin) {
      const a = await this.asked(token);
      if (!a || a.id !== id) throw new Refused('That question is too old. Start again from your agent.');
      const code = random(), given = withProof(a.wants.filter((x) => can.includes(x)), can.includes('prove')), row = hashed('ask', token);
      if (ok !== true) { const { rows: [x] } = await db.query('delete from asks where hash = $1 returning redirect, state', [row]); if (!x) throw new Refused('That question is too old. Start again from your agent.'); return back(x, origin, { error: 'access_denied', error_description: 'The person said no' }); }
      const { rows: [x] } = await db.query("update asks set user_id = $2, code = $3, can = $4, until = now() + interval '2 minutes' where hash = $1 and code is null and until > now() returning redirect, state", [row, user, hashed('code', code), given.join(' ')]);
      if (!x) throw new Refused('That question is too old. Start again from your agent.');
      return back(x, origin, { code });
    },
    /** A code or a refresh token in, new tokens out. */
    async token(f, origin) {
      if (!ours(f.get('resource'), origin)) throw new No('invalid_target', `The resource is ${origin}/mcp`);
      if (f.get('grant_type') === 'authorization_code') {
        // It works once, right or wrong.
        const { rows: [a] } = await db.query('delete from asks where code = $1 and until > now() returning client, name, redirect, challenge, can, user_id', [hashed('code', f.get('code'))]);
        const sum = createHash('sha256').update(f.get('code_verifier') ?? '').digest('base64url');
        if (!a || a.client !== f.get('client_id') || (f.get('redirect_uri') !== null && f.get('redirect_uri') !== a.redirect) || !timingSafeEqual(Buffer.from(sum), Buffer.from(a.challenge))) throw new No('invalid_grant', 'That code doesn\'t work. Start again.');
        const { rows: [{ n }] } = await db.query('select count(*)::int as n from agents where user_id = $1', [a.user_id]);
        if (n >= 30) await db.query('delete from agents where id in (select id from agents where user_id = $1 order by coalesce(used, made) limit $2)', [a.user_id, n - 29]);
        const id = randomBytes(9).toString('base64url'), u = new URL(a.redirect);
        return db.tx(async (query) => { await query('insert into agents (id, user_id, client, name, host, can) values ($1, $2, $3, $4, $5, $6)', [id, a.user_id, a.client, a.name, u.protocol === 'https:' ? u.hostname : 'this computer', a.can]); return issue(query, id, split(a.can)); });
      }
      if (f.get('grant_type') === 'refresh_token') {
        const h = hashed('refresh', f.get('refresh_token')), gone = () => new No('invalid_grant', 'That sign-in has ended. Connect again.');
        const out = await db.tx(async (query) => {
          const { rows: [r] } = await query("select t.agent_id, a.can, a.client, t.turned is not null and t.turned < now() - make_interval(secs => $2) as stolen from tokens t join agents a on a.id = t.agent_id where t.hash = $1 and t.kind = 'refresh' and t.until > now() for update of t", [h, GRACE]);
          if (!r || (f.get('client_id') !== null && r.client !== f.get('client_id'))) return null;
          // A used one that comes back later means two programs have it. Nobody keeps it.
          if (r.stolen) { await query('delete from agents where id = $1', [r.agent_id]); return null; }
          await query('update tokens set turned = coalesce(turned, now()) where hash = $1', [h]);
          return issue(query, r.agent_id, split(r.can));
        });
        if (!out) throw gone();
        return out;
      }
      throw new No('unsupported_grant_type', 'Only authorization_code and refresh_token');
    },
    async revoke(f) { const t = f.get('token'); await db.query('delete from agents where id in (select agent_id from tokens where hash = $1 or hash = $2)', [hashed('access', t), hashed('refresh', t)]); },
    /** For programs without a page of their own. */
    async register(b) {
      const redirects = Array.isArray(b?.redirect_uris) ? b.redirect_uris.slice(0, 20) : [];
      if (!redirects.length || !redirects.every(address)) throw new No('invalid_redirect_uri', 'redirect_uris has to be https, or this computer.');
      const c = { id: `c_${randomBytes(18).toString('base64url')}`, name: label(b.client_name) };
      await db.query("delete from clients where made < now() - interval '90 days' and not exists (select 1 from agents where client = clients.id)");
      await db.query('insert into clients (id, name, redirects) values ($1, $2, $3)', [c.id, c.name, JSON.stringify(redirects)]);
      return { client_id: c.id, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: c.name, redirect_uris: redirects, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' };
    },
    /** Whose agent this is, or null. */
    async who(token) {
      if (!/^[\w-]{43}$/.test(token ?? '')) return null;
      const { rows: [a] } = await db.query("select a.id, a.user_id, a.name, a.can, a.used is null or a.used < now() - interval '1 minute' as old from tokens t join agents a on a.id = t.agent_id where t.hash = $1 and t.kind = 'access' and t.until > now()", [hashed('access', token)]);
      if (!a) return null;
      if (a.old) await db.query('update agents set used = now() where id = $1', [a.id]);
      return { id: a.id, user: a.user_id, name: a.name, can: split(a.can) };
    },
    async list(user) { return (await db.query('select id, name, host, can, made, used from agents where user_id = $1 order by coalesce(used, made) desc', [user])).rows.map((a) => ({ ...a, can: split(a.can) })); },
    /** They changed their mind about what one may do. */
    async allow(user, id, prove) {
      const { rows: [a] } = await db.query('select can from agents where user_id = $1 and id = $2', [user, id]);
      if (!a) throw new Refused('That agent isn\'t connected any more.');
      const can = withProof(split(a.can), prove);
      await db.query('update agents set can = $3 where user_id = $1 and id = $2', [user, id, can.join(' ')]);
      return can;
    },
    drop: (user, id) => db.query('delete from agents where user_id = $1 and id = $2', [user, id]),
    No,
  };
}

export const about = (origin) => ({
  resource: { resource: `${origin}/mcp`, resource_name: 'Bisnonno', authorization_servers: [origin], scopes_supported: Object.keys(SCOPES), bearer_methods_supported: ['header'], resource_documentation: `${origin}/agents/` },
  server: { issuer: origin, authorization_endpoint: `${origin}/api/oauth/authorize/`, token_endpoint: `${origin}/api/oauth/token/`, registration_endpoint: `${origin}/api/oauth/register/`, revocation_endpoint: `${origin}/api/oauth/revoke/`, scopes_supported: Object.keys(SCOPES), response_types_supported: ['code'], response_modes_supported: ['query'], grant_types_supported: ['authorization_code', 'refresh_token'], token_endpoint_auth_methods_supported: ['none'], revocation_endpoint_auth_methods_supported: ['none'], code_challenge_methods_supported: ['S256'], client_id_metadata_document_supported: true, authorization_response_iss_parameter_supported: true, service_documentation: `${origin}/agents/` },
});
