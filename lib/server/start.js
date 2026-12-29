// The link to start, by email, for somebody who found us on their phone and wants to go on at their computer.
// Anybody can type somebody else's address. So it's one email each time, always the same one, with limits, and the answer never says anything about the address:
// not whether it has an account (nobody looks), and not whether somebody asked for it before.
// The address isn't kept. In limits there's only a hash of it, until that table cleans itself.
import { FAMILY_LANGS, start as words } from '../mail.js';

/** all: the plan at Resend may stop at 100 a day, and the emails to families and the enquiries go through there too. */
export const MAX = { ip: 10, address: 2, all: 50 };
/** The box an address ends up in: a+1@ and a+2@ are the same one, so they share its limit. */
const box = (email) => { const [name, host] = email.replace(/@googlemail\.com$/, '@gmail.com').split('@'), n = name.replace(/\+.*/, ''); return `${host === 'gmail.com' ? n.replaceAll('.', '') : n}@${host}`; };

/** post: sends one email (mail.js). @param {any} how */
export function start({ door, site, post }) {
  const say = (status, error) => Response.json(error ? { error } : { ok: true }, { status, headers: { 'Cache-Control': 'no-store' } });
  /** @param {Request} request @param {string} ip */
  return async (request, ip) => {
    // Only from our own page, so no other site can have its visitors ask for us.
    if (request.headers.get('origin') !== new URL(request.url).origin) return say(403, 'send');
    const raw = await request.text().catch(() => ''), given = raw.length > 1000 ? null : (() => { try { return JSON.parse(raw); } catch { return null; } })();
    const taken = [];
    try {
      await door.limit(`start ${ip}`, MAX.ip);
      const email = door.clean(given?.email);
      // It went there twice today already. The answer is the same.
      try { taken.push(await door.limit(`start to ${box(email)}`, MAX.address, 'day')); } catch (e) { if (e.code === 'many') return say(200); throw e; }
      taken.push(await door.limit('start all', MAX.all, 'day'));
      await post({ to: [email], ...words(FAMILY_LANGS.includes(given.lang) ? given.lang : 'en', site) });
      return say(200);
    } catch (e) {
      // Nothing went out, so it doesn't count and they can try again.
      await Promise.all(taken.map((back) => back())).catch(() => {});
      if (e.code === 'email') return say(400, 'email');
      if (e.code === 'many') return say(429, 'busy');
      console.error('start:', e.message);
      return say(502, 'send');
    }
  };
}
