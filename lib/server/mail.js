// An email to whoever keeps a tree, when their family writes on its page.
// It never says who wrote or what: the comment is locked with the key in the link, and it stays that way. It only says that something is waiting.
import { FAMILY_LANGS, words } from '../mail.js';

/** post: sends one email. site: ours. later: keeps the server up until it's sent. @param {any} how */
export function mail({ db, door, site, post, later = () => {} }) {
  const stop = (user) => `${site}/api/mail/?${new URLSearchParams({ who: user, key: door.hash('no mail', user) })}`;

  /** id: the shared tree. owns: whether an account's copy of the link really is the owner's, because anybody can write any link in their own account. */
  async function tell(id, owns) {
    const { rows } = await db.query("select user_id, share from trees where share->>'id' = $1", [id]);
    for (const { user_id: user, share } of rows) {
      if (!owns(share.owner)) continue;
      // One email until they come and look, or once a day if they don't. In a single step, so ten comments at once are still one email.
      const { rows: [to] } = await db.query("update users set mailed = now() where id = $1 and not unmailed and (mailed is null or mailed < seen or mailed < now() - interval '1 day') returning email", [user]);
      if (!to) continue;
      const lang = FAMILY_LANGS.includes(share.lang) ? share.lang : 'en';
      try {
        await post({ to: [to.email], ...words(lang, `${site}/app/#family`), headers: { 'List-Unsubscribe': `<${stop(user)}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } });
      } catch (e) {
        // It didn't go, so the next comment tries again.
        await db.query('update users set mailed = null where id = $1', [user]);
        throw e;
      }
    }
  }
  return {
    /** Nobody who comments waits for this, or sees it fail. */
    wrote: (id, owns) => later(tell(id, owns).catch((e) => console.error('mail:', e.message))),
    /** The button that Gmail and others put next to the sender. */
    async stop(user, key) {
      if (typeof user !== 'string' || typeof key !== 'string' || !door.same(key, door.hash('no mail', user))) return false;
      await db.query('update users set unmailed = true where id = $1', [user]);
      return true;
    },
  };
}
/** Resend. from: our address there. */
export const resend = ({ key, from, ask = fetch }) => async (email) => {
  if (!key || !from) throw new Error('email is not set up');
  const r = await ask('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, ...email }), signal: AbortSignal.timeout(10_000) });
  await r.body?.cancel();
  if (!r.ok) throw new Error(`Resend said ${r.status}`);
};
