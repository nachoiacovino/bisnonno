import { admin } from './wired';

/** The admin's side, for whoever may see it, or null. It only looks at the cookie: an agent's token opens nothing here. */
export async function adminFor(h: Headers) {
  const desk = admin(), cookie = h.get('cookie');
  if (!desk || !cookie) return null;
  const url = new URL(`${h.get('x-forwarded-proto')?.split(',')[0] ?? 'http'}://${h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost'}/`);
  try { return (await desk.allowed(new Request(url, { headers: { cookie } }), url)) ? desk : null; } catch (e) { console.error('admin:', e); return null; }
}
