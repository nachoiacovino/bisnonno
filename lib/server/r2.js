// Pictures live in Cloudflare R2, a private folder of files. Downloads are free there, so many people can look without anybody paying for it.
import { AwsClient } from 'aws4fetch';

const ONE_BY_ONE = 8;
/** Does something with every item, a few at a time. */
async function each(list, work) { const left = [...list]; await Promise.all(Array.from({ length: Math.min(ONE_BY_ONE, left.length) }, async () => { while (left.length) await work(left.shift()); })); }

/** ask: only the tests change it. */
export function r2({ endpoint, bucket, id, secret, ask = fetch, wait = 200 }) {
  let client;
  async function call(method, path, { query = '', ...init } = {}) {
    if (!endpoint || !bucket || !id || !secret) throw new Error('R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID or R2_SECRET_ACCESS_KEY is missing');
    client ??= new AwsClient({ accessKeyId: id, secretAccessKey: secret, service: 's3', region: 'auto' });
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
  return {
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
