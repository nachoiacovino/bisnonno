import { whole } from '@/lib/server/request';
import { counter } from '@/lib/server/wired';

// Slows a robot down. Each server copy counts on its own.
const seen = new Map<string, number[]>();
const tooMany = (ip: string) => { const now = Date.now(), hits = (seen.get(ip) ?? []).filter((t) => now - t < 3_600_000); if (seen.size > 5000) seen.clear(); seen.set(ip, [...hits, now]); return hits.length >= 300; };

/** A page saying what was used on it. The answer is always the same: nobody has to know whether it counted. */
export async function POST(r: Request) {
  const { request, url, ip } = whole(r), done = new Response(null, { status: 204 });
  if (request.headers.get('origin') !== url.origin || Number(request.headers.get('content-length') ?? 0) > 1000 || tooMany(ip)) return done;
  const text = await request.text().catch(() => '');
  let said: unknown;
  try { said = text.length > 1000 ? null : JSON.parse(text); } catch { return done; }
  counter().fromPage(said, { request, ip });
  return done;
}
