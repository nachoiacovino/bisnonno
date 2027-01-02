// Big trees take a tenth of the room when they're packed. Now they live in Cloudflare R2 so Neon stays tiny.
import { brotliCompressSync, brotliDecompressSync, constants, gzipSync } from 'node:zlib';
import { slowly } from './answers.js';

const BIG = 1_000_000, WORTH = 30_000;
/** Packed again it takes longer than it saves, so not the hardest it can. */
export const squeeze = (text) => brotliCompressSync(text, { params: { [constants.BROTLI_PARAM_QUALITY]: 4, [constants.BROTLI_PARAM_SIZE_HINT]: text.length } });
export const unsqueeze = (buf) => brotliDecompressSync(buf).toString('utf8');

/** What goes in the database for this text of JSON (legacy inline format, kept for tests and compatibility). */
export const pack = (json) => (json.length < BIG ? json : JSON.stringify({ packed: squeeze(json).toString('base64') }));
/** The text of JSON that was in the database. x: what the database gives back. */
export const unpack = (x) => (typeof x?.packed === 'string' ? unsqueeze(Buffer.from(x.packed, 'base64')) : JSON.stringify(x));
/** Reads a tree JSON from R2 when it lives there, or falls back to inline/packed JSON in Postgres. */
export async function readBlob(blobs, x) {
  if (typeof x?.at === 'string') {
    const b = await blobs.get(x.at);
    if (!b) throw new Error(`Missing blob: ${x.at}`);
    return unsqueeze(b);
  }
  return unpack(x);
}
/** Reads an undo patch from R2 when stored off-DB, or returns an inline patch array directly. */
export async function readPatch(blobs, patch) {
  if (typeof patch?.at === 'string') {
    const b = await blobs.get(patch.at);
    if (!b) return null;
    return JSON.parse(unsqueeze(b));
  }
  return Array.isArray(patch) ? patch : null;
}
/** Compresses JSON and writes it to R2. */
export const writeBlob = (blobs, path, json) => blobs.put(path, squeeze(json), 'application/octet-stream');

/**
 * An answer that may be too big to go out as it is: Vercel lets 4.5 MB through. Our page says it can unpack (lib/browser.ts), and gets it packed.
 * Not with Content-Encoding: Next takes that label off, and then nobody knows it's packed.
 */
export function light(request, text, headers) {
  if (text.length < WORTH || request.headers.get('x-unpacks') !== 'gzip') return new Response(text.length < BIG ? text : slowly(Buffer.from(text)), { headers });
  return new Response(gzipSync(text), { headers: { ...headers, 'Content-Type': 'application/gzip', 'X-Packed': 'gzip' } });
}
/** Whether the page asked to be told where something is, instead of getting it from here (lib/direct.js). */
export const wantsAt = (request) => request.headers.get('x-there') === '1';
/** "It's there": whatever passes through here is counted, and it isn't much what we may use in a month. */
export const at = (url, headers) => Response.json({}, { headers: { ...headers, 'X-At': url } });
/** The same as light, but it waits in the storage, under path, and the page gets it from there. */
export async function away(request, text, headers, { blobs, path }) {
  if (text.length < WORTH || !wantsAt(request)) return light(request, text, headers);
  await blobs.put(path, gzipSync(text), 'application/gzip');
  return at(await blobs.link(path), { ...headers, 'X-Packed': 'gzip' });
}
