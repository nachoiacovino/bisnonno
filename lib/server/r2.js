// Pictures live in Cloudflare R2, a private folder of files. Downloads are free there, so many people can look without anybody paying for it.
import { AwsClient } from 'aws4fetch';

const ONE_BY_ONE = 8, STEADY = 30 * 60_000;
/** Does something with every item, a few at a time. */
async function each(list, work) { const left = [...list]; await Promise.all(Array.from({ length: Math.min(ONE_BY_ONE, left.length) }, async () => { while (left.length) await work(left.shift()); })); }

/** ask: only the tests change it. */
export function r2({ endpoint, bucket, id, secret, ask = fetch, wait = 200 }) {
  let client;
  const signer = () => { if (!endpoint || !bucket || !id || !secret) throw new Error('R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID or R2_SECRET_ACCESS_KEY is missing'); return (client ??= new AwsClient({ accessKeyId: id, secretAccessKey: secret, service: 's3', region: 'auto' })); };
  async function call(method, path, { query = '', ...init } = {}) {
    signer();
    // A connection that drops, or a bad moment on their side, gets two more tries.
    for (let i = 0; ; i++) {
      let r, lost;
      try { r = await ask(await client.sign(`${endpoint}/${bucket}/${path}${query}`, { method, ...init, signal: AbortSignal.timeout(20_000) })); } catch (e) { lost = e; }
      if (r && r.status < 500 && r.status !== 429) return r;
      if (i === 2) throw lost ?? new Error(`R2 answered ${r.status}`);
      await r?.body?.cancel();
      await new Promise((ok) => { setTimeout(ok, wait * 3 ** i); });
    }
  }
  const fine = async (r) => { if (!r.ok) throw new Error(`R2 answered ${r.status}: ${/<Code>(\w+)/.exec(await r.text())?.[1] ?? ''}`); return r; };
  const drop = async (path) => { const r = await call('DELETE', path); if (r.status !== 404) await fine(r); };
  /** An address that does one thing with one file until it runs out. It can't be turned into another one. */
  async function address(method, path, seconds, { more = {}, size, from = Date.now() } = {}) {
    const q = Object.entries({ 'X-Amz-Expires': seconds, ...more }).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
    return (await signer().sign(`${endpoint}/${bucket}/${path}?${q}`, { method, ...(size && { headers: { 'content-length': String(size) } }), aws: { signQuery: true, allHeaders: true, datetime: new Date(from).toISOString().replace(/[:-]|\.\d{3}/g, '') } })).url;
  }
  return {
    /** Where the addresses go. A page that only talks to some places has to allow it. */
    origin: endpoint ? new URL(endpoint).origin : '',
    /** To read one file, for an hour. Whoever gives it out has already looked at who is asking. steady: the same one for half an hour, so the browser doesn't bring the picture again. */
    link: (path, { type, name, steady } = {}) => address('GET', path, 3600, { ...(steady && { from: Math.floor(Date.now() / STEADY) * STEADY }), more: { 'response-cache-control': steady ? 'private, max-age=86400' : 'private, no-store', ...(type && { 'response-content-type': type }), ...(name && { 'response-content-disposition': `attachment; filename="${name}"` }) } }),
    /** To leave one file of exactly this size, for ten minutes. */
    room: (path, size) => address('PUT', path, 600, { size }),
    async get(path) { const r = await call('GET', path); if (r.status === 404) { await r.body?.cancel(); return null; } return Buffer.from(await (await fine(r)).arrayBuffer()); },
    async put(path, bytes, type = 'application/octet-stream') { await fine(await call('PUT', path, { body: bytes, headers: { 'Content-Type': type } })); },
    del: (paths) => each(paths, drop),
    /** Everything in a folder. Listing is the only thing that costs, so one file goes with del. */
    async clear(folder) {
      if (!folder.endsWith('/')) throw new Error('That is not a folder');
      for (;;) {
        const said = await (await fine(await call('GET', '', { query: `?list-type=2&prefix=${encodeURIComponent(folder)}` }))).text(), found = [...said.matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1]);
        await each(found, drop);
        if (!found.length || !/<IsTruncated>true/.test(said)) return;
      }
    },
  };
}
