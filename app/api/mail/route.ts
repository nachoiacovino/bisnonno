import { whole } from '@/lib/server/request';
import { mailer } from '@/lib/server/wired';

/** The "unsubscribe" of a mail program. It comes without a page or a cookie, and the key in the address says whose it is. */
export async function POST(r: Request) {
  const { url } = whole(r), ok = await mailer().stop(url.searchParams.get('who'), url.searchParams.get('key'));
  return new Response(null, { status: ok ? 200 : 404 });
}
/** Somebody opened the address instead. Opening never changes anything, because mail programs open links by themselves: it's in Settings. */
export function GET(r: Request) { return Response.redirect(new URL('/app/', whole(r).url), 302); }
