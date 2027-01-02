// The family's page goes after the account's tree by itself, from the server.
import { Refused } from '../tree.js';

/** An agent makes many changes in a row. The family's page waits until it has been quiet this long, and goes out once. */
const QUIET = 10_000;

/** rest: how it waits. @param {any} how */
export function follower({ db, online, page, rest = (ms) => new Promise((r) => { setTimeout(r, ms); }) }) {
  /** The family sees what an agent changed without anybody opening the app. It also catches up with what couldn't go out before. wait: until it goes quiet. Gives back what happened, in words, or nothing when there was nothing to send. */
  async function follow(tree, wait = true) {
    const look = async () => (await db.query("select version, share->>'id' as link, (share->>'version')::int as shown, (share->>'tried')::int as tried from trees where id = $1", [tree])).rows[0], behind = (x) => x?.link && x.shown !== x.version && x.tried !== x.version;
    const was = await look();
    if (!behind(was)) return;
    if (wait) await rest(QUIET);
    // Something else changed: whoever did that sends it.
    const now = await look();
    if (!behind(now) || now.version !== was.version) return;
    // Many can be waiting for the same one. Only the first sends it.
    if (!(await db.query("update trees set share = share || jsonb_build_object('tried', version) where id = $1 and version = $2 and share->>'id' = $3 and (share->>'tried')::int is distinct from version returning id", [tree, now.version, now.link])).rows.length) return;
    const t = await online.load(tree, { log: true });
    let said;
    try { said = await page.publish(t); } catch (e) {
      // One that was deleted, or that somebody filled by hand, stays as it is.
      if (e instanceof Refused) return e.message;
      await db.query("update trees set share = share - 'tried' where id = $1 and share->>'id' = $2", [tree, now.link]);
      throw e;
    }
    // The person changed something while it was going out, and theirs may have got there first.
    if ((await look())?.version !== t.version) await follow(tree);
    return said;
  }
  /** Whoever runs the website sends the link of an account that was left behind: the same as above, without waiting for its person or their agent to come back. */
  async function send(user) {
    const { rows: [t] } = await db.query("select t.id from trees t join users u on u.id = t.user_id where u.id = $1 and not u.uncounted and t.share->>'id' is not null", [user]);
    if (!t) throw new Refused('There is no family link to send.');
    return { said: await follow(t.id, false) ?? 'There was nothing to send. If a picture is missing, it goes up when they open the app.' };
  }
  return { follow, send };
}
