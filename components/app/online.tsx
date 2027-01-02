'use client';

// The app on the website: coming in with Google, seeing what an agent changed far away, and the family's link and comments.
import { type FormEvent, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input, NativeSelect } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Names, Small } from '@/components/tree';
import { AllTalk, type Speaker, TalkAbout } from '@/components/tree/talk';
import { Copy, Sure } from '@/components/windows';
import { useCounting } from '@/hooks/use-counting';
import { useExternalSync } from '@/hooks/use-external-sync';
import { asUrl, bytes, countAs, IN_X, kindOf, leave, mem, pressed, saveAs, shrink, used } from '@/lib/browser';
import { REPO } from '@/lib/config';
import { paths } from '@/lib/i18n';
import { unzip } from '@/lib/import.js';
import { whoIs } from '@/lib/people';
import { isLang } from '@/lib/langs.js';
import { pace } from '@/lib/often.js';
import { known, plain } from '@/lib/plain.js';
import { howMuch, toSay } from '@/lib/said.js';
import { count, inApp as T, lang, LANGS } from '@/lib/say';
import { each } from '@/lib/shared.js';
import { createStore, useStore } from '@/lib/store';
import { inside as cameIn, threads } from '@/lib/talk.js';
import type { Lang, Note, Person } from '@/lib/types';
import type { Waiting } from '@/lib/waiting';
import { apart, filesOf, forFamily, secret, settle, Shared as Vault, standing } from '@/lib/vault.js';
import { chosen, online, speak } from '@/lib/words.js';
import { zip } from '@/lib/zip.js';
import { PAGES, type Shared } from '@/lib/shared-tree';
import { Agents, AgentTab, Tick } from './agents';
import { arrive, Arriving, expect, useArriving, useBack } from './arriving';
import { Download } from './download';
import { Research, ResearchNews } from './research';
import { Section, SignedIn } from './section';
import { Code } from './steps';
import { DoorPage, GoogleButton, homePage, OtherLanguages } from './door';
import { ForComputer } from './for-computer';
import { App, type Extras } from './app';
import { answered, api, app, type FamilyLink, type Heard, heard, type Host, kept, load, see, start } from './state';

const t = online as NonNullable<typeof online>;
const open = (s: { id: string; key: string; owner?: string }) => new Vault(s);
/** The link opens in the language of the family, when somebody chose one. The app stays in the one of whoever keeps the tree. */
const readsIn = (s: FamilyLink) => [s.reads, s.lang].find(isLang) ?? lang;
const linkTo = (s: FamilyLink, more?: { owner: boolean }) => open(s).link(location.origin + PAGES[readsIn(s)], more);
// No dots: the site sends anything that looks like a file somewhere else.
const at = (path: string) => { const [p, q] = path.split('?'); return `/api/app/${p.replace(/^\/(api\/)?/, '').replace('.', '-')}/${q ? `?${q}` : ''}`; };
const failed = (where = 'app', e?: unknown) => {
  const { message = '', status, code } = (e ?? {}) as { message?: string; status?: number; code?: string };
  used('problem_shown', { what: status === 0 || code === 'lost' ? 'lost' : status === 409 || code === 'busy' ? 'busy' : 'failed', where });
  if (/too many pictures/.test(message)) return T('A tree can have up to 6,000 pictures.', 'Un árbol puede tener hasta 6000 imágenes.', 'В древе может быть не больше 6000 изображений.');
  if (status === 0 || code === 'lost') return T('You seem to be offline. Try again in a minute.', 'Parece que no hay conexión. Probá en un minuto.', 'Похоже, нет интернета. Попробуйте через минуту.');
  if (status === 429) return T('Too many tries in an hour. Try again later.', 'Demasiados intentos en una hora. Probá más tarde.', 'Слишком много попыток за час. Попробуйте позже.');
  if (status === 413 || /Wrong tree/.test(message)) return T('This tree is too big to share.', 'Este árbol es demasiado grande para compartir.', 'Это древо слишком большое, чтобы им поделиться.');
  if (message && (known(message) || (code === 'failed' && !/^Something broke|^failed$/i.test(message)))) return plain(message, lang) ?? message;
  return T('It didn\'t work. Try again in a minute.', 'No funcionó. Probá en un minuto.', 'Не получилось. Попробуйте через минуту.');
};

/** Kept as plain text by an earlier version. */
const readBefore = () => { try { return localStorage.getItem('bisnonno-read') ?? ''; } catch { return ''; } };
/** The family's side: what they wrote, and the link once it's open. why: what to say at the door. */
const ours = createStore<{ notes: Note[]; read: string; door: boolean; why?: string; /** What they called the tree before it came here. */ called?: string }>({ notes: [], read: mem.get('read-at', readBefore()), door: false });
let family: Shared | null = null, sharing = false, version = 0, empty = false, came = false;

const often = pace();
/** A page left open goes on with the code it started with. With a newer one out, it opens again when nobody is using it and nothing would be lost. */
function renew(build?: string) {
  const mine = process.env.NEXT_PUBLIC_BUILD;
  if (!build || !mine || build === mine || !often.quiet() || sharing || app.get().s?.busy || document.querySelector('[role=dialog], dialog[open]')) return false;
  if ([...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input:not([type=hidden], [type=checkbox], [type=radio]), textarea')].some((x) => x.value)) return false;
  // Once for each one, in case it still gets the old page.
  try { if (sessionStorage.getItem('bisnonno-build') === build) return false; sessionStorage.setItem('bisnonno-build', build); } catch { return false; }
  location.reload();
  return true;
}
/** An agent works far away and nobody tells this page, so it looks for itself. */
async function look() {
  const s = app.get().s;
  if (!s || document.hidden) return;
  often.asked();
  try {
    const r = await fetch(at('/api/live'));
    if (!r.ok) return;
    const j = (await r.json()) as { version: number; agents: number; build?: string };
    if (renew(j.build)) return;
    if (j.version <= version && j.agents === s.agents) return;
    version = Math.max(version, j.version); often.stir();
    await heard({ type: 'tree' } satisfies Heard);
  } catch { /* it looks again in a while */ }
}

// The family's copy
const picture = async (id: string, size = 900) => { const f = await (await answered(`/pages/${id}`)).blob(); return asUrl(await shrink(new File([f], id, { type: f.type || kindOf(id) }), size, 0, 580_000)); };
/** What they wrote. Saying who they are in the tree isn't a comment. */
const told = async () => (family ? family.notes() : []);
const keep = async (share: FamilyLink | null) => { await api('/api/share', { share }); app.set({ s: { ...kept(), share } }); };
const packed = (b: Blob) => new Response(b.stream().pipeThrough(new CompressionStream('gzip'))).blob();
const room = (sizes: number[]) => api<{ rooms: { name: string; at: string }[] }>('/api/room', { sizes });
/** One file, for a message: waiting in the storage, or inside it. */
const sent = async (b: Blob): Promise<Record<string, string>> => { const left = await leave([b], room); return left ? { left: left[0] } : { file: await bytes(b) }; };
/** What gets lost on the way is asked for again: one picture that never comes back, out of hundreds, used to stop everything. */
async function again<V>(f: () => Promise<V>, wait = 120_000): Promise<V> {
  for (let i = 0; ; i++) {
    let clock: ReturnType<typeof setTimeout> | undefined;
    try { return await Promise.race([f(), new Promise<never>((_, no) => { clock = setTimeout(() => no(Object.assign(new Error('late'), { status: 0 })), wait); })]); } catch (e) {
      const { status = 0, code } = e as { status?: number; code?: string };
      if (i === 2 || (code && code !== 'lost') || (status > 0 && status < 500)) throw e;
    } finally { clearTimeout(clock); }
  }
}
/** Pictures go in groups, as many as fit in one message. One by one, a big family waits ten minutes. */
async function addPages(list: { name: string; get: () => Promise<Blob | null> }[], tell: (x: string) => void) {
  const pages: Record<string, string> = {};
  let group: [string, Blob][] = [], size = 0, n = 0;
  const go = async () => {
    if (!group.length) return;
    const now = group; group = []; size = 0;
    const files = now.map(([, b]) => b);
    // What was left there goes once it's asked for, so each try leaves it again.
    const ids = (await again(async () => { const left = await leave(files, room); return api<{ pages: string[] }>('/api/pages', left ? { left } : { files: await Promise.all(files.map(bytes)) }); })).pages;
    for (const [i, [name]] of now.entries()) pages[name] = ids[i];
  };
  for (let i = 0; i < list.length; i += 6) {
    for (const [name, data] of await Promise.all(list.slice(i, i + 6).map(async (x) => [x.name, await again(x.get)] as const))) {
      n++;
      if (!data) continue;
      if (size + data.size > 2_200_000 || group.length === 40) await go();
      group.push([name, data]); size += data.size;
    }
    tell(`${n} / ${list.length}`);
  }
  await go();
  return pages;
}
/** Sends the family what the tree looks like now. Only what changed: photos already there stay. */
async function publish(share: FamilyLink, sure = false, tell: (x: string) => void = () => {}) {
  if (!family) return;
  const there = (await family.open()).value, s = kept(), pics: Record<string, string> = {};
  // A file put in the link by hand may have more than the account. That one stays until somebody brings it here, or says to show the account instead.
  if (apart(there, share) && !sure) return keep({ ...share, version: s.version, hand: true });
  const { data, todo } = forFamily(s.family, { whole: share.whole, log: s.log, title: share.title });
  let n = 0;
  const to = family, up = standing(there, share);
  await each(todo, 4, async (x) => { try { x.put(pics[x.key] = up[x.key] ?? await again(async () => to.addPicture(await picture(x.page, x.size)))); tell(`${++n} / ${todo.length}`); } catch (e) { if ((e as { status?: number }).status !== undefined) throw e; console.error(e); } });
  await family.replace({ title: share.title, data: settle(data), account: true });
  await keep({ ...share, pics, version: s.version, hand: undefined });
}
/** Everything the link has that the account doesn't: scans, photos, places, stories. After this the account is the only place to change them. */
async function gather(tell: (x: string) => void) {
  const share = kept().share;
  if (!family || !share) return;
  const from = family, { value } = await from.open(), all = filesOf(value.data);
  const pages = await addPages(all.map((name) => ({ name, get: async () => (await fetch(await from.picture(name))).blob() })), tell);
  await api('/api/gather', { ...await sent(await packed(new Blob([JSON.stringify(value.data)]))), pages });
  await load();
  await publish({ ...share, ...kept().share, whole: true }, true, tell);
}
/** The file that the link shows, before the account takes its place: for any genealogy program, with its pictures, and also just as it was, because the other one leaves out the names of the living. All of it, or it stops. */
async function saveOld(tell: (x: string) => void) {
  const share = kept().share;
  if (!share) throw new Error('No link');
  const from = family ?? open(share), { value } = await from.open(), data = structuredClone(value.data), pages = new Map<string, string>(), files: [string, Uint8Array][] = [];
  const all = [...new Set([...(data.pictures ?? []).map((p) => p.file), ...Object.values(data.people).map((p) => p.photo)].filter((x) => !!x))] as string[], queue = all.map((name, i) => ({ name, i }));
  let n = 0;
  await Promise.all([1, 2, 3, 4, 5, 6].map(async () => { for (let x; (x = queue.shift());) { const { name, i } = x; try { const b = await again(async () => (await fetch(await from.picture(name))).blob()), page = `g${i + 1}.${b.type.split('/')[1].replace('jpeg', 'jpg')}`; pages.set(name, page); files.push([`media/${page}`, new Uint8Array(await b.arrayBuffer())]); tell(`${++n} / ${all.length}`); } catch (e) { queue.length = 0; throw e; } } }));
  for (const p of data.pictures ?? []) { const page = p.file && pages.get(p.file); if (page) p.page = page; }
  for (const p of Object.values(data.people)) if (p.photo) p.photo = pages.get(p.photo);
  const text = (s: string) => new TextEncoder().encode(s), { toGedcom } = await import('@/lib/gedcom.js');
  saveAs(zip([['tree.ged', text(toGedcom(data, { pictures: true }))], ['as-it-was.json', text(JSON.stringify(data, null, 1))], ...files]) as BlobPart[], `bisnonno-${new Date().toISOString().slice(0, 10)}.zip`, 'application/zip');
}
async function sync() {
  const { share, family: tree } = kept();
  if (!share || !tree.root) return;
  if (family?.id !== share.id) { family = open(share); ours.set({ notes: await told().catch(() => []) }); }
  if (share.version === kept().version || sharing) return;
  sharing = true;
  try { await publish(share); } catch (e) { console.error(e); } finally { sharing = false; }
}

const host: Host = {
  online: true, at, sent,
  did(path) { if (/\/(check|task|root|photo|undo|merge|apart)$/.test(path)) void heard({ type: 'account' }); },
  failed(e) { if (e.code !== 'enter') return false; if (!ours.get().door) { countAs('door'); used('door_opened'); } ours.set({ door: true }); return true; },
  changed() {
    const s = kept();
    // A tree shared in another language says what its family speaks, until somebody chooses.
    if (!chosen && s.share?.lang && s.share.lang !== lang && speak(s.share.lang)) return;
    // The first people have just arrived, from a file or from an agent: here they are.
    const now = !Object.keys(s.family.people).length;
    if (empty && !now) app.set({ tab: 'tree' });
    empty = now;
    version = s.version ?? 0;
    // What they chose goes for the pages too, on every device they come in from.
    if ((s.account.counted === false) !== mem.get('uncounted', false)) mem.set('uncounted', s.account.counted === false);
    if (!came) { came = true; countAs('app', true); used('app_opened', { tree: Object.keys(s.family.people).length ? 'yes' : 'no', agent: s.agents ? 'yes' : 'no', link: s.share ? 'yes' : 'no' }); }
    // Whoever opens the address for agents in a browser lands here.
    if (location.hash === '#agents') { history.replaceState(null, '', location.pathname); app.set({ tab: 'chat' }); }
    // And whoever comes from the email about a comment lands on it.
    if (location.hash === '#family') { history.replaceState(null, '', location.pathname); app.set({ tab: 'family' }); }
    void sync();
  },
  /** Trees are text, so they shrink a lot on the way. */
  async pack(f, tell) {
    if (!/\.(zip|gdz)$/i.test(f.name)) return sent(await packed(f));
    // The pictures of a zip go one by one, and then the tree says where each one belongs.
    const inside = (await unzip(new Uint8Array(await f.arrayBuffer()), /\.(jpe?g|png|webp)$/i).catch(() => null)) as Map<string, Uint8Array<ArrayBuffer>> | null, tree = inside && [...inside].find(([n]) => /\.ged$/i.test(n))?.[1];
    if (!inside || !tree) return sent(f);
    const text = new TextDecoder('latin1').decode(tree), shots = [...inside].filter(([n]) => !/\.ged$/i.test(n) && text.includes(n.split('/').pop() ?? n));
    const pages = await addPages(shots.map(([name, b]) => ({ name: name.split('/').pop() ?? name, get: async () => { const type = /png$/i.test(name) ? 'image/png' : /webp$/i.test(name) ? 'image/webp' : 'image/jpeg', small = await shrink(new File([b], name, { type }), 2600).catch(() => null); return small; } })), tell);
    return { ...await sent(await packed(new Blob([tree]))), pages };
  },
};

// Inviting the family
/** The way in, before there is a link. */
function Invite() {
  const called = useStore(ours, (x) => x.called), ourFamily = T('Our family', 'Nuestra familia', 'Наша семья'), [name, setName] = useState(called ?? ourFamily), [said, setSaid] = useState(''), [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true); setSaid(T('Locking it…', 'Cifrando…', 'Шифруем…')); sharing = true;
    let created: Shared | null = null;
    try {
      const title = name.trim() || ourFamily;
      created = await Vault.create({ title, data: { people: {}, links: [], sources: {}, tasks: [], root: null } });
      family = created;
      await publish({ id: created.id, key: created.key, owner: created.owner ?? '', title, pics: {}, version: 0, lang, whole: true }, false, (x) => setSaid(`${T('Locking it…', 'Cifrando…', 'Шифруем…')} ${x}`));
      ours.set({ notes: [] });
    } catch (e) { console.error(e); await created?.remove().catch(() => {}); family = null; setBusy(false); setSaid(failed('make link', e)); } finally { sharing = false; }
  };
  return (
    <>
      <h2 className="text-[1.9rem]">{t.share}</h2>
      <p className="mt-3">{T('You get a private link. Whoever has it sees the tree and can comment, without an account. It stays up to date with what you find.', 'Te da un enlace privado. Quien lo tenga ve el árbol y puede comentar, sin cuenta. Se actualiza con lo que vayas encontrando.', 'Вы получите личную ссылку. Все, у кого она есть, видят древо и могут писать комментарии без регистрации. Древо по ссылке обновляется вместе с вашими находками.')}</p>
      <Small className="mt-3">{T('They see the tree with its scans, photos and stories, and where you looked. Living people show only their name and photo. Your chat and your to-do list are never included.', 'Ven el árbol con sus documentos, fotos e historias, y dónde buscaste. De la gente viva se ve solo el nombre y la foto. Tu chat y tus pendientes nunca van.', 'Видно древо с документами, фото и историями и то, где вы искали. О живых видны только имя и фото. Ваш чат и список дел никто не увидит.')}</Small>
      <p className="mt-3"><Label htmlFor="sh-t">{T('Name of the tree', 'Nombre del árbol', 'Название древа')}</Label><Input id="sh-t" maxLength={80} value={name} onInput={(e: FormEvent<HTMLInputElement>) => setName(e.currentTarget.value)} /></p>
      <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2"><Button data-press="make link" disabled={busy} onClick={() => void make()}>{T('Create the link', 'Crear el enlace', 'Создать ссылку')}</Button><span role="alert" className="text-[0.9rem] text-soft">{said}</span></p>
    </>
  );
}
/** The link, in the language of whoever gets it, and what they would still read in another one. */
function Reads({ share }: { share: FamilyLink }) {
  const s = useStore(app, (x) => x.s), [to, setTo] = useState<Lang>(readsIn(share)), [said, setSaid] = useState(''), tree = s?.family, log = s?.log;
  const texts = useMemo(() => (tree ? toSay(forFamily(tree, { whole: share.whole, log, title: share.title }).data) : []), [tree, log, share.whole, share.title]);
  const { ready, of } = howMuch(texts, to), left = of - ready, name = new Intl.DisplayNames([lang], { type: 'language' }).of(to) ?? LANGS[to];
  const pick = async (l: Lang) => { setTo(l); setSaid(''); try { await keep({ ...(kept().share ?? share), reads: l }); } catch (e) { console.error(e); setSaid(failed('link language', e)); } };
  return (
    <>
      <div data-press="copy link"><Copy key={to} value={linkTo({ ...share, reads: to })} /></div>
      <p className="mt-2 flex items-center gap-3"><Label htmlFor="sh-l" className="flex-none">{T('They read it in', 'Lo leen en', 'На каком языке')}</Label><NativeSelect id="sh-l" value={to} onChange={(e) => void pick(e.currentTarget.value as Lang)} options={LANGS} /></p>
      <Small role="alert" className="mt-1">{said}</Small>
      {/* With nothing translated into the language of the app, the tree is most likely written in it. */}
      {left > 0 && (ready > 0 || to !== lang) && (
        <div className="mt-3 bg-ground px-3.5 py-3">
          <p>{ready ? T(`${count(left)} of your ${count(of)} texts aren't in ${name} yet. Your family reads those as you have them.`, `${count(left)} de tus ${count(of)} textos todavía no están en ${name}. Tu familia los lee como los tenés.`, `Ещё не переведено текстов: ${count(left)} из ${count(of)} (${name}). Семья увидит их так, как они записаны у вас.`)
            : T(`The page speaks ${name}, but your notes, stories and documents aren't translated yet. Your family reads them as you have them.`, `La página habla ${name}, pero tus notas, historias y documentos todavía no están traducidos. Tu familia los lee como los tenés.`, `Сама страница переведена (${name}), а ваши заметки, истории и документы пока нет. Семья увидит их так, как они записаны у вас.`)}</p>
          <p className="mt-2">{s?.agents ? T('Your AI can translate them. Tell it:', 'Tu IA puede traducirlos. Decile:', 'Ваш ИИ может их перевести. Напишите ему:') : T('Connect your AI under "Your AI" and it can translate them. Tell it:', 'Conectá tu IA en "Tu IA" y puede traducirlos. Decile:', 'Подключите свой ИИ в разделе «Ваш ИИ», и он сможет их перевести. Напишите ему:')}</p>
          <Code text={T(`Translate everything my family can't read yet in my Bisnonno tree into ${name}.`, `Traducí al ${name} todo lo que mi familia todavía no puede leer en mi árbol de Bisnonno.`, `Переведи всё, что моя семья пока не может прочитать в моём древе в Bisnonno. Язык: ${name}.`)} />
        </div>
      )}
      {of > 0 && !left && <Small className="mt-2">{T(`Everything you wrote is in ${name}.`, `Todo lo que escribiste está en ${name}.`, `Всё, что вы написали, переведено (${name}).`)}</Small>}
    </>
  );
}
type Offer = 'gather' | 'whole';
/** The link, to send to whoever isn't there yet. */
function Link({ share }: { share: FamilyLink }) {
  const [offer, setOffer] = useState<Offer | null>(null), [said, setSaid] = useState(''), [busy, setBusy] = useState(false), [saved, setSaved] = useState(false);
  useExternalSync(() => {
    let here = true;
    const check = async () => {
      const now = kept().share, value = now && (await (family ?? open(now)).open()).value, s = kept().share;
      if (!here || !s || !value) return;
      const hand = apart(value, s);
      setOffer(hand ? 'gather' : s.whole ? null : 'whole');
      if (hand && !s.hand) await keep({ ...s, hand: true });
    };
    check().catch(() => {});
    return () => { here = false; };
  }, [], 'servidor');
  const go = async (work: () => Promise<void>, where = 'update link') => { setBusy(true); setSaid(''); sharing = true; try { await work(); } catch (e) { console.error(e); setSaid(failed(where, e)); return false; } finally { sharing = false; setBusy(false); } return true; };
  const take = async (work: () => Promise<void>, where = 'update link') => { if (!await go(work, where)) return; setOffer(null); setSaid(''); await load(); };
  /** The link and its comments stay. Only what it shows changes. */
  const instead = async () => { const now = kept().share; if (!now) return; family ??= open(now); await publish({ ...now, whole: true }, true, setSaid); };
  const save = async () => { if (await go(() => saveOld(setSaid), 'save old file')) { setSaved(true); setSaid(''); } };
  return (
    <>
      <p className="mb-3">{T('Send them this link. Whoever has it sees the tree, answers your questions and comments, without an account. We email you when they write.', 'Mandales este enlace. Quien lo tenga ve el árbol, responde tus preguntas y comenta, sin cuenta. Te avisamos por email cuando escriban.', 'Отправьте родным эту ссылку. Все, у кого она есть, видят древо, отвечают на вопросы и пишут комментарии без регистрации. Когда кто-то напишет, мы сообщим вам по почте.')}</p>
      <Reads share={share} />
      <p className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1"><SeeIt share={share} /><Small>{T('Whoever gets it can pass it on.', 'Quien lo recibe lo puede reenviar.', 'Тот, кто её получит, может переслать её дальше.')}</Small></p>
      {offer === 'whole' && (
        <div className="mt-4">
          <Small>{T('Your family doesn\'t see the scans, the album or where you looked yet.', 'Tu familia todavía no ve los documentos, el álbum ni dónde buscaste.', 'Семья пока не видит документы, альбом и то, где вы искали.')}</Small>
          <p className="mt-2.5"><Button variant="line" disabled={busy} onClick={() => void take(() => keep({ ...share, whole: true, version: 0 }))}>{T('Show them too', 'Mostrarlos también', 'Показать и их')}</Button></p>
        </div>
      )}
      {offer === 'gather' && (
        <div className="mt-6 border-t pt-4">
          <p>{T('This link shows a file that was put there by hand, so what changes here doesn\'t change it. It can follow your account again in two ways. The link and the comments stay the same.', 'Este enlace muestra un archivo que se puso a mano, así que lo que cambie acá no lo cambia. Puede volver a seguir a tu cuenta de dos maneras. El enlace y los comentarios quedan igual.', 'По этой ссылке открывается файл, загруженный вручную, поэтому изменения здесь на неё не влияют. Она может снова следовать за аккаунтом, и есть два способа. Ссылка и комментарии останутся прежними.')}</p>
          <div className="mt-3">
            <Small>{saved ? T('The old file is in your downloads. Check that it\'s there. Then your family can see the tree you have here.', 'El archivo anterior está en tus descargas. Fijate que esté. Después, tu familia puede ver el árbol que tenés acá.', 'Старый файл лежит в загрузках. Проверьте, что он там. После этого семья сможет видеть древо, которое у вас здесь.') : T('Show the tree you have here, and leave that file behind. First you download the file, so nothing is lost.', 'Mostrar el árbol que tenés acá y dejar ese archivo. Primero descargás el archivo, así no se pierde nada.', 'Показать древо, которое у вас здесь, а тот файл убрать. Сначала вы его скачаете, так что ничего не пропадёт.')}</Small>
            <p className="mt-2.5">{saved ? <Button data-press="show my tree" disabled={busy} onClick={() => void take(instead)}>{T('Show my tree now', 'Mostrar mi árbol ahora', 'Показать моё древо')}</Button> : <Button variant="line" data-press="save old file" disabled={busy} onClick={() => void save()}>{T('Show my tree instead', 'Mostrar mi árbol en su lugar', 'Показать вместо него моё древо')}</Button>}</p>
          </div>
          <div className="mt-4">
            <Small>{T('Or bring its scans, photos, places, stories and people into your account. Nothing that is already here is lost.', 'O traer sus documentos, fotos, lugares, historias y personas a tu cuenta. No se pierde nada de lo que ya está acá.', 'Или перенести из него документы, фото, места, истории и людей в аккаунт. Ничего из того, что здесь есть, не пропадёт.')}</Small>
            <p className="mt-2.5"><Button variant="line" data-press="bring everything" disabled={busy} onClick={() => void take(() => gather(setSaid), 'gather')}>{T('Bring everything here', 'Traer todo acá', 'Перенести всё сюда')}</Button></p>
          </div>
        </div>
      )}
      <p role="status" className="mt-2 text-[0.9rem] text-soft empty:mt-0">{said}</p>
    </>
  );
}

function Stop({ share }: { share: FamilyLink }) {
  const end = async () => { try { await (family ?? open(share)).remove(); } catch (e) { if ((e as { status?: number }).status !== 404) return T('It didn\'t work. Try again', 'No funcionó. Probá de nuevo', 'Не получилось. Попробуйте ещё раз'); } await keep(null); family = null; ours.set({ notes: [] }); };
  return <p className="mt-10 border-t pt-4" data-press="stop sharing"><Sure ask={T('Delete the link and the comments? Press again', '¿Borrar el enlace y los comentarios? Tocá de nuevo', 'Удалить ссылку и комментарии? Нажмите ещё раз')} work={end}>{T('Stop sharing', 'Dejar de compartir', 'Закрыть доступ')}</Sure></p>;
}
const SeeIt = ({ share }: { share: FamilyLink }) => <a data-press="see as family" href={linkTo(share, { owner: true })} target="_blank" className="underline underline-offset-[0.2em] hover:text-stamp">{T('See it as your family does', 'Verlo como tu familia', 'Посмотреть, как видит семья')}</a>;

// What the website adds to the app
/** Whoever keeps the tree, answering their family. The tree usually starts from them. */
function useSpeaker(): Speaker {
  const tree = useStore(app, (x) => x.s?.family), root = tree?.root ? tree.people[tree.root] : undefined, me = root?.living ? root : undefined;
  return {
    me, name: mem.get('name', ''), keeps: true, mine: () => false, say: (e) => failed('comment', e),
    async write(n) { if (!family) throw new Error('No link'); await family.note(n, secret()); mem.set('name', n.name); ours.set({ notes: await told() }); },
    async drop(n) { await family?.unnote(n.id, secret()); ours.set({ notes: ours.get().notes.filter((x) => x.id !== n.id) }); },
  };
}
function FamilyTab() {
  const { notes } = useStore(ours, (x) => x), s = useStore(app, (x) => x.s), by = useSpeaker(), last = notes.at(-1)?.at ?? '', here = s ? cameIn(notes).map((k) => whoIs(s.family, k)).filter((p) => p !== undefined) : [];
  useExternalSync(() => { if (last) { mem.set('read-at', last); ours.set({ read: last }); } }, [last], 'servidor');
  if (!s) return null;
  const { share, agents } = s, wait = threads(notes).some((x) => !x.done);
  if (!share) return <Invite />;
  return (
    <>
      <h2 className="mb-3 text-[1.9rem]">{t.family}</h2>
      <h3 className="mb-2 text-[1.45rem]">{T('Invite them', 'Invitalos', 'Пригласить')}</h3>
      <Link key={share.id} share={share} />
      <h3 className="mt-9 mb-2 border-t border-ink pt-5 text-[1.45rem]">{T('What they wrote', 'Lo que escribieron', 'Что они написали')}</h3>
      {here.length > 0 && <Small className="mb-3">{T('Already here: ', 'Ya entraron: ', 'Уже здесь: ')}<Names people={here} see={see} /></Small>}
      {!!agents && wait && <div className="mb-4 bg-sheet px-3.5 py-3"><p>{T('Your AI can go through these with you, and fix the tree:', 'Tu IA puede repasarlos con vos, y corregir el árbol:', 'Ваш ИИ может разобрать их вместе с вами и исправить древо:')}</p><Code text={T('Read what my family wrote in Bisnonno, and let\'s fix what\'s wrong.', 'Leé lo que escribió mi familia en Bisnonno, y corrijamos lo que esté mal.', 'Прочитай, что написала моя семья в Bisnonno, и давай исправим ошибки.')} /></div>}
      <AllTalk notes={notes} by={by} empty={<p>{T('Nobody has written yet. Whoever opens the link says who they are, and can comment on anybody.', 'Todavía no escribió nadie. Quien abre el enlace dice quién es, y puede comentar sobre cualquiera.', 'Пока никто не написал. Каждый, кто откроет ссылку, говорит, кто он, и может написать о ком угодно.')}</p>} />
      <Stop share={share} />
    </>
  );
}
/** What they said about somebody, or under a question. */
function Said({ p, on }: { p?: Person; on?: Note['on'] }) {
  const { notes } = useStore(ours, (x) => x), share = useStore(app, (x) => !!x.s?.share), by = useSpeaker();
  return share && <>{p && <h3 className="mt-6 mb-2 text-[1.3rem]">{T('What the family says', 'Lo que cuenta la familia', 'Что рассказывает семья')}</h3>}<TalkAbout notes={notes} by={by} p={p} on={on} /></>;
}
const extras: Extras = {
  useFresh: () => useStore(ours, (x) => x.notes.filter((n) => n.at > x.read && n.is !== 'me' && !n.own).length),
  More: function More() { const share = useStore(app, (x) => x.s?.share); return share && <li><SeeIt share={share} /></li>; },
  Family: FamilyTab,
  Comments: Said,
  Answers: Said,
  Agent: AgentTab,
  Account,
  News: ResearchNews,
  Settings: AccountSettings,
};
/** Counted once it's kept, so turning the counting off is the last thing that isn't said. */
const noted = async (what: string, on: boolean, work: Promise<unknown>) => { await work; used('setting_changed', { what, to: on ? 'on' : 'off' }); };
async function choose(what: { mailed?: boolean; counted?: boolean }, path: string, on: boolean) {
  await api(path, { on });
  if (what.counted !== undefined) mem.set('uncounted', !on);
  app.set({ s: { ...kept(), account: { ...kept().account, ...what } } });
}
/** Who came in, and the way out. */
function Account() {
  const [busy, setBusy] = useState(false), [said, setSaid] = useState('');
  const out = async () => { setBusy(true); setSaid(''); try { await api('/api/leave', {}); location.href = homePage(); } catch (e) { console.error(e); setBusy(false); setSaid(failed('sign out', e)); } };
  return <Section name={T('Account', 'Cuenta', 'Аккаунт')}><SignedIn busy={busy} out={() => { pressed('sign out', 'settings'); void out(); }}><b className="font-semibold">{kept().account.email}</b></SignedIn><p role="alert" className="text-[0.9rem] font-semibold text-stamp not-empty:mt-2">{said}</p></Section>;
}
function AccountSettings() {
  const { counted, mailed } = kept().account;
  const forget = async () => {
    try { const { share } = kept(); if (share) await open(share).remove().catch((e: unknown) => { if ((e as { status?: number }).status !== 404) throw e; }); await api('/api/forget', { sure: true }); location.href = homePage(); } catch { return T('It didn\'t work. Try again', 'No funcionó. Probá de nuevo', 'Не получилось. Попробуйте ещё раз'); }
  };
  return (
    <>
      <Agents />
      <Research />
      <Section name={T('Emails and your data', 'Avisos y tus datos', 'Письма и ваши данные')}>
        <Tick on={mailed !== false} work={(on) => noted('emails', on, choose({ mailed: on }, '/api/mailed', on))} about={T('One email, until you look. It never says who wrote or what.', 'Un solo email, hasta que lo mires. Nunca dice quién escribió ni qué.', 'Одно письмо, пока вы не заглянете. В нём не сказано, кто написал и что.')}>{T('Email me when my family writes', 'Avisarme por email cuando mi familia escribe', 'Сообщать по почте, когда пишет семья')}</Tick>
        <Tick on={counted !== false} work={(on) => noted('counting', on, choose({ counted: on }, '/api/counted', on))} about={T('Things like "opened the map". Never names or what is in your tree.', 'Cosas como "abrió el mapa". Nunca nombres ni lo que hay en tu árbol.', 'Например, «открыта карта». Никаких имён и ничего из самого древа.')}>{T('Count what I use, to make Bisnonno better', 'Contar lo que uso, para mejorar Bisnonno', 'Учитывать, чем я пользуюсь, чтобы улучшать Bisnonno')}</Tick>
        <p className="mt-3"><Download press="download everything" work={async () => saveAs([await (await answered('/api/all.json')).text()], 'bisnonno.json', 'application/json')}>{T('Download everything we keep about you', 'Descargar todo lo que guardamos de vos', 'Скачать всё, что мы о вас храним')}</Download></p>
      </Section>
      <Section name={T('Delete account', 'Borrar la cuenta', 'Удаление аккаунта')}>
        <p data-press="delete account"><Sure ask={T('This can\'t be undone. Press again to delete everything', 'No se puede deshacer. Tocá de nuevo para borrar todo', 'Отменить это нельзя. Нажмите ещё раз, чтобы удалить всё')} work={forget}>{T('Delete my account and everything in it', 'Borrar mi cuenta y todo lo que tiene', 'Удалить мой аккаунт и всё, что в нём есть')}</Sure></p>
      </Section>
    </>
  );
}

// Coming in
const WHY = (why: string) => ({ cancelled: T('You closed Google before finishing. Nothing was saved.', 'Cerraste Google antes de terminar. No se guardó nada.', 'Вы закрыли Google, не закончив вход. Ничего не сохранено.'), many: T('Too many tries. Wait an hour.', 'Demasiados intentos. Esperá una hora.', 'Слишком много попыток. Подождите час.'), link: T('That link was used already, or it has expired. Come in with Google instead.', 'Ese enlace ya se usó, o venció. Entrá con Google.', 'Эта ссылка уже использована или устарела. Войдите через Google.'), other: T('That email already belongs to another account here.', 'Ese email ya es de otra cuenta acá.', 'Этот адрес уже относится к другому аккаунту.') } as Record<string, string>)[why] ?? T('Google didn\'t let you in. Try again in a minute.', 'Google no te dejó entrar. Probá en un minuto.', 'Google не пустил вас. Попробуйте через минуту.');
function Door({ why }: { why?: string }) {
  const back = useBack();
  return (
    <DoorPage home>
      <h1 className="mb-4 text-[2.6rem]">{T('Find the people you come from', 'Encontrá a la gente de la que venís', 'Найдите людей, от которых вы произошли')}</h1>
      <p>{T('Bring the family tree you already have, or connect Claude, ChatGPT or another AI and start from what you remember. It\'s free.', 'Traé el árbol que ya tenés, o conectá Claude, ChatGPT u otra IA y empezá por lo que recordás. Es gratis.', 'Загрузите готовое древо или подключите Claude, ChatGPT или другой ИИ и начните с того, что помните. Это бесплатно.')}</p>
      {why && <p role="alert" className="mt-3 bg-wash px-3.5 py-3">{WHY(why)}</p>}
      {back && <p className="mt-3 bg-ground px-3.5 py-3">{T('The file you opened goes into your account when you come in.', 'El archivo que abriste pasa a tu cuenta cuando entres.', 'Открытый вами файл попадёт в аккаунт, когда вы войдёте.')} <a className="underline underline-offset-[0.2em] hover:text-stamp" href={back}>{T('Go back to it', 'Volver al archivo', 'Вернуться к нему')}</a></p>}
      <GoogleButton />
      {IN_X.test(navigator.userAgent) && <ForComputer />}
      <p className="mb-4 flex flex-wrap gap-x-4 gap-y-1">
        <a data-press="invented family" className="underline underline-offset-[0.2em] hover:text-stamp" href={paths.demo[lang === 'es' ? 'es' : 'en']}>{T('See an example tree', 'Ver un árbol de ejemplo', 'Посмотреть пример древа')}</a>
        <a data-press="look without account" className="underline underline-offset-[0.2em] hover:text-stamp" href={PAGES[lang]}>{T('Open a file without an account', 'Abrir un archivo sin cuenta', 'Открыть файл без регистрации')}</a>
      </p>
      <Small>{T('We only get your email address from Google. We store your tree so you can open it anywhere, and so the agent you connect can work on it. ', 'De Google recibimos solo tu email. Guardamos tu árbol para que lo abras en cualquier lado, y para que trabaje en él el agente que conectes. ', 'От Google мы получаем только ваш адрес почты. Древо хранится у нас, чтобы вы могли открыть его где угодно, а подключённый вами агент мог с ним работать. ')}<a className="underline underline-offset-[0.2em]" href={lang === 'es' ? '/es/privacidad/' : '/privacy/'}>{T('What we keep', 'Qué guardamos', 'Что мы храним (на английском)')}</a>.<br /><OtherLanguages />{REPO && <>{T(' Rather keep it at home? ', ' ¿Preferís tenerlo en casa? ', ' Хотите хранить всё у себя? ')}<a className="underline underline-offset-[0.2em]" href={REPO}>{T('Run it on your computer', 'Usalo en tu computadora', 'Запустите на своём компьютере')}</a>{T(', for free.', ', gratis.', ', это бесплатно.')}</>}</Small>
    </DoorPage>
  );
}

/** The tree they had open is in their account now, and so is what they came for. */
function landed(w: Waiting) {
  if (w.why === 'link') { ours.set({ called: w.title }); app.set({ tab: 'family' }); }
  else app.set({ note: T('Your tree is saved. Sign in on any device and it\'s there.', 'Tu árbol está guardado. Entrá desde cualquier dispositivo y ahí está.', 'Древо сохранено. Войдите с любого устройства, и оно будет там.') });
}

let begun = false;
async function begin() {
  if (begun) return;
  begun = true;
  let why = /^#sorry=(\w+)$/.exec(location.hash)?.[1];
  const once = /^#in=([\w-]{43})$/.exec(location.hash)?.[1];
  if (why || once) history.replaceState(null, '', location.pathname);
  if (once) await fetch(at('/api/enter'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ link: once }) }).then((r) => { if (!r.ok) why = 'link'; }, () => {});
  if (why) ours.set({ why });
  await expect();
  await start(host);
  await arrive(landed);
  document.addEventListener('visibilitychange', () => { often.touch(); void look(); if (!document.hidden && family) void told().then((notes) => ours.set({ notes }), () => {}); });
  addEventListener('focus', () => { often.touch(); void look(); });
  for (const e of ['pointerdown', 'pointermove', 'wheel', 'keydown']) addEventListener(e, () => { often.touch(); }, { passive: true });
  // Now and then, only while somebody is looking, and an agent is connected or about to be, or we may be adding something.
  // Somebody starting out is waiting to see their agent arrive.
  setInterval(() => { const { s, tab } = app.get(); if ((empty || s?.agents || s?.account.research?.on || tab === 'chat') && often.due(empty ? 4000 : 20_000)) void look(); }, 4000);
}
export default function OnlineApp() {
  const { door, why } = useStore(ours, (x) => x), comes = useArriving();
  useCounting();
  useExternalSync(() => { void begin(); }, [], 'servidor');
  if (door) return <Door why={why} />;
  return comes ? <Arriving then={landed} /> : <App extras={extras} />;
}
