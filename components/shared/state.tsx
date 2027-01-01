// The family tree page: opens a file here, takes it to an account when asked to, and opens the links of shared trees. What it knows and what can be done with it. The screens are next to this.
import { asUrl, counted, kindOf, mem, shrink } from '@/lib/browser';
import { freshTree } from '@/lib/fan.js';
import { relation } from '@/lib/kin.js';
import { keyOf, whoIs } from '@/lib/people';
import { size, whyNot } from '@/lib/programs.js';
import { plain } from '@/lib/plain.js';
import { withScans } from '@/lib/proof.js';
import { inTongue } from '@/lib/said.js';
import { lang, sayIn, T, upper } from '@/lib/say';
import { PAGES, type Shared } from '@/lib/shared-tree';
import { createStore, once } from '@/lib/store';
import { ready } from './parts';
import type { Family, Lang, NewNote, Note, Person, Picture, Report } from '@/lib/types';
import { type Did, leave, taken, waiting, type Waiting, type Why } from '@/lib/waiting';

export type View = 'check' | 'tree' | 'relatives' | 'map' | 'pictures' | 'stories' | 'questions';
type Files = Map<string, Uint8Array<ArrayBuffer>>;
interface Known { id: string; key: string; owner?: string; title: string }
/** Who came in on this browser, and how many people the tree in their account has. */
export interface Who { email: string | null; people: number }
type Failure = Error & { status?: number };

interface State {
  /** The tree as it came. What's on screen is the same one in the language of whoever is reading, so it's never what gets saved. */
  raw: Family | null;
  title: string; shared: Shared | null; notes: Note[]; view: View;
  /** Somebody, a place ("place P1"), or all the comments ("all"). */
  side: string | null;
  look: { list: Picture[]; i: number } | null;
  invented: boolean; files: Files;
  /** Who the tree starts from for everybody. */
  start: string | null;
  /** Who it starts from right now, for whoever is looking. */
  root: string | null;
  /** This link holds a file put there by hand, so an account must not write over it. */
  kept: boolean;
  /** Who is looking, once they've said so. Only this browser knows. '' is somebody who only wants to look. */
  me: string | undefined;
  /** The account behind this link changes the tree, so nothing is merged here. */
  account: boolean;
  /** The file it came from, and what was put right since, for taking the tree to an account. */
  file: File | null; did: Did[];
  /** undefined until we ask. */
  who?: Who;
  /** Only for looking: nothing here can be changed, shared or taken away. It says where its pictures are. */
  only: ((file: string) => string) | null;
  problem: string; mine: Known[]; asking: boolean;
}
const NOTHING = { raw: null, title: '', shared: null, notes: [], view: 'tree', side: null, look: null, invented: false, files: new Map(), start: null, root: null, kept: false, me: undefined, account: false, asking: false, file: null, did: [], only: null } satisfies Partial<State>;
export const store = createStore<State>({ ...NOTHING, problem: '', mine: [] });
const { get, set } = store;

const translated = once((raw: Family) => inTongue(raw as never, lang) as Family);
let last: { from: Family; root: string | null; is: Family } | null = null;
/** The tree on screen: in the reader's language, and starting from whoever it should. */
export function familyOf({ raw, root }: Pick<State, 'raw' | 'root'>): Family | null {
  if (!raw) return null;
  if (last?.from !== raw || last.root !== root) last = { from: raw, root, is: { ...translated(raw), root } };
  return last.is;
}
const family = () => { const f = familyOf(get()); if (!f) throw new Error('No tree is open'); return f; };
const shared = () => { const s = get().shared; if (!s) throw new Error('No tree is shared'); return s; };

/** A family's link always goes to the tree's own page, wherever the file was opened. */
export const base = () => location.origin + PAGES[lang];
const page = () => location.origin + location.pathname;
const known = () => mem.get<Known[]>('trees', []);
const writer = async () => { let w = mem.get('writer', ''); if (!w) { w = (await ready.vault()).secret(); mem.set('writer', w); } return w; };
/** In the invented family anybody can write. It stays on the page until it's closed. */
const TRIED = 'tried-';
export const wrote = (id: string) => id.startsWith(TRIED) || mem.get<string[]>('wrote', []).includes(id);
export const myName = () => mem.get('name', '');

export const meIn = (s: State) => { const f = familyOf(s); return f && s.me ? whoIs(f, s.me) : undefined; };
export const hasParents = (f: Family, id: string) => f.links.some((l) => l.child === id && l.grade !== 'lead');
/** The tree starts from whoever is looking, if their parents are in it. */
const rootFor = (raw: Family, start: string | null, me?: string) => { const p = me ? whoIs(raw, me) : undefined; return p && hasParents(raw, p.id) ? p.id : start && raw.people[start] ? start : raw.root; };
/** How they're related to whoever is looking. Until we know who that is, only what makes sense for everybody. */
export const kinOf = (p: Person) => upper(relation(family() as never, meIn(get())?.id ?? get().root, p.id, lang, { bare: !meIn(get()) } as never) as string | null);

/** What went wrong, for people. */
export const say = (e: unknown) => {
  const { message, status } = e as Failure;
  return /too many pictures/.test(message) ? T('A tree can have up to 1,200 pictures.', 'Un árbol puede tener hasta 1200 imágenes.', 'В древе может быть не больше 1200 изображений.', 'Uma árvore pode ter até 1200 imagens.', 'Ein Stammbaum kann bis zu 1200 Bilder haben.')
    : status === 0 ? T('You seem to be offline.', 'Parece que no hay conexión.', 'Похоже, нет интернета.', 'Parece que você está sem internet.', 'Du scheinst offline zu sein.')
    : status === 401 ? T('Sign in first, and then make the link.', 'Entrá primero, y después creá el enlace.', 'Сначала войдите, потом создайте ссылку.', 'Entre primeiro e depois crie o link.', 'Melde dich zuerst an und erstelle dann den Link.')
    : status === 429 ? T('Too many in an hour. Try again later.', 'Demasiados en una hora. Probá más tarde.', 'Слишком много за час. Попробуйте позже.', 'Muitos em uma hora. Tente mais tarde.', 'Zu viele in einer Stunde. Versuch es später noch einmal.')
    : status === 413 || /Wrong tree/.test(message) ? T('This tree is too big to share.', 'Este árbol es demasiado grande para compartir.', 'Это древо слишком большое, чтобы им поделиться.', 'Esta árvore é grande demais para compartilhar.', 'Dieser Stammbaum ist zu groß zum Teilen.')
    : T('It didn\'t work. Try again in a minute.', 'No funcionó. Probá en un minuto.', 'Не получилось. Попробуйте через минуту.', 'Não funcionou. Tente de novo em um minuto.', 'Es hat nicht geklappt. Versuch es in einer Minute noch einmal.');
};

// Every step is a page of the browser's history, so going back closes what was opened last.
const here = () => ({ view: get().view, side: get().side });
export function go(to: { view?: View; side?: string | null }) {
  set({ ...here(), look: null, ...to });
  history.pushState(here(), '');
}
/** Where a page opens when it isn't on the tree. It's the same step of the history, so going back leaves the tree. */
export const land = (view: View) => { set({ view }); history.replaceState(here(), ''); };
export const see = (id: string) => go({ side: id });
export function look(list: Picture[], i: number) {
  history.pushState({ ...here(), look: family().pictures?.indexOf(list[i]) }, '');
  set({ look: { list, i } });
}
export const turn = (i: number) => { const l = get().look; if (l) set({ look: { ...l, i } }); };
export const closeLook = () => { if (history.state?.look != null) history.back(); else set({ look: null }); };
/** From a picture to somebody or some place: the picture leaves the history too. */
export const leaveLook = (to: { view?: View; side?: string | null }) => { history.replaceState(here(), ''); go(to); };
export const startFrom = (id: string) => { set({ root: id }); go({ view: 'tree' }); };

export function home() { set({ ...NOTHING, mine: known() }); }
/** Where this page is, for what gets counted. Only looking at somebody's tree isn't using it. */
export const countedAs = ({ only, invented, shared: s }: State) => (only ? null : invented ? 'demo' : s ? 'link' : 'file');
export const another = () => { void taken(); history.pushState(null, '', page()); home(); };
export const forget = (id: string) => { mem.set('trees', known().filter((x) => x.id !== id)); set({ mine: known() }); };
const keep = () => { const s = shared(); mem.set('trees', [{ id: s.id, key: s.key, owner: s.owner, title: get().title }, ...known().filter((x) => x.id !== s.id)]); };

// Pictures
const urls = new Map<string, string>();
let samplePages: Record<string, string> = {};
export function openPicture(p: Picture): string | Promise<string> {
  const { only } = get();
  if (only) return only(p.file ?? '');
  if (p.file) return shared().picture(p.file);
  if (get().invented) return samplePages[p.page ?? ''] ?? '';
  const path = p.path ?? '', bytes = get().files.get(path);
  if (!bytes) return Promise.reject(new Error('That picture isn\'t in the file'));
  if (!urls.has(path)) urls.set(path, URL.createObjectURL(new Blob([bytes], { type: kindOf(path) })));
  return urls.get(path) ?? '';
}

// Ways in
/** again: it was open before they went to sign in, so it isn't a new one. */
export async function load(file: File, again = false): Promise<{ report: Report } | { problem: string }> {
  if (get().shared) history.pushState(null, '', page());
  set({ problem: T('Reading…', 'Leyendo…', 'Читаем…', 'Lendo…', 'Wird gelesen…') });
  try {
    const { readWithPictures } = await ready.reader(), { data, report, files } = (await readWithPictures(new Uint8Array(await file.arrayBuffer()), file.name)) as unknown as { data: Family; report: Report; files: Files };
    for (const u of urls.values()) URL.revokeObjectURL(u);
    urls.clear(); freshTree();
    set({ ...NOTHING, problem: '', raw: withScans(data), root: data.root, files, file, title: file.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ') });
    history.pushState(here(), '');
    void askWho();
    if (!again) counted('tree_opened', { people: size(report.people), program: report.program ?? 'none' });
    return { report };
  } catch (e) {
    const { message } = e as Error;
    const problem = /password|too big/.test(message) ? plain(message, lang) : /GEDCOM|zip/.test(message) ? T('That is not a GEDCOM file. It ends in .ged or .zip.', 'Ese no es un archivo GEDCOM. Termina en .ged o .zip.', 'Это не файл GEDCOM. Он заканчивается на .ged или .zip.', 'Esse não é um arquivo GEDCOM. Ele termina em .ged ou .zip.', 'Das ist keine GEDCOM-Datei. Sie endet auf .ged oder .zip.') : T('We couldn\'t read that file.', 'No pudimos leer ese archivo.', 'Не удалось прочитать этот файл.', 'Não conseguimos ler esse arquivo.', 'Wir konnten diese Datei nicht lesen.');
    if (!/GEDCOM|zip|too big/.test(message)) console.error(e);
    counted('tree_not_opened', { why: whyNot(message) });
    set({ problem });
    return { problem };
  }
}
export const begin = (id: string) => set({ root: id });
/** stay: the page is only about this family, so it's where its history begins. spoiled: with some mistakes, for the page that finds them. */
export async function tryIt(stay = false, spoiled = false) {
  const { family: whole, notes, pages } = await ready.sample(lang);
  for (const l of whole.links) if (l.grade !== 'lead') l.said = l.grade;
  const data = spoiled ? ((await import('@/lib/check.js')).spoil(whole) as Family) : whole;
  freshTree(); samplePages = pages;
  set({ ...NOTHING, raw: data, root: data.root, notes, invented: true, title: T('An invented family', 'Una familia inventada', 'Вымышленная семья', 'Uma família inventada', 'Eine erfundene Familie') });
  if (stay) history.replaceState(here(), ''); else history.pushState(here(), '');
}
/** Shows a tree that came from somewhere else, only for looking. */
export function show(data: Family, only: (file: string) => string) {
  freshTree();
  set({ ...NOTHING, raw: withScans(data), root: data.root, title: data.title ?? '', only });
  history.replaceState(here(), '');
}
/** Opens what the address says. Until it's open, or it can't be, the page only says that it's opening. */
export async function visit() { try { return await arrive(); } finally { delete document.documentElement.dataset.opening; } }
/** Says 'apart' when they came back from their account to make a link only for this tree. */
async function arrive(): Promise<'apart' | undefined> {
  const s = location.hash.length > 1 ? ((await ready.vault()).Shared.from(location.hash) as Shared | null) : null;
  if (!s) {
    if (get().raw) return;
    set({ mine: known() });
    const apart = location.hash === '#apart', w = await waiting();
    if (apart) history.replaceState(null, '', page());
    // They may have chosen another file in the meantime.
    if (!w || get().raw || get().problem) return;
    document.documentElement.dataset.opening = '';
    return (await reopen(w)) && apart ? 'apart' : undefined;
  }
  document.documentElement.dataset.opening = '';
  // The drawing comes together with the tree, not after it.
  void ready.viewer();
  s.owner ??= known().find((x) => x.id === s.id)?.owner;
  set({ view: 'tree', side: null, look: null, problem: T('Opening the tree…', 'Abriendo el árbol…', 'Открываем древо…', 'Abrindo a árvore…', 'Stammbaum wird geöffnet…') });
  // The owner's part leaves the address bar, so copying it from there is always safe.
  history.replaceState(here(), '', s.link(base()));
  try {
    const { value, notes } = await s.open(), people = mem.get<Record<string, string>>('me', {}), me = people[s.id], raw = withScans(value.data);
    freshTree();
    // The link is an invitation: whoever opens it for the first time says who they are.
    set({ ...NOTHING, shared: s, raw, kept: value.kept === true, account: value.account === true, start: raw.root, me, root: rootFor(raw, raw.root, me), title: translated(raw).title ?? value.title, notes, problem: '', asking: !s.owner && !(s.id in people) });
    keep();
    if (!s.owner) counted('family_link_opened');
  } catch (e) {
    const { status, name } = e as Failure;
    set({ problem: status === 404 || name === 'OperationError' ? T('This link doesn\'t open a tree. Check that it\'s complete, or ask for it again. It may have been deleted.', 'Este enlace no abre ningún árbol. Fijate que esté completo, o pedilo de nuevo. Puede que lo hayan borrado.', 'По этой ссылке древо не открывается. Проверьте, что она скопирована целиком, или попросите прислать её ещё раз. Возможно, древо удалили.', 'Este link não abre nenhuma árvore. Veja se está completo ou peça de novo. Talvez tenha sido apagado.', 'Dieser Link öffnet keinen Stammbaum. Prüfe, ob er vollständig ist, oder lass ihn dir noch einmal schicken. Vielleicht wurde er gelöscht.') : say(e) });
  }
}

// To an account and back
/** Asks each time, because they can come in or leave in another tab. Without an answer it's as if they hadn't come in, and Google finds out. */
export async function askWho(): Promise<Who> {
  let who: Who = { email: null, people: 0 };
  try { const r = await fetch('/api/app/me/', { signal: AbortSignal.timeout(5000) }); if (r.ok) who = (await r.json()) as Who; } catch { /* nobody, then */ }
  set({ who });
  return who;
}
/** Takes the open tree to their account: the app picks it up there (components/app/arriving.tsx). Throws when this browser can't keep it on the way. */
export async function toAccount(why: Why) {
  const { file, root, did, title, who } = get();
  if (!file) throw new Error('No file is open');
  await leave({ why, file: await file.arrayBuffer(), name: file.name, title, root, did, from: location.pathname });
  // The app opens in the language of this page, unless they chose one there.
  try { if (/^(en|es|ru)$/.test(lang) && !navigator.language.toLowerCase().startsWith(lang)) localStorage.setItem('bisnonno-lang', localStorage.getItem('bisnonno-lang') ?? lang); } catch { /* it opens in the browser's */ }
  counted('tree_to_account', { why, step: 'going' });
  location.assign(who?.email ? '/app/' : '/api/app/google/');
}
/** The tree as it was when they left to sign in. */
async function reopen(w: Waiting) {
  if ('problem' in await load(new File([w.file], w.name), true)) return false;
  for (const x of w.did) try { set({ raw: await change((t, rules) => { if (x.what === 'merge') rules.merge(t, { keep: x.a, drop: x.b }); else rules.apart(t, { a: x.a, b: x.b }); }) }); } catch (e) { console.error(e); }
  freshTree();
  set({ title: w.title, did: w.did, ...(w.root && get().raw?.people[w.root] && { root: w.root }) });
  return true;
}

// Who is looking, and what they write
const refresh = async () => { const s = shared(), notes = await s.notes().catch(() => null); if (notes && get().shared === s) set({ notes }); };
function settleIn(me: string) {
  mem.set('me', { ...mem.get('me', {}), [shared().id]: me });
  const { raw, start } = get();
  freshTree();
  set({ me, asking: false, ...(raw && { root: rootFor(raw, start, me) }) });
}
export async function iAm(p: Person) {
  const was = meIn(get());
  if (!myName()) mem.set('name', p.name);
  settleIn(keyOf(p));
  go({ view: 'tree', side: hasParents(family(), p.id) ? null : p.id });
  if (shared().owner || was?.id === p.id) return;
  // The tree works the same without telling.
  try { await shared().note({ name: p.name, text: '', person: keyOf(p), is: 'me' }, await writer()); await refresh(); } catch { /* nothing to do */ }
}
export const justLooking = () => { settleIn(''); go({ view: 'tree', side: null }); };
export async function write(n: NewNote) {
  if (get().invented) { set({ notes: [...get().notes, { ...n, id: `${TRIED}${get().notes.length}`, at: new Date().toISOString() }] }); return; }
  const { id } = await shared().note(n, await writer());
  counted('family_wrote');
  mem.set('name', n.name); mem.set('wrote', [...mem.get<string[]>('wrote', []), id]);
  await refresh();
}
export async function unwrite(n: Note) { if (!get().invented) await shared().unnote(n.id, await writer()); set({ notes: get().notes.filter((x) => x.id !== n.id) }); }
export const told = (notes: Note[]) => notes.filter((n) => n.is !== 'me' && n.text);
export const seenAt = (id?: string) => mem.get<Record<string, string>>('seen', {})[id ?? ''] ?? '';
export const seen = () => { const s = get().shared; if (s) mem.set('seen', { ...mem.get('seen', {}), [s.id]: new Date().toISOString() }); };
/** Comments that arrived while the page was in the background. */
export const catchUp = () => { if (!document.hidden && get().shared && !document.querySelector('[role=dialog], dialog[open]') && !/TEXTAREA|INPUT/.test(document.activeElement?.tagName ?? '')) void refresh(); };

// Sharing
/** The tree the way it's saved: starting from whoever it starts for everybody. */
const same = (): Family => { const { raw, start } = get(); if (!raw) throw new Error('No tree is open'); return { ...raw, root: start && raw.people[start] ? start : raw.root }; };
/** Pictures already up there, by what's in them, so nothing is sent twice: not after an error, and not with a newer file. */
const sent = new Map<string, string>();
/** A server can fail once in four hundred. Only a real no stops it. */
async function patiently<V>(work: () => Promise<V>): Promise<V> {
  for (let i = 0; ; i++) try { return await work(); } catch (e) { const { status = -1 } = e as Failure; if (i > 4 || (status > 0 && status < 500 && status !== 409)) throw e; await new Promise((r) => { setTimeout(r, 700 * 2 ** i); }); }
}
async function send(s: Shared, data: Family, files: Files, tell: (x: string) => void) {
  for (const p of get().raw?.pictures ?? []) if (p.file && p.mark) sent.set(`${s.id} ${p.mark}`, p.file);
  const todo = (data.pictures ?? []).filter((p) => !p.file), queue = [...todo];
  let done = 0, failed: unknown = null;
  const one = async (p: Picture) => {
    const bytes = files.get(p.path ?? '');
    if (!bytes) throw new Error('A picture is missing');
    const mark = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join(''), id = `${s.id} ${mark}`;
    if (!sent.has(id)) {
      const whole = new File([bytes], 'x', { type: kindOf(p.path ?? '') });
      // Photos from a phone say where they were taken. Drawing them again leaves that out.
      let small: Blob = whole.type === 'image/jpeg' || whole.size > 480_000 ? await shrink(whole, 1500, 0) : whole;
      if (small.size > 600_000) small = await shrink(whole, 1000, 0);
      const url = await asUrl(small);
      sent.set(id, await patiently(() => s.addPicture(url)));
    }
    delete p.path;
    Object.assign(p, { file: sent.get(id), mark });
    tell(`${T('Pictures', 'Fotos', 'Снимки', 'Fotos', 'Bilder')}: ${++done} / ${todo.length}`);
  };
  // Three at a time: they all write in the same list.
  await Promise.all([1, 2, 3].map(async () => { for (let p = queue.shift(); p && !failed; p = queue.shift()) try { await one(p); } catch (e) { failed ??= e; } }));
  if (failed) throw failed;
}
export async function share(name: string, hide: boolean, tell: (x: string) => void) {
  const { raw, root, files } = get(), title = name.trim() || get().title, { Shared: Vault, withoutLiving } = await ready.vault();
  if (!raw) return;
  const whole = { ...raw, root }, data = structuredClone(hide ? (withoutLiving(whole) as Family) : whole);
  let s: Shared | null = null;
  try {
    s = (await Vault.create({ title, data: { ...data, pictures: undefined } })) as unknown as Shared;
    if (data.pictures?.length) { await send(s, data, files, tell); await s.replace({ title, data }); }
  } catch (e) { await s?.remove().catch(() => {}); throw e; }
  counted('family_link_made', { where: 'page' });
  set({ title, shared: s, raw: withScans(data), start: data.root, root: data.root, notes: [] });
  keep();
  history.replaceState(here(), '', s.link(base()));
  void taken();
}
/** A newer file takes the place of the old one, but it rarely brings what was added here. */
function carry(data: Family) {
  const old = same(), first = old.root ? old.people[old.root] : undefined, people = Object.values(data.people), again = first && people.find((p) => keyOf(p) === keyOf(first) && p.name === first.name);
  if (again) data.root = again.id;
  for (const was of Object.values(old.people)) if (was.photo) { const now = people.find((p) => keyOf(p) === keyOf(was) && p.name === was.name); if (now) now.photo = was.photo; }
  if (!data.pictures && old.pictures) { data.pictures = data.places ? old.pictures.map(({ at: _, ...p }) => p) : old.pictures; data.places ??= old.places; }
  data.stories ??= old.stories; data.questions ??= old.questions; data.branches ??= old.branches; data.searched ??= old.searched; data.said ??= old.said;
  return data;
}
export async function replaceWith(file: File, tell: (x: string) => void) {
  const { readWithPictures } = await ready.reader(), { withoutLiving } = await ready.vault(), came = (await readWithPictures(new Uint8Array(await file.arrayBuffer()), file.name)) as unknown as { data: Family; files: Files }, next = withoutLiving(carry(came.data)) as Family, s = shared();
  await send(s, next, came.files, tell);
  await s.replace({ title: get().title, data: next, kept: true });
  set({ raw: withScans(next), files: came.files, kept: true, start: next.root, root: rootFor(next, next.root, get().me), side: null });
}
export async function setPhoto(p: Person, make: () => Promise<string | undefined>) {
  const photo = await make(), raw = same(), next = { ...raw, people: { ...raw.people, [p.id]: { ...raw.people[p.id], photo } } };
  await shared().replace({ title: get().title, data: next, kept: get().kept });
  set({ raw: next });
}
export const addPhoto = (p: Person, file: File) => setPhoto(p, async () => { const small = await shrink(file, 900); if (small.size > 480_000) throw new Error('big'); return shared().addPicture(await asUrl(small)); });
/** Puts a tree in place of this one, also for the family when it's shared. */
async function put(raw: Family, start: string | null, root: string | null) {
  if (get().shared) await shared().replace({ title: get().title, data: { ...raw, root: start }, kept: get().kept });
  freshTree();
  set({ raw, start, root });
}
/** Changes a copy by the rules of the app, and only keeps it if they let it. */
async function change(work: (t: unknown, rules: Awaited<ReturnType<typeof ready.rules>>) => void) {
  const rules = await ready.rules(), t = new rules.Tree({ data: structuredClone(same()) } as never);
  work(t, rules);
  return t.data as unknown as Family;
}
export const joiner = {
  async merge(stays: string, goes: string) {
    const was = get(), before = same(), next = await change((t, { merge }) => { merge(t, { keep: stays, drop: goes }); }), from = (id: string | null) => (id === goes ? stays : id);
    await put(next, from(before.root), from(was.root));
    set({ did: [...was.did, { what: 'merge', a: stays, b: goes }] });
    if (was.side === goes) set({ side: stays });
    return async () => { await put(before, was.start, was.root); set({ did: was.did }); };
  },
  async apart(a: string, b: string) { const { start, root, did } = get(); await put(await change((t, rules) => { rules.apart(t, { a, b }); }), start, root); set({ did: [...did, { what: 'apart', a, b }] }); },
  say: (e: unknown) => ((e as Failure).status === undefined ? plain((e as Error).message, lang) ?? '' : say(e)),
};
/** Whoever opened a file, or owns the link of one, can put it right. */
/** There are comments where the family is: behind a link, and in the invented one. */
export const canTalk = (s: State) => !!s.shared || s.invented;
export const canChange = (s: State) => !s.invented && !s.account && !s.only && (!s.shared || !!s.shared.owner);
export async function remove() {
  const s = shared();
  await s.remove();
  mem.set('trees', known().filter((x) => x.id !== s.id));
  history.replaceState(null, '', page());
  home();
}

/** The browser's back and forward. */
export function back(e: PopStateEvent) {
  const to = e.state as { view?: View; side?: string | null; look?: number } | null, { raw, shared: s } = get();
  if (!to?.view) { if (!location.hash && raw) home(); return; }
  if (!raw || (s && !location.hash.includes(s.id))) return;
  const list = family().pictures ?? [];
  set({ view: to.view, side: to.side ?? null, look: to.look != null && list[to.look] ? { list, i: to.look } : null });
}
export function wake(l: Lang) { sayIn(l); return visit(); }
