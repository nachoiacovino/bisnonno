import { whole } from '@/lib/server/request';
import { MAX_TREE, No, trees } from '@/lib/trees';
import { app, familyPage, mailer, stores } from '@/lib/server/wired';

let made: ReturnType<typeof trees>;
const api = () => (made ??= trees(stores().shared, stores().pictures, (id, owns) => mailer().wrote(id, owns), (id, owns) => familyPage().byHand(id, owns)));

// Slows a robot down. Each server copy counts on its own.
const LIMITS: Record<string, number> = { create: 10, part: 60, slice: 600, replace: 120, note: 60, open: 300, picture: 1300, look: 3000 };
const seen = new Map<string, number[]>();
const tooMany = (key: string, max: number) => {
  const now = Date.now(), hits = (seen.get(key) ?? []).filter((t) => now - t < 3_600_000);
  if (seen.size > 5000) seen.clear();
  seen.set(key, [...hits, now]);
  return hits.length >= max;
};

export async function POST(r: Request) {
  const { request, url, ip: clientAddress } = whole(r);
  const answer = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  try {
    if (request.headers.get('origin') !== url.origin || !request.headers.get('content-type')?.startsWith('application/json')) throw new No(403, 'Not from here');
    if (Number(request.headers.get('content-length') ?? 0) > MAX_TREE + 2000) throw new No(413, 'That tree is too big to share');
    const { do: what, ...body } = await request.json().catch(() => { throw new No(400, 'Broken message'); });
    if (typeof what !== 'string' || !Object.hasOwn(api(), what)) throw new No(400, 'Unknown action');
    if (LIMITS[what] && tooMany(`${what} ${clientAddress}`, LIMITS[what])) throw new No(429, 'Too many in an hour. Try again later');
    if (what === 'create') return answer(await api().create(body, await app().userOf(request, url)));
    return answer(await api()[what as Exclude<keyof typeof made, 'create'>](body));
  } catch (e) {
    if (e instanceof No) return answer({ message: e.message }, e.status);
    console.error('trees:', e instanceof Error ? `${e.name}: ${e.message}` : 'failed');
    return answer({ message: 'It didn\'t work. Try again in a minute' }, 502);
  }
}
