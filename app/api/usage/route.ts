import { patience, whole } from '@/lib/server/request';
import { counter } from '@/lib/server/wired';

const tooMany = patience();

/** A page saying what was used on it. The answer is always the same: nobody has to know whether it counted. */
export async function POST(r: Request) {
  const { request, url, ip } = whole(r), done = new Response(null, { status: 204 });
  if (request.headers.get('origin') !== url.origin || Number(request.headers.get('content-length') ?? 0) > 1000 || tooMany(ip, 300)) return done;
  const text = await request.text().catch(() => '');
  let said: unknown;
  try { said = text.length > 1000 ? null : JSON.parse(text); } catch { return done; }
  counter().fromPage(said, { request, ip });
  return done;
}
