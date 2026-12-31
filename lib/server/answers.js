// What every answer of the server says about itself.
import { MIME, kindOf } from '../tree.js';

export const HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
/** For what only whoever runs the website sees. */
export const HIDDEN = { ...HEADERS, 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };
/** A page of a tree, by what's inside it. Nothing in it can run. @param {Record<string, string>} [more] */
export const picture = (b, headers, more) => new Response(b, { headers: { ...headers, 'Content-Type': MIME[kindOf(b)] ?? 'application/octet-stream', 'Content-Security-Policy': "default-src 'none'", ...more } });
/** Little by little, because what goes out that way can be as big as it needs. */
export const slowly = (b) => { let at = 0; return new ReadableStream({ pull(c) { if (at >= b.length) return c.close(); c.enqueue(new Uint8Array(b.subarray(at, at += 256_000))); } }); };
