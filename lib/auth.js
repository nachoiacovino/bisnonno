// Sign in with ChatGPT for open-source apps: https://developers.openai.com/siwc/token-sharing-open-source
// Tokens stay in one file on this computer. They are only ever sent to OpenAI.
import { createHash, createPublicKey, randomBytes, randomUUID, timingSafeEqual, verify } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { readJson, writeJson } from './files.js';

const RESOURCE = 'https://api.openai.com/v1';
const PLAN_SCOPE = 'chatgpt.tokens.use.direct';
const SCOPES = `openid profile email offline_access resource.invoke ${PLAN_SCOPE}`;
const b64 = (buf) => buf.toString('base64url');
const same = (a, b) => { const [x, y] = [Buffer.from(String(a)), Buffer.from(String(b))]; return x.length === y.length && timingSafeEqual(x, y); };

export const configDir = () => process.env.BISNONNO_CONFIG
  || join(process.env.XDG_CONFIG_HOME || (process.platform === 'win32' && process.env.APPDATA) || join(homedir(), '.config'), 'bisnonno');

export class AuthError extends Error {
  constructor(code, message) { super(message ?? code); this.code = code; }
}

export class Auth {
  #pending = null;
  #refreshing = null;

  constructor({ dir = configDir(), issuer = 'https://auth.openai.com' } = {}) {
    this.file = join(dir, 'account.json');
    this.issuer = issuer;
    // host: this computer, as an opaque id. account: the tokens. clients: the id OpenAI issued to each account.
    this.data = readJson(this.file, { host: `urn:uuid:${randomUUID()}`, clients: {}, account: null, key: null, model: null, welcomed: false });
  }

  save() { writeJson(this.file, this.data); }

  /** What the page may know. Never a token. */
  status() {
    const { account, key, model, welcomed } = this.data;
    return { mode: account?.plan ? 'plan' : key ? 'key' : null, email: account?.email ?? null, planRefused: !!account && !account.plan, model, welcomed };
  }

  #endpoints() {
    return this.endpoints ??= fetch(`${this.issuer}/.well-known/openid-configuration`, { signal: AbortSignal.timeout(15_000) })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .catch((e) => { this.endpoints = null; throw new AuthError('offline', `Could not reach OpenAI: ${e.message}`); });
  }

  /** The address to open in the browser. */
  async start(redirect) {
    const at = await this.#endpoints();
    this.save(); // the host id has to exist before the first sign-in
    const last = this.data.last && this.data.clients[this.data.last];
    const p = this.#pending = { state: b64(randomBytes(32)), nonce: b64(randomBytes(32)), verifier: b64(randomBytes(48)), redirect, clientId: last?.id ?? null, sub: last ? this.data.last : null, at: Date.now() };
    const q = new URLSearchParams({
      client_id: p.clientId ?? 'dynamic_agent_client', ext_agent_host_id: this.data.host, response_type: 'code', redirect_uri: redirect,
      scope: SCOPES, resource: RESOURCE, state: p.state, nonce: p.nonce, code_challenge_method: 'S256', code_challenge: b64(createHash('sha256').update(p.verifier).digest()),
    });
    if (p.clientId) { if (last.email) q.set('login_hint', last.email); } else q.set('agent_name_hint', 'Bisnonno');
    return `${at.authorization_endpoint}?${q}`;
  }

  /** What the browser brought back. */
  async finish(params) {
    const p = this.#pending;
    if (!p || Date.now() - p.at > 15 * 60_000 || !same(params.get('state') ?? '', p.state)) throw new AuthError('state', 'This sign-in expired. Start again.');
    this.#pending = null;
    if (params.get('error')) throw new AuthError(params.get('error') === 'access_denied' ? 'denied' : 'oauth', params.get('error_description') ?? params.get('error'));
    const issued = params.get('client_id');
    if (p.clientId && issued && issued !== p.clientId) throw new AuthError('client', 'OpenAI answered for a different registration.');
    const clientId = p.clientId ?? issued;
    if (!clientId || clientId === 'dynamic_agent_client') throw new AuthError('client', 'OpenAI did not finish registering this app.');
    const t = await this.#token({ grant_type: 'authorization_code', client_id: clientId, code: params.get('code') ?? '', code_verifier: p.verifier, redirect_uri: p.redirect });
    const who = await this.#identity(t.id_token, clientId, p.nonce);
    if (p.sub && who.sub !== p.sub) throw new AuthError('account', 'That is a different ChatGPT account. Sign out first to change accounts.');
    this.data.clients[who.sub] = { id: clientId, email: who.email ?? null };
    this.data.last = who.sub;
    this.#keep(t, { sub: who.sub, email: who.email ?? null, clientId });
  }

  async #token(form) {
    const at = await this.#endpoints();
    let r;
    try {
      r = await fetch(at.token_endpoint, { method: 'POST', body: new URLSearchParams({ ...form, resource: RESOURCE }), signal: AbortSignal.timeout(30_000) });
    } catch { throw new AuthError('offline', 'Could not reach OpenAI.'); }
    const body = await r.json().catch(() => ({}));
    if (r.ok) return body;
    const code = typeof body.error === 'string' ? body.error : body.error?.code ?? `http_${r.status}`;
    throw new AuthError(code, `OpenAI refused the sign-in (${code}).`);
  }

  async #identity(jwt, audience, nonce) {
    const bad = (why) => new AuthError('identity', `OpenAI's answer could not be verified: ${why}.`);
    const [h, c, s] = String(jwt).split('.');
    if (!s) throw bad('no identity');
    const at = await this.#endpoints();
    const head = JSON.parse(Buffer.from(h, 'base64url')), claims = JSON.parse(Buffer.from(c, 'base64url'));
    if (head.alg !== 'RS256') throw bad('unknown signature type');
    const { keys } = await fetch(at.jwks_uri, { signal: AbortSignal.timeout(15_000) }).then((r) => r.json());
    const jwk = keys.find((k) => k.kid === head.kid && k.kty === 'RSA');
    if (!jwk || !verify('RSA-SHA256', Buffer.from(`${h}.${c}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(s, 'base64url'))) throw bad('wrong signature');
    if (claims.iss !== at.issuer) throw bad('wrong issuer');
    if (![claims.aud].flat().includes(audience)) throw bad('wrong app');
    if (!(claims.exp * 1000 > Date.now() - 60_000)) throw bad('expired');
    if (claims.nonce !== nonce) throw bad('wrong attempt');
    if (!claims.sub) throw bad('no account');
    return claims;
  }

  #keep(t, who = this.data.account) {
    const scopes = t.scope ? t.scope.split(' ') : this.data.account?.scopes ?? [];
    this.data.account = { ...who, access: t.access_token, refresh: t.refresh_token ?? this.data.account?.refresh, scopes, plan: scopes.includes(PLAN_SCOPE), until: Date.now() + (t.expires_in ?? 3600) * 1000 };
    this.save();
  }

  /** A token for the next request, renewed when it is about to end. */
  async token({ force = false } = {}) {
    const a = this.data.account;
    if (!a?.plan) {
      if (this.data.key) return this.data.key;
      throw new AuthError('signed_out', 'Sign in first.');
    }
    if (!force && a.until - Date.now() > 5 * 60_000) return a.access;
    // One renewal at a time: each refresh token works once.
    this.#refreshing ??= this.#token({ grant_type: 'refresh_token', client_id: a.clientId, refresh_token: a.refresh })
      .then((t) => this.#keep(t))
      .catch((e) => {
        if (['invalid_grant', 'invalid_refresh_token', 'token_expired', 'refresh_token_expired', 'refresh_token_invalidated', 'refresh_token_reused'].includes(e.code)) {
          this.data.account = null;
          this.save();
          throw new AuthError('signed_out', 'Your ChatGPT session ended. Sign in again.');
        }
        throw e;
      })
      .finally(() => { this.#refreshing = null; });
    await this.#refreshing;
    return this.data.account.access;
  }

  setKey(key) { this.data.key = key || null; this.data.model = null; this.save(); }
  setModel(model) { this.data.model = model; this.save(); }
  setWelcomed() { this.data.welcomed = true; this.save(); }

  /** Returns false when OpenAI didn't confirm that the session is closed on their side. */
  async signOut() {
    const a = this.data.account;
    let confirmed = true;
    if (a?.refresh) {
      confirmed = await this.#endpoints()
        .then((at) => fetch(at.revocation_endpoint, { method: 'POST', body: new URLSearchParams({ token: a.refresh, token_type_hint: 'refresh_token', client_id: a.clientId }), signal: AbortSignal.timeout(10_000) }))
        .then((r) => r.ok, () => false);
    }
    Object.assign(this.data, { account: null, key: null, last: null, model: null });
    this.save();
    return confirmed;
  }
}
