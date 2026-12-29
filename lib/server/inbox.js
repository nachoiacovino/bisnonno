// Messages for whoever runs this, from the website around the app. Only the website can leave one: it has the same INBOX_KEY. They always go to the one address in ASK_TO, so nobody can use this to write to others.
import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (x) => createHash('sha256').update(String(x)).digest();
const text = (x, max) => (typeof x === 'string' && x.trim() && x.length <= max ? x : null);

/** key: what the website has to say. to: where they arrive. post: sends one (mail.js). */
export function inbox({ key, to, post }) {
  const no = (status) => Response.json({ ok: false }, { status, headers: { 'Cache-Control': 'no-store' } });
  return async (request) => {
    if (!key || key.length < 32 || !to) return no(404);
    const given = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
    if (!given || !timingSafeEqual(digest(given), digest(key))) return no(401);
    const raw = await request.text().catch(() => ''), m = raw.length > 20_000 ? null : (() => { try { return JSON.parse(raw); } catch { return null; } })();
    const subject = text(m?.subject, 300), words = text(m?.text, 10_000), back = text(m?.reply_to, 254);
    if (!subject || /[\r\n]/.test(subject) || !words || !back || !/^[^\s@<>,;:"]+@[^\s@<>,;:"]+$/.test(back)) return no(400);
    try { await post({ to: [to], reply_to: back, subject, text: words }); return Response.json({ ok: true }); } catch (e) { console.error('inbox:', e.message); return no(502); }
  };
}
