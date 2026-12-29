// Big trees take a tenth of the room when they're packed. Small ones stay as they are, so they can still be read in the database.
import { brotliCompressSync, brotliDecompressSync, constants, gzipSync } from 'node:zlib';

const BIG = 1_000_000;
/** Packed again it takes longer than it saves, so not the hardest it can. */
const squeeze = (text) => brotliCompressSync(text, { params: { [constants.BROTLI_PARAM_QUALITY]: 4, [constants.BROTLI_PARAM_SIZE_HINT]: text.length } });

/** What goes in the database for this text of JSON. */
export const pack = (json) => (json.length < BIG ? json : JSON.stringify({ packed: squeeze(json).toString('base64') }));
/** The text of JSON that was in the database. x: what the database gives back. */
export const unpack = (x) => (typeof x?.packed === 'string' ? brotliDecompressSync(Buffer.from(x.packed, 'base64')).toString('utf8') : JSON.stringify(x));

/** Little by little, because what goes out that way can be as big as it needs. */
const slowly = (b) => { let at = 0; return new ReadableStream({ pull(c) { if (at >= b.length) return c.close(); c.enqueue(new Uint8Array(b.subarray(at, at += 256_000))); } }); };

/**
 * An answer that may be too big to go out as it is: Vercel lets 4.5 MB through. Our page says it can unpack (lib/browser.ts), and gets it packed.
 * Not with Content-Encoding: Next takes that label off, and then nobody knows it's packed.
 */
export function light(request, text, headers) {
  if (text.length < BIG || request.headers.get('x-unpacks') !== 'gzip') return new Response(text.length < BIG ? text : slowly(Buffer.from(text)), { headers });
  return new Response(gzipSync(text), { headers: { ...headers, 'Content-Type': 'application/gzip', 'X-Packed': 'gzip' } });
}
