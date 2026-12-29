// A zip made here, without compressing: photos don't get smaller, and a tree is small next to them. It works in a browser.
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = ~0; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };

/** files: [[name, bytes], …]. Gives back the parts of the zip, ready for a Blob, so a big album isn't copied twice. */
export function zip(files) {
  const parts = [], index = [];
  let at = 0;
  const words = (size, ...list) => { const v = new DataView(new ArrayBuffer(size)); for (const [where, bytes, n] of list) v[bytes === 4 ? 'setUint32' : 'setUint16'](where, n, true); return new Uint8Array(v.buffer); };
  for (const [name, bytes] of files) {
    const n = new TextEncoder().encode(name), sum = crc(bytes), size = bytes.length;
    // 0x0800: the names are UTF-8. 0x5c21: the first of January of 2026, so the same tree gives the same file.
    parts.push(words(30, [0, 4, 0x04034b50], [4, 2, 20], [6, 2, 0x0800], [12, 2, 0x5c21], [14, 4, sum], [18, 4, size], [22, 4, size], [26, 2, n.length]), n, bytes);
    index.push(words(46, [0, 4, 0x02014b50], [4, 2, 20], [6, 2, 20], [8, 2, 0x0800], [14, 2, 0x5c21], [16, 4, sum], [20, 4, size], [24, 4, size], [28, 2, n.length], [42, 4, at]), n);
    at += 30 + n.length + size;
  }
  const long = index.reduce((s, x) => s + x.length, 0);
  return [...parts, ...index, words(22, [0, 4, 0x06054b50], [8, 2, files.length], [10, 2, files.length], [12, 4, long], [16, 4, at])];
}

/** The tree and its pictures in one file. ged: what toGedcom says with pictures. get(page): its bytes. A page that got lost leaves the rest alone. */
export async function treeZip(ged, pages, get, tell) {
  const files = [['tree.ged', new TextEncoder().encode(ged)]];
  let n = 0;
  for (const p of pages) { const b = await Promise.resolve(get(p)).catch(() => null); if (b) files.push([`media/${p}`, new Uint8Array(b)]); tell?.(++n, pages.length); }
  return zip(files);
}
