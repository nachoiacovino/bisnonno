// The family's page, from the server. The account keeps its key. The comments and what goes there by hand are only for an agent the person allowed to; keeping it up to date is for every tree with a link.
import { Shared, apart, filesOf, forFamily, secret, settle, standing } from '../vault.js';
import { numbered } from '../merge.js';
import { each } from '../shared.js';
import { inside, threads } from '../talk.js';
import { MIME, Refused, kindOf } from '../tree.js';

const MAX = 1_100_000;
/** The server is stopped after five minutes, and then whatever it had sent is lost. This leaves time to finish. */
const LONG = 200_000;

/** The picture without what a phone writes in it, such as where it was taken. null when only a browser can do it right. */
export function clean(b) {
  const kind = kindOf(b);
  if (kind === 'png' || kind === 'webp') return /eXIf|EXIF|XMP |iTXt/.test(Buffer.from(b).toString('latin1')) ? null : b;
  if (kind !== 'jpg') return null;
  const out = [b.subarray(0, 2)];
  for (let at = 2; at + 4 <= b.length;) {
    if (b[at] !== 0xff) return null;
    const mark = b[at + 1], size = b.readUInt16BE(at + 2), part = b.subarray(at, at + 2 + size);
    if (mark === 0xda) { out.push(b.subarray(at)); return Buffer.concat(out); }
    // Which way is up is in there too. Without it the picture would lie on its side.
    if (mark === 0xe1 && part.subarray(4, 8).toString('latin1') === 'Exif' && turned(part.subarray(10))) return null;
    if (mark === 0xe0 || mark === 0xee || !(mark >= 0xe0 && mark <= 0xef) && mark !== 0xfe) out.push(part);
    at += 2 + size;
  }
  return null;
}
function turned(t) {
  try {
    const le = t.subarray(0, 2).toString('latin1') === 'II', n2 = (o) => (le ? t.readUInt16LE(o) : t.readUInt16BE(o)), n4 = (o) => (le ? t.readUInt32LE(o) : t.readUInt32BE(o)), at = n4(4);
    for (let i = 0; i < n2(at); i++) if (n2(at + 2 + i * 12) === 0x0112) return n2(at + 2 + i * 12 + 8) > 1;
    return false;
  } catch { return true; }
}

/** long: how long it may go on sending pictures. @param {any} how */
export function page({ db, trees, long = LONG }) {
  const via = async (what, body) => trees[what](body), open = (t) => { if (!t.share) throw new Refused('There is no family page yet. The person makes the link in the app, in "Family".'); return new Shared({ ...t.share, via }); };
  const noted = (tree, link) => db.query("update trees set share = share || '{\"hand\": true}'::jsonb where id = $1 and share->>'id' = $2", [tree, link]);
  const gone = (e) => { if (e.status === 404) throw new Refused('The family\'s link was deleted. The person can make a new one in the app.'); throw e; };
  return {
    /** What a page made by hand has, with its pictures opened. Only for an agent the person allowed to the family's page. */
    async inside(t) {
      const s = open(t), { value } = await s.open().catch(gone);
      if (!apart(value, t.share)) throw new Refused('The family\'s page already follows this tree, so there is nothing to bring in.');
      const pictures = new Map();
      await each(filesOf(value.data), 4, async (f) => { pictures.set(f, Buffer.from((await s.picture(f)).split(',')[1], 'base64')); });
      return { data: value.data, pictures };
    },
    /** Somebody put a file in a link by hand, so whatever account follows with it doesn't any more. Nobody who sends one waits for more than this, or sees it fail. owns: anybody can write any link in their own account. */
    async byHand(id, owns) {
      try {
        const { rows } = await db.query("select id, share from trees where share->>'id' = $1", [id]);
        for (const t of rows) if (owns(t.share.owner)) await noted(t.id, id);
      } catch (e) { console.error('by hand:', e.message); }
    },
    /** The conversations that wait, or all of them. Names and words are what each person wrote. */
    async comments(t, { all = false } = {}) {
      if (!t.share) return { shared: false, waiting: 0, settled: 0, comments: [], came_in: [], note: 'There is no family page yet. The person makes the link in the app, in "Family".' };
      const byRef = numbered(t.data.people), who = (ref) => byRef.has(ref) && { id: byRef.get(ref).id, name: byRef.get(ref).name }, notes = await open(t).notes().catch(gone), list = threads(notes);
      const says = (n) => ({ from: n.name, ...(who(n.who) && { is: who(n.who) }), ...(n.own && { keeps_the_tree: true }), ...(n.agent && { agent: true }), at: n.at, text: n.text });
      return {
        waiting: list.filter((x) => !x.done).length, settled: list.filter((x) => x.done).length,
        comments: list.filter((x) => all || !x.done).slice(0, 200).map((x) => ({ id: x.id, ...(who(x.first.person) && { about: who(x.first.person) }), ...(x.first.on && { on: x.first.on }), ...(x.fix && { says_something_is_wrong: true }), ...(x.done && { settled: true }), ...says(x.first), ...(x.answers.length && { answers: x.answers.map(says) }) })),
        came_in: inside(notes).map(who).filter(Boolean),
      };
    },
    /** by: the agent, which speaks with its own name. */
    async answer(t, { id, text, settled }, by) {
      const s = open(t), x = threads(await s.notes().catch(gone)).find((y) => y.id === id);
      if (!x) throw new Refused('That comment isn\'t there. read_comments has the ids.');
      await s.note({ name: by, text, person: x.first.person, to: id, agent: true, ...(settled && { is: 'done' }) }, secret());
      return settled ? 'Answered and settled. The family sees it, and if somebody answers again it opens by itself.' : 'Answered. The family sees it.';
    },
    async publish(t, { lang, title } = {}, sure = false) {
      const s = open(t), share = { ...t.share, ...(lang && { reads: lang }), ...(title?.trim() && { title: title.trim().slice(0, 80) }) }, { value } = await s.open().catch(gone);
      if (apart(value, share) && !sure) await noted(t.id, share.id);
      if (apart(value, share) && !sure) throw new Refused('The family\'s page shows a file that the person put there by hand, with things this account doesn\'t have, so it stays as it is. Ask the person which one they want. To join them, they can press "Bring everything here" in "Family", or tell you to use bring_family_page. To leave that file behind, they can press "Show my tree instead" there, which saves the file for them first.');
      const { data, todo } = forFamily(t.data, { whole: share.whole, log: t.rows, title: share.title }), up = standing(value, share), pics = {};
      const until = Date.now() + long;
      let left = 0, late = 0;
      for (const x of todo) {
        let file = up[x.key];
        if (!file) {
          if (Date.now() >= until) { late++; continue; }
          const raw = await t.readPage(x.page).catch(() => null), b = raw && clean(Buffer.from(raw));
          if (!b || b.length > MAX) { left++; continue; }
          file = await s.addPicture(`data:${MIME[kindOf(b)]};base64,${b.toString('base64')}`);
        }
        pics[x.key] = file;
        x.put(file);
      }
      await s.replace({ title: share.title, data: settle(data), account: true });
      // While something is left, the version stays behind, and the app finishes it the next time it's open.
      // Only what changed here: the person may have chosen something else about the link in the meantime.
      const next = { pics, hand: false, version: left || late ? 0 : t.version, ...(share.whole && { whole: true }), ...(lang && { reads: lang }), ...(title?.trim() && { title: share.title }) };
      await db.query("update trees set share = share || $2::jsonb where id = $1 and share->>'id' = $3", [t.id, JSON.stringify(next), share.id]);
      return `The family's page is up to date.${left ? ` ${left} ${left === 1 ? 'picture goes' : 'pictures go'} up when the person opens the app, because the browser has to make them smaller.` : ''}${late ? ` ${late} more didn't fit in one go. They go up with the next change, or when the person opens the app.` : ''}${share.whole ? '' : ' Scans and the album aren\'t there yet: the person can allow them in "Family".'}`;
    },
  };
}
