// What the app knows and what can be done with it, on this computer or on the website. The screens are next to this.
import { GRADES } from '@/components/tree/bits';
import { ask, asUrl, bytes, isTree, pressed, shrink, used } from '@/lib/browser';
import { PROBLEMS } from '@/lib/counting.js';
import { plain } from '@/lib/plain.js';
import { sureOf } from '@/lib/proof.js';
import { inTongue } from '@/lib/said.js';
import { lang, sayIn } from '@/lib/say';
import { createStore, once } from '@/lib/store';
import type { Family, Grade, Link, Picture, Report, Source } from '@/lib/types';
import { closeAll } from '@/lib/windows';
import { lang as chosen, online as onlineWords, t as words } from '@/lib/words.js';

export interface Message { role: 'user' | 'assistant'; text: string; pages?: string[] }
export interface Looked { type: 'search' | 'second'; place?: string; record?: string; years?: string; target?: string; read?: string; result: string; control?: string; child?: string; parent?: string; saw?: unknown; says?: string }
interface Account { mode?: 'plan' | 'key' | null; email?: string; planRefused?: boolean; welcomed?: boolean; model?: string; counted?: boolean; mailed?: boolean; research?: Research }
/** Whether we may add to their tree (lib/server/research.js). ours: we turned it on or off. news: we turned it on and they don't know yet. last: when we last went in. */
export interface Research { on: boolean; ours?: boolean; why?: string; at?: string; news?: { why: string; at: string }; last?: string }
/** The family's link, as the account keeps it. */
export interface FamilyLink { id: string; key: string; owner: string; title: string; /** The app's, when they made it. */ lang?: string; /** What the link opens in. */ reads?: string; pics?: Record<string, string>; version?: number; whole?: boolean; /** It shows a file put there by hand, so it doesn't follow the account. */ hand?: boolean }
export interface Kept { demo?: boolean; folder?: string; account: Account; busy: boolean; family: Family; chat: Message[]; log: Looked[]; share?: FamilyLink | null; version?: number; agents?: number }
/** chat: the conversation on this computer, and the person's own agent on the website. family: what the family wrote, which opens from the top. */
export type Tab = 'chat' | 'tree' | 'relatives' | 'map' | 'pictures' | 'stories' | 'todo' | 'family';
export type Code = Error & { code?: string };

/** What changes between this computer and the website. */
export interface Host {
  online: boolean;
  at: (path: string) => string;
  /** Makes a file ready to send. */
  pack?: (f: File, tell: (x: string) => void) => Promise<Record<string, unknown>>;
  /** One file, the way this place wants it in a message. */
  sent?: (b: Blob) => Promise<Record<string, unknown>>;
  /** Something was asked for. Nobody tells the website's page that it changed anything. */
  did?: (path: string) => void;
  /** Says yes when it takes care of an error. */
  failed?: (e: Code) => boolean;
  changed?: () => void;
}
export type Heard = { type: 'text'; delta: string } | { type: 'doing'; what: string; detail?: string } | { type: 'notice'; code: string } | { type: 'problem'; code?: string; message: string } | { type: 'lost' | 'back' | 'tree' | 'chat' | 'account' };

interface State {
  s: Kept | null; tab: Tab; picked: string | null; spot: string | null; look: { list: Picture[]; i: number } | null;
  /** What it's saying and doing right now. */
  live: { text: string; doing: string } | null;
  waiting: boolean; note: string | null; files: { type: string; url: string }[]; draft: string;
  /** Goes up when somebody should be able to write straight away. */
  ready: number;
  /** A file arrived: what was in it. */
  found: Report | null;
  /** A file is waiting for a yes, because it would replace the tree. */
  asks: File | null;
  limit: boolean; welcome: boolean; broken: string | null;
}
export const app = createStore<State>({ s: null, tab: 'tree', picked: null, spot: null, look: null, live: null, waiting: false, note: null, files: [], draft: '', ready: 0, found: null, asks: null, limit: false, welcome: false, broken: null });
const { get, set } = app;

export let host: Host = { online: false, at: (p) => p };
/** The words of the app. The website changes a few. */
export let t = words as Record<string, never> & typeof words;
export const kept = () => { const { s } = get(); if (!s) throw new Error('Not loaded yet'); return s; };
/** The tree on screen: in the language of the app, where the tree has it. What is shared or counted is always the one that came. */
export const read = once((family: Family) => inTongue(family, lang));

const narrow = '(max-width: 800px)';
const isPhone = () => matchMedia(narrow).matches;
export const phone = { subscribe: (f: () => void) => { const m = matchMedia(narrow); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, get: isPhone };
/** On a phone there's room for one thing at a time, so the chat is one more tab. On a bigger screen it's always there. The website has no chat: that tab is about the person's own agent. */
export const chatIsTab = (small: boolean) => small || host.online;
export const tabNow = (tab: Tab, small: boolean): Tab => (tab === 'chat' && !chatIsTab(small) ? 'tree' : tab);
/** Where the chat is, on a phone, because that's where it says what's going on. */
const toChat = () => (isPhone() && !host.online ? { tab: 'chat' as const } : {});

export async function api<V = Record<string, unknown>>(path: string, body?: unknown): Promise<V> {
  let r: Response;
  try { r = await ask(host.at(path), body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined); } catch { throw Object.assign(new Error(t.lost), { code: 'lost' }); }
  const said: unknown = await r.json().catch(() => null), j = (said ?? {}) as V & { code?: string; message?: string }, known = t.errors as Record<string, string>;
  if (!r.ok) throw Object.assign(new Error(known[j.code ?? ''] ?? plain(j.message, lang) ?? t.lost), { code: j.code });
  // An answer nobody can read isn't an empty tree.
  if (!said) throw Object.assign(new Error(t.lost), { code: 'lost' });
  if (body) host.did?.(path);
  return j;
}
/** The answer as it comes, for files. */
export async function answered(path: string) { const r = await ask(host.at(path)); if (!r.ok) throw new Error(String(r.status)); return r; }
function trouble(e: unknown, where = 'app') {
  const { code = '', message } = e as Code;
  used('problem_shown', { what: PROBLEMS.includes(code) ? code : 'another', where });
  set({ waiting: false });
  if (/usage_limit_exceeded|insufficient_quota/.test(code)) return set({ live: null, limit: true });
  set({ note: (t.errors as Record<string, string>)[code] ?? plain(message, lang) ?? null, ...(get().s && toChat()) });
}
export const go = (work: Promise<unknown>, where = 'app') => { void work.catch((e: unknown) => trouble(e, where)); };

export const turn = (tab: Tab) => set({ tab, picked: null, spot: null, look: null });
/** In the list of relatives they open next to it. From anywhere else, in the tree. */
export const see = (id: string | null) => { if (id) pressed('person'); set({ tab: get().tab === 'relatives' ? 'relatives' : 'tree', picked: id, look: null }); };
export const toMap = (spot: string | null) => { if (spot) pressed('place'); set({ tab: 'map', spot, look: null }); };

/** Parents that an agent thinks the person can prove now, or should look at again. */
export const waitingFor = (f: Family) => f.links.filter((l) => asksAbout(l));
/** What an agent says about a link, for the person to decide. */
export const asksAbout = (l: Link): [string, string] | null => (l.doubted || l.grade === 'proven' ? (l.doubted ? [t.doubt(l.doubted.by), l.doubted.why] : null) : l.grade === 'probable' && l.proposed ? [t.ready(l.proposed.by), l.proposed.why] : null);
export const gradeName = (l: Link) => { const sure = sureOf(l); return sure === 'family' ? GRADES(sure) : (t[sure as Grade] as string); };
/** A source as something to look at big. */
export const asPicture = (s: Source): Picture => ({ paper: s.id, page: s.page, marks: s.marks, title: plain(s.title, lang), text: plain(s.says, lang), people: [] });

/** Somebody's tree from another program. */
export async function bringTree(f: File, replace = false) {
  closeAll();
  set({ asks: null, found: null });
  if (!isTree(f)) { used('problem_shown', { what: 'wrong file', where: 'import' }); return set({ note: t.wrongFile }); }
  if (kept().family.root && !replace) return set({ asks: f });
  set({ note: t.bringing, ...toChat() });
  try {
    const r = await api<Report>('/api/import', { ...(host.pack ? await host.pack(f, (x) => set({ note: `${t.bringing} ${x}` })) : { file: await bytes(f) }), name: f.name, replace });
    set({ note: null, picked: null, tab: 'tree' });
    await load();
    set({ found: r });
  } catch (e) { set({ note: null }); trouble(e, 'import'); }
}
/** Pages, pictures or a whole tree, however they arrive: chosen, pasted or dropped. */
export async function take(list: Iterable<File>) {
  const all = [...list], tree = all.find(isTree);
  set({ note: null });
  if (tree) return bringTree(tree);
  if (!kept().account.mode) return host.online ? set({ note: t.wrongFile }) : undefined;
  for (const f of all.slice(0, 6 - get().files.length)) {
    if (!/^(image\/(png|jpeg|webp|gif)|application\/pdf)$/.test(f.type) || f.size > 12 * 1024 * 1024) { set({ note: t.files }); continue; }
    set({ files: [...get().files, { type: f.type, url: await asUrl(f) }] });
  }
  set({ ready: get().ready + 1 });
}
export async function send(text: string) {
  const { live, files, s } = get();
  if (live || !s || (!text.trim() && !files.length)) return;
  set({ note: null, live: { text: '', doing: '' }, draft: '', files: [], s: { ...s, chat: [...s.chat, { role: 'user', text, pages: [] }] }, ...toChat() });
  try { await api('/api/chat', { text, files: files.map((f) => f.url.split(',')[1]) }); } catch (e) { set({ live: null, draft: text, files, s: { ...kept(), chat: kept().chat.slice(0, -1) } }); trouble(e); }
}
export const stop = () => go(api('/api/stop', {}));
export function reread(l: Link) { set({ live: { text: '', doing: `${t.doing.second_reading}…` }, ...toChat() }); go(api('/api/reread', { child: l.child, parent: l.parent })); }
export async function login() {
  // Opened before asking for the address, or the browser blocks it as a pop-up.
  const w = window.open('', '_blank');
  set({ note: null });
  try { const { url } = await api<{ url: string }>('/api/login', {}); set({ waiting: true }); if (w) { w.opener = null; w.location = url; } else location.href = url; } catch (e) { w?.close(); trouble(e); }
}
/** On this computer a file goes inside the message. */
const inside = async (b: Blob) => ({ file: await bytes(b) });
export async function setPhoto(id: string, f: File | null) { set({ note: null }); await api('/api/photo', { id, ...(f ? await (host.sent ?? inside)(await shrink(f, 1000)) : { file: null }) }); }

/** Two people who are one. Whoever sees it can take it back: online it's in the history, and on this computer the server remembers the last one. */
export const joiner = {
  async merge(keep: string, drop: string) {
    await api('/api/merge', { keep, drop });
    app.set({ picked: get().picked === drop ? keep : get().picked });
    if (!host.online) return async () => { await api('/api/unmerge', {}); };
    const { changes } = await api<{ changes: { id: number; what: string; can?: boolean }[] }>('/api/changes').catch(() => ({ changes: [] })), last = changes[0];
    return last?.what === 'merge' && last.can ? async () => { await api('/api/undo', { id: last.id }); } : undefined;
  },
  async apart(a: string, b: string) { await api('/api/apart', { a, b }); },
  say: (e: unknown) => (e as Error).message,
};

export async function load() {
  const first = !get().s, s = await api<Kept>('/api/state');
  // It opens where there's something to see: the tree, or how to start one. A phone also opens in a conversation that is going.
  set({ s, ...(s.busy && !get().live && { live: { text: '', doing: '' } }), ...(first && (host.online ? !s.family.root : isPhone() && (!s.family.root || s.busy || s.chat.length)) && { tab: 'chat' as const }) });
  host.changed?.();
}
/** Something happened: the answer grew, the tree changed, it stopped. */
export async function heard(e: Heard) {
  const live = get().live ?? { text: '', doing: '' };
  if (e.type === 'text') set({ live: { text: live.text + e.delta, doing: '' } });
  else if (e.type === 'doing') {
    let what = e.detail;
    try { what = new URL(what ?? '').hostname; } catch { /* not an address */ }
    set({ live: { ...live, doing: `${(t.doing as Record<string, string>)[e.what] ?? t.thinking}${what ? `: ${String(what).slice(0, 80)}` : '…'}` } });
  } else if (e.type === 'notice') set({ note: (t.notice as Record<string, string>)[e.code] });
  else if (e.type === 'problem') { set({ live: null }); trouble(e); } else if (e.type === 'lost') { if (get().s) set({ note: t.lost }); } else if (e.type === 'back') { set({ note: null }); go(load()); } else {
    const before = get().s?.account.mode, s = await api<Kept>('/api/state').catch(() => get().s);
    if (!s) return;
    const joined = e.type === 'account' && !before && s.account.mode === 'plan' && !s.account.welcomed;
    set({ s, ...(!s.busy && { live: null }), ...(e.type === 'account' && { waiting: false }), ...(joined && { welcome: true }) });
    if (joined) go(api('/api/welcomed', {}));
    host.changed?.();
  }
}
/** Starts it on this computer or on the website. */
export function start(where: Host) {
  host = where;
  sayIn(chosen as 'en');
  if (host.online) t = { ...t, ...onlineWords } as typeof t;
  document.documentElement.lang = lang;
  return load().catch((e: unknown) => { if (!host.failed?.(e as Code)) set({ broken: (e as Error).message }); });
}
