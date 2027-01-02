// A page only for whoever runs the website: who has an account and what each one got done. It's for looking, so nothing in here writes (what it can change is apart, in research.js):
// everything is read in a transaction where the database itself refuses to change anything.
// Who can see it is a setting (ADMIN_EMAIL), and without it nobody can. For everybody else these addresses don't exist (proxy.ts).
import { createHash } from 'node:crypto';
import { kindOf } from '../tree.js';
import { forFamily } from '../vault.js';
import { HIDDEN as HEADERS, picture as show } from './answers.js';
import { light, readBlob, unpack, unsqueeze } from './packed.js';
import { MARK } from './research.js';

const plain = (email) => String(email ?? '').trim().toLowerCase();

/**
 * who: says whose account a request comes from (online.js). email: the only account that gets in. ours: other accounts of the house, with commas between them, which don't count in the totals.
 * @param {any} how
 */
export function admin({ db, blobs, who, email, ours }) {
  const only = plain(email), house = new Set([only, ...String(ours ?? '').split(',').map(plain)].filter(Boolean));
  const reading = (work) => db.tx(async (q) => { await q('set transaction read only'); return work(q); });

  /** Only that account, and only when it comes in with Google: a link made by hand for the same address isn't enough. */
  async function allowed(request, url = new URL(request.url)) {
    if (!only) return false;
    const me = await who(request, url);
    return !!me && plain(me.email) === only && (await db.query('select 1 from users where id = $1 and google is not null', [me.id])).rows.length === 1;
  }

  /** Everybody, the newest first. Whoever turned counting off is only here as an account: the rest of theirs isn't even asked for. */
  const accounts = () => reading(async (q) => {
    const { rows: users } = await q(`select u.id, u.email, u.google is not null as google, u.made, u.uncounted, case when not u.uncounted then u.seen end as seen, t.id as tree, t.changed, t.share->>'id' as link, t.share->>'owner' as owner, t.share->'hand' is distinct from 'true'::jsonb and (t.share->>'version')::int is distinct from t.version and (t.share->>'tried')::int is distinct from t.version as behind, t.data ? 'packed' as packed, t.data->>'at' as at, (t.data->>'n')::int as n, t.data->>'file' as file_meta,
      case when jsonb_typeof(t.data->'people') = 'object' then array(select jsonb_object_keys(t.data->'people')) end as people,
      case when jsonb_typeof(t.data->'sources') = 'object' then (select max(substring(s.value->>'says' from '^Imported on ([0-9-]{10})')) from jsonb_each(t.data->'sources') s where s.value->>'kind' = 'file') end as file
      from users u left join trees t on t.user_id = u.id and not u.uncounted order by u.made desc, u.id`);
    for (const u of users) {
      if (u.at) {
        const b = await blobs.get(u.at);
        if (b) {
          const d = JSON.parse(unsqueeze(b));
          u.people = Object.keys(d.people ?? {});
          u.file = u.file_meta ?? Object.values(d.sources ?? {}).map((s) => s.kind === 'file' && /^Imported on (\d{4}-\d\d-\d\d)/.exec(s.says)?.[1]).filter(Boolean).sort().at(-1) ?? null;
        } else {
          u.people = Array.from({ length: u.n ?? 0 }, (_, i) => String(i));
          u.file = u.file_meta ?? null;
        }
      } else if (u.packed) {
        const d = JSON.parse(unpack((await q('select data from trees where id = $1', [u.tree])).rows[0].data));
        u.people = Object.keys(d.people ?? {});
        u.file = Object.values(d.sources ?? {}).map((s) => s.kind === 'file' && /^Imported on (\d{4}-\d\d-\d\d)/.exec(s.says)?.[1]).filter(Boolean).sort().at(-1) ?? null;
      }
    }
    const ids = users.filter((u) => u.tree).map((u) => u.tree), by = (rows, k) => new Map(rows.map((r) => [r[k], r]));
    const pictures = by((await q('select tree_id, count(*)::int as n from pages where tree_id = any($1) group by 1', [ids])).rows, 'tree_id');
    const { rows: agents } = await q('select a.user_id, a.name, a.can, a.made, a.used from agents a join users u on u.id = a.user_id where not u.uncounted order by a.made');
    const { rows: did } = await q("select tree_id, who is null as person, (count(*) filter (where what not in ('log_search', 'import', 'import_tree')))::int as changes, (count(*) filter (where what = 'log_search'))::int as searches, max(at) as last from changes where tree_id = any($1) and agent is distinct from $2 group by 1, 2", [ids, MARK]);
    // What we added for them (research.js) isn't something that they got done.
    const added = by((await q('select tree_id, count(*)::int as n from changes where tree_id = any($1) and agent = $2 group by 1', [ids, MARK])).rows, 'tree_id');
    // Whether we may add is for everybody, also for whoever turned counting off: without it there's no way to see that they said no.
    const may = by((await q('select distinct on (user_id) user_id, is_on, ours, why, at from research order by user_id, id desc')).rows, 'user_id');
    // Who was added since the last file came in: the first thing that happened to them after it is that they appeared. unsure: a change so big that what was in it isn't kept.
    const files = by((await q(`with came as (select distinct on (tree_id) tree_id, id, at from changes where tree_id = any($1) and what in ('import', 'import_tree') and undone is null order by tree_id, id desc),
      touched as (
        select c.tree_id, c.id, x->>'key' as key, x->'was' = 'null'::jsonb as is_new
        from came join changes c on c.tree_id = came.tree_id and c.id > came.id
        cross join lateral jsonb_array_elements(c.patch) x
        where jsonb_typeof(c.patch) = 'array' and x->>'part' = 'people'
        union all
        select c.tree_id, c.id, x->>0 as key, (x->>1)::boolean as is_new
        from came join changes c on c.tree_id = came.tree_id and c.id > came.id
        cross join lateral jsonb_array_elements(c.patch->'people') x
        where jsonb_typeof(c.patch) = 'object' and jsonb_typeof(c.patch->'people') = 'array'
      )
      select came.tree_id, came.at, exists (select 1 from changes c where c.tree_id = came.tree_id and c.id > came.id and c.patch is null) as unsure,
      array(select f.key from (select distinct on (t.key) t.key, t.is_new from touched t where t.tree_id = came.tree_id order by t.key, t.id) f where f.is_new) as fresh from came`, [ids])).rows, 'tree_id');
    // A family's page keeps one mark for each browser that wrote on it or said who it is. The words are locked and stay where they are: this only counts the marks.
    const links = by((await q(`select substring(s.path from '^trees/(.+)[.]json$') as id, b.m->>'owner' as owner, b.m->>'made' as made, n.* from shared s cross join lateral (select s.body::jsonb as m) b
      cross join lateral (select count(distinct x->>'by')::int as people, count(*)::int as notes, max(x->>'at') as last from jsonb_array_elements(b.m->'notes') x where x->'own' is null) n where s.path = any($1)`, [users.filter((u) => u.link).map((u) => `trees/${u.link}.json`)])).rows, 'id');
    const { rows: [{ n: every }] } = await q("select count(*)::int as n from shared where path like 'trees/%.json'");

    let theirs = 0;
    const list = users.map((u) => {
      const r = may.get(u.id), base = { id: u.id, email: u.email, google: u.google, made: u.made, ours: house.has(plain(u.email)), ...(r && { research: { on: r.is_on, ours: r.ours, why: r.why, at: r.at } }) };
      if (u.uncounted) return { ...base, quiet: true };
      const l = links.get(u.link), f = files.get(u.tree), here = new Set(u.people), mine = did.find((x) => x.tree_id === u.tree && x.person), agent = did.find((x) => x.tree_id === u.tree && !x.person);
      // Anybody can write any link in their own account, so it only counts when it really is theirs.
      const own = !!l && !!u.owner && createHash('sha256').update(u.owner).digest('hex') === l.owner;
      if (own) theirs++;
      const we = added.get(u.tree)?.n ?? 0, onlyUs = we > 0 && !mine && !agent && !f && !u.file;
      return {
        ...base, seen: u.seen, ...(we && { we, onlyUs }), changed: here.size ? u.changed : null, people: here.size, pictures: pictures.get(u.tree)?.n ?? 0,
        file: f ? { at: f.at, added: f.unsure ? null : f.fresh.filter((k) => here.has(k)).length } : u.file ? { at: u.file, added: null } : null,
        // relatives: null when it can't be known.
        link: u.link ? { gone: !l, made: own ? l.made : null, relatives: own ? l.people : null, notes: own ? l.notes : null, last: own ? l.last : null, behind: own && u.behind } : null,
        agents: agents.filter((a) => a.user_id === u.id).map((a) => ({ name: a.name, can: a.can.split(' ').filter(Boolean), made: a.made, used: a.used })),
        did: { changes: mine?.changes ?? 0, searches: mine?.searches ?? 0 }, agentDid: { changes: agent?.changes ?? 0, searches: agent?.searches ?? 0, last: agent?.last ?? null },
        stuck: !here.size ? 'empty' : onlyUs ? null : !agents.some((a) => a.user_id === u.id) ? 'no agent' : null,
      };
    });
    const others = list.filter((x) => !x.ours), open = others.filter((x) => !x.quiet), many = (test) => open.filter(test).length;
    return {
      list, totals: { accounts: others.length, quiet: others.length - open.length, trees: many((x) => x.people && !x.onlyUs), files: many((x) => x.file), shared: many((x) => x.link && !x.link.gone), joined: many((x) => x.link?.relatives), agents: many((x) => x.agents.length), empty: many((x) => x.stuck === 'empty'), alone: many((x) => x.stuck === 'no agent') },
      // Links that aren't an account's. They're locked, so all there is to know is how many.
      loose: every - theirs,
    };
  });

  /** Whose tree it is, or null when there's none to look at. */
  const about = (id) => reading(async (q) => (await q("select u.email from users u join trees t on t.user_id = u.id where u.id = $1 and not u.uncounted and (coalesce((t.data->>'n')::int, 0) > 0 or (jsonb_typeof(t.data->'people') = 'object' and t.data->'people' is distinct from '{}'::jsonb) or t.data ? 'packed')", [id])).rows[0] ?? null);

  /** The tree without the details of whoever may be alive, like on a family's page, and with all its scans and photos. Not from their link, which most people don't have. */
  const tree = (id) => reading(async (q) => {
    const { rows: [t] } = await q("select t.id, t.data, t.share->>'title' as title from trees t join users u on u.id = t.user_id where u.id = $1 and not u.uncounted", [id]);
    if (!t) return null;
    const family = JSON.parse(await readBlob(blobs, t.data)), log = (await q("select entry from log where tree_id = $1 and entry->>'type' = 'search' order by id desc limit 5000", [t.id])).rows.map((r) => r.entry).toReversed(), there = new Set((await q('select id from pages where tree_id = $1', [t.id])).rows.map((r) => r.id));
    const { data, todo } = forFamily(family, { whole: true, log, title: t.title || family.title });
    for (const x of todo) if (there.has(x.page)) x.put(x.page);
    for (const p of Object.values(data.people)) if (!there.has(p.photo)) delete p.photo;
    if (data.pictures) data.pictures = data.pictures.filter((x) => x.file);
    return data;
  });
  const picture = async (id, page) => {
    const t = await reading(async (q) => (await q('select p.tree_id from pages p join trees t on t.id = p.tree_id join users u on u.id = t.user_id where u.id = $1 and p.id = $2 and not u.uncounted', [id, page])).rows[0]);
    return t ? blobs.get(`pages/${t.tree_id}/${page}`) : null;
  };

  const no = () => new Response(null, { status: 404, headers: HEADERS });
  /** What the page asks for once it's open. path: what comes after /api/admin/. */
  async function handle(request, path, url = new URL(request.url)) {
    try {
      if (request.method !== 'GET' || !(await allowed(request, url))) return no();
      const [what, id, file, ...more] = path.replace(/\/$/, '').split('/');
      if (what === 'tree' && id && file === undefined) { const t = await tree(id); return t ? light(request, JSON.stringify(t), { ...HEADERS, 'Content-Type': 'application/json' }) : no(); }
      const page = what === 'picture' && !more.length && /^(g\d+)-(\w+)$/.exec(file ?? ''), b = page && await picture(id, `${page[1]}.${page[2]}`), kind = b && kindOf(b);
      return kind && kind !== 'pdf' ? show(b, HEADERS) : no();
    } catch (e) { console.error('admin:', e); return new Response(null, { status: 500, headers: HEADERS }); }
  }
  return { allowed, accounts, about, tree, handle };
}
