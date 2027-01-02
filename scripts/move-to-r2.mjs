// One-time (and re-runnable) migration: moves legacy inline/packed tree JSONs, shared .txt blobs,
// history snapshots, and change patches out of Postgres into Cloudflare R2 (zero-egress storage).
// Usage: node scripts/move-to-r2.mjs [--dry-run]
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { unpack, writeBlob } from '../lib/server/packed.js';
import { r2 } from '../lib/server/r2.js';

const dry = process.argv.includes('--dry-run');
const env = process.env;
const nonce = (n = 8) => randomBytes(n).toString('base64url');
const fileDate = (d) => Object.values(d.sources ?? {}).map((s) => s.kind === 'file' && /^Imported on (\d{4}-\d\d-\d\d)/.exec(s.says)?.[1]).filter(Boolean).sort().at(-1) ?? null;

const dbUrl = (raw = '') => {
  try {
    const u = new URL(raw);
    if (['prefer', 'require', 'verify-ca'].includes(u.searchParams.get('sslmode') ?? '') && !u.searchParams.has('uselibpqcompat')) {
      u.searchParams.set('sslmode', 'verify-full');
      return u.toString();
    }
  } catch {}
  return raw;
};

const blobs = r2({ endpoint: env.R2_ENDPOINT, bucket: env.R2_BUCKET, id: env.R2_ACCESS_KEY_ID, secret: env.R2_SECRET_ACCESS_KEY });
const db = new pg.Client({ connectionString: dbUrl(env.DATABASE_URL) });
await db.connect();

const stats = { trees: 0, shared: 0, history: 0, changes: 0, skipped: 0, bytesMoved: 0 };

try {
  // 1. trees.data -> R2
  const { rows: trees } = await db.query("select id, version, data from trees where not (data ? 'at')");
  for (const row of trees) {
    const json = unpack(row.data);
    const parsed = JSON.parse(json);
    const key = `trees/${row.id}/v${row.version}-${nonce(6)}.br`;
    const fd = fileDate(parsed);
    const pointer = JSON.stringify({ at: key, n: Object.keys(parsed.people ?? {}).length, ...(fd && { file: fd }) });
    stats.bytesMoved += Buffer.byteLength(json);
    if (dry) { stats.trees++; continue; }
    await writeBlob(blobs, key, json);
    const res = await db.query('update trees set data = $2 where id = $1 and version = $3', [row.id, pointer, row.version]);
    if (res.rowCount) stats.trees++;
    else { await blobs.del([key]).catch(() => {}); stats.skipped++; }
  }

  // 2. shared trees/*.txt -> R2
  const { rows: shared } = await db.query("select path, body, tag from shared where path like '%.txt'");
  for (const row of shared) {
    stats.bytesMoved += Buffer.byteLength(row.body);
    if (dry) { stats.shared++; continue; }
    await blobs.put(`shared/${row.path}`, row.body, 'text/plain');
    const res = await db.query('delete from shared where path = $1 and tag = $2', [row.path, row.tag]);
    if (res.rowCount) stats.shared++;
    else stats.skipped++;
  }

  // 3. history.data -> R2
  const { rows: hist } = await db.query("select id, tree_id, data from history where not (data ? 'at')");
  for (const row of hist) {
    const json = unpack(row.data);
    const key = `history/${row.tree_id}/${nonce(8)}.br`;
    stats.bytesMoved += Buffer.byteLength(json);
    if (dry) { stats.history++; continue; }
    await writeBlob(blobs, key, json);
    await db.query('update history set data = $2 where id = $1', [row.id, JSON.stringify({ at: key })]);
    stats.history++;
  }

  // 4. changes.patch (legacy inline arrays, except tiny log_search rows) -> R2
  const { rows: changeIds } = await db.query("select id from changes where patch is not null and jsonb_typeof(patch) = 'array' and what <> 'log_search' order by id");
  for (let i = 0; i < changeIds.length; i += 50) {
    const batch = changeIds.slice(i, i + 50).map((r) => r.id);
    const { rows } = await db.query('select id, tree_id, what, patch from changes where id = any($1)', [batch]);
    await Promise.all(rows.map(async (row) => {
      const patch = row.patch;
      const text = JSON.stringify(patch);
      stats.bytesMoved += Buffer.byteLength(text);
      if (dry) { stats.changes++; return; }
      const key = `changes/${row.tree_id}/${nonce(8)}.br`;
      const touched = patch.slice(0, 20).map((c) => `${c.part} ${c.key}`);
      const people = [];
      if (row.what !== 'import' && row.what !== 'import_tree') {
        const seen = new Set();
        for (const c of patch) if (c.part === 'people' && !seen.has(c.key)) { seen.add(c.key); people.push([c.key, c.was === null]); }
      }
      const summary = JSON.stringify({ at: key, touched, ...(people.length && { people }) });
      await writeBlob(blobs, key, text);
      await db.query('update changes set patch = $2 where id = $1', [row.id, summary]);
      stats.changes++;
    }));
  }

  console.log(JSON.stringify({ dry, ...stats, mbMoved: Number((stats.bytesMoved / 1e6).toFixed(2)) }, null, 2));
} finally {
  await db.end();
}
