// Counts what people use, never who they are or what is in a tree. Everything goes through here, and only what is written below gets out:
// each thing has a name and a few fixed answers, so a name, an email, a link or something somebody wrote has no way to leave, not even by mistake.
// OpenPanel's own script isn't on the pages: it reads the address, and in a family's link that has the key to the tree.
import { CHOSEN, EVERY_AGENT, GUIDES, PRESSES, PROBLEM_AT, PROBLEMS, QUESTION, SETTINGS, SETUP, STOP_WHY, TABS, WHERE } from '../counting.js';
import { PROGRAMS, SIZES } from '../programs.js';
import { TOOLS } from '../tools.js';

export { agentOf, stopWhy } from '../counting.js';

const where = ['app', 'agent', 'page'], people = SIZES.map(([, x]) => x), program = PROGRAMS, why = ['not a tree', 'password', 'too big', 'another'], agent = EVERY_AGENT, tool = TOOLS.map((t) => t.name);
/** What can be counted. pages: a page can say it. The rest only our server knows. */
export const EVENTS = {
  screen_view: { pages: true },
  tree_opened: { pages: true, people, program }, tree_not_opened: { pages: true, why },
  tree_taken: { pages: true, how: ['paper', 'excel', 'csv'] },
  family_link_opened: { pages: true }, family_wrote: { pages: true },
  // Somebody on their phone wants to go on at their computer: they pressed the button, and then how the link got there.
  link_for_computer: { pages: true, how: ['asked', 'email', 'shared', 'copied'] },
  // Which tabs and buttons get used, by their names in lib/counting.js. door_opened: the page to sign in, for whoever isn't. app_opened: what somebody has when they come in, so it shows where they are when they leave.
  door_opened: { pages: true }, app_opened: { pages: true, tree: ['yes', 'no'], agent: ['yes', 'no'], link: ['yes', 'no'] },
  tab_opened: { pages: true, tab: TABS, in: WHERE }, pressed: { pages: true, button: PRESSES, in: WHERE }, setting_changed: { pages: true, what: SETTINGS, to: CHOSEN }, problem_shown: { pages: true, what: PROBLEMS, where: PROBLEM_AT },
  // On the tree's page. A link needs an account: how many asked for one without it, how many went on to get it, and how many came back with their tree. full: the account had another one.
  link_asked: { pages: true, account: ['yes', 'no'] }, tree_to_account: { pages: true, why: ['link', 'save'], step: ['going', 'full', 'arrived'] },
  account_suggested: { pages: true, how: ['shown', 'used', 'closed'] },
  start_chosen: { pages: true, how: ['file', 'agent', 'self'] }, signed_up: {}, signed_in: {}, account_deleted: {},
  tree_imported: { where, people, program }, tree_not_imported: { where, why },
  family_link_made: { pages: true, where }, family_link_joined: { where },
  // Connecting one, step by step: what they do with the instructions, an agent that has our address, the page where it asks to come in, and the answer.
  agent_setup: { pages: true, step: SETUP, guide: GUIDES }, agent_registered: { agent }, agent_question: { pages: true, step: QUESTION, agent },
  agent_asked: { agent }, agent_connected: { agent, can: ['read', 'change'], family: ['yes', 'no'] }, agent_refused: { agent }, agent_disconnected: {},
  // Once a day for each agent and tool: enough to know what's useful, without following anybody's work.
  agent_worked: { agent }, agent_used: { agent, tool }, agent_stopped: { agent, tool, why: STOP_WHY },
  parent_checked: { answer: ['proven', 'taken back'] }, people_joined: { where }, picture_added: { where }, change_undone: {}, tree_downloaded: { what: ['tree', 'with pictures', 'everything'] }, search_asked: { pages: true },
};

/** Only what the list has. null when something else is in there. */
export function allowed(name, given = {}) {
  if (!Object.hasOwn(EVENTS, name)) return null;
  const { pages, ...answers } = EVENTS[name], out = {};
  for (const [k, v] of Object.entries(given)) { if (!answers[k]?.includes(v)) return null; out[k] = v; }
  return out;
}
const plain = (x, how) => (typeof x === 'string' && how.test(x) ? x : undefined);
/** A page somebody saw: which of ours, and the site they came from. Never what comes after a # or a ?. */
function seen({ path, from, source, medium, campaign }, site) {
  const p = plain(path, /^\/(?:[a-z0-9-]{1,60}\/?){0,6}$/);
  if (!p) return null;
  const tags = Object.entries({ utm_source: source, utm_medium: medium, utm_campaign: campaign }).filter(([, v]) => plain(v, /^[\w-]{1,40}$/)).map((x) => x.join('=')).join('&'), host = plain(from, /^[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){1,5}$/);
  return { __path: `${site}${p}${tags && `?${tags}`}`, ...(host && { __referrer: `https://${host}` }) };
}

/** hash: door's, so nobody outside can work a number back. later: keeps the server up until it's sent. Without id and secret nothing is counted. @param {any} how */
export function usage({ id, secret, site, db, hash, later = () => {}, ask = fetch }) {
  const on = !!(id && secret), day = () => new Date().toISOString().slice(0, 10);
  /** The first time today. The table cleans itself. */
  const first = async (...key) => (await db.query("insert into limits (key, hour, n) values ($1, date_trunc('day', now()), 1) on conflict do nothing returning n", [hash('usage', ...key)])).rows.length > 0;
  // Whoever asks not to be followed, and robots: Vercel takes a picture of the page each time it's published.
  const quiet = (r) => r?.headers.get('sec-gpc') === '1' || r?.headers.get('dnt') === '1' || /headless|bot\b|crawl|spider|preview/i.test(r?.headers.get('user-agent') ?? '');

  async function send(name, properties, { user, request, ip, once }) {
    if (quiet(request)) return;
    // Somebody can turn it off in their settings.
    if (user) { const { rows: [u] } = await db.query('select uncounted from users where id = $1', [user]); if (!u || u.uncounted) return; }
    if (once && !(await first(day(), user, ...once))) return;
    const country = plain(request?.headers.get('x-vercel-ip-country'), /^[A-Z]{2}$/);
    // Their address never leaves. In its place goes a number that changes every day, only to tell one visit from another.
    const visit = request ? hash('visit', day(), ip ?? '').slice(0, 32) : 'server';
    const r = await ask('https://api.openpanel.dev/track', {
      method: 'POST', signal: AbortSignal.timeout(5000),
      headers: { 'Content-Type': 'application/json', 'openpanel-client-id': id, 'openpanel-client-secret': secret, 'User-Agent': request?.headers.get('user-agent')?.slice(0, 400) || 'bisnonno/1.0' },
      body: JSON.stringify({ type: 'track', payload: { name, ...(user && { profileId: hash('counted', user).slice(0, 24) }), properties: { ...properties, ...(country && { country }), __ip: visit, __geo: false } } }),
    });
    await r.body?.cancel();
    if (!r.ok) console.error('usage said', r.status);
  }
  /** Counts something. Nobody waits for it, and nothing breaks if it fails. who: user, and the request when there is one. once: only the first time today. */
  function count(name, given, who = {}) {
    if (!on) return;
    const properties = allowed(name, given);
    if (!properties) return console.error('usage: not on the list:', Object.hasOwn(EVENTS, name) ? name : 'something');
    later(send(name, properties, who).catch((e) => console.error('usage:', e.name)));
  }
  /** What a page says. It can only say what the list lets a page say, and nobody's account goes with it. */
  function fromPage(said, { request, ip }) {
    if (!on || !said || typeof said !== 'object') return;
    const { name, path, from, source, medium, campaign, ...given } = said;
    if (!Object.hasOwn(EVENTS, name) || !EVENTS[name].pages) return;
    const page = seen({ path, from, source, medium, campaign }, site), properties = allowed(name, given);
    if (page && properties) later(send(name, { ...properties, ...page }, { request, ip }).catch((e) => console.error('usage:', e.name)));
  }
  return { count, fromPage };
}
