import { Readable } from 'node:stream';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import type { NextApiRequest, NextApiResponse } from 'next';
import { agents } from '@/lib/server/agents';

// The door for agents, /mcp. It isn't in app/ like the rest because there Next takes away the label that says an answer is packed,
// and what goes out of here is counted before anybody else packs it. Agents read a lot of text, which takes a quarter of the room.
export const config = { api: { bodyParser: false, responseLimit: false }, maxDuration: 300 };

const pack = promisify(gzip), WORTH = 1500;

export default async function mcp(req: NextApiRequest, res: NextApiResponse) {
  const h = new Headers(), has = req.method !== 'GET' && req.method !== 'HEAD', url = new URL(req.url ?? '/', 'http://inside');
  for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) h.set(k, Array.isArray(v) ? v.join(', ') : v);
  const r = await agents(new Request(`http://inside/mcp${url.search}`, { method: req.method, headers: h, ...(has && { body: Readable.toWeb(req) as ReadableStream, duplex: 'half' }) })), body = Buffer.from(await r.arrayBuffer());
  res.status(r.status);
  r.headers.forEach((v, k) => { res.setHeader(k, v); });
  res.setHeader('Vary', 'Accept-Encoding');
  const packs = url.searchParams.get('packed') === '1' && body.length > WORTH && /\bgzip\b/.test(h.get('accept-encoding') ?? '');
  if (packs) res.setHeader('Content-Encoding', 'gzip');
  res.end(packs ? await pack(body) : body);
}
