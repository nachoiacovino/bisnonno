import { type NextRequest, NextResponse } from 'next/server';
import { adminFor } from '@/lib/server/asked';

/**
 * The page for whoever runs the website. For everybody else these addresses don't exist, so they go where any wrong address goes:
 * to the website around the app, or to our own page for a wrong address. The page and what it asks for check it again by themselves.
 */
export async function proxy(r: NextRequest) {
  if (await adminFor(r.headers)) return NextResponse.next({ headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "frame-ancestors 'none'", 'Referrer-Policy': 'no-referrer' } });
  const landing = process.env.LANDING_URL?.replace(/\/$/, ''), { pathname, search } = r.nextUrl;
  if (!landing) return NextResponse.rewrite(new URL('/nothing-here/', r.url));
  // Asked for from here and passed on as it came. A rewrite would leave a header behind that says there was something to hide.
  try {
    const no = await fetch(`${landing}${pathname}${search}`, { method: r.method, redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(10_000) }), h = new Headers(no.headers);
    // It's already unpacked.
    for (const k of ['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'keep-alive']) h.delete(k);
    return new Response(no.body, { status: no.status, headers: h });
  } catch { return new Response(null, { status: 404 }); }
}
export const config = { matcher: ['/admin', '/admin/:path*', '/api/admin', '/api/admin/:path*'] };
