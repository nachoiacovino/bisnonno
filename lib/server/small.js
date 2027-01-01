// A scan as big as an agent can see at once. The whole one weighs ten times more, and it has an address.
const SIDE = 1568;

/** null: it's small already, or it isn't something that can be made smaller. */
export async function small(b) {
  try {
    const { default: sharp } = await import('sharp'), { width, height } = await sharp(b).metadata();
    const bytes = await sharp(b).rotate().resize({ width: SIDE, height: SIDE, fit: 'inside', withoutEnlargement: true }).webp({ quality: 68 }).toBuffer();
    return bytes.length < b.length * 0.8 ? { bytes, was: `${width} × ${height}` } : null;
  } catch (e) { console.error('small:', e.message); return null; }
}
