/** Where a request really went. Behind Vercel, Next only knows the address inside. */
export function whole(r: Request): { request: Request; url: URL; ip: string } {
  const h = r.headers, inside = new URL(r.url), url = new URL(inside.pathname + inside.search, `${h.get('x-forwarded-proto')?.split(',')[0] ?? inside.protocol.slice(0, -1)}://${h.get('x-forwarded-host') ?? h.get('host') ?? inside.host}`);
  return { url, ip: h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0].trim() ?? '', request: new Request(url, r) };
}

/** Slows a robot down: says whether somebody did this too many times in an hour. Each server copy counts on its own. */
export function patience() {
  const seen = new Map<string, number[]>();
  return (key: string, max: number) => {
    const now = Date.now(), hits = (seen.get(key) ?? []).filter((t) => now - t < 3_600_000);
    if (seen.size > 5000) seen.clear();
    seen.set(key, [...hits, now]);
    return hits.length >= max;
  };
}
