'use client';

import { type ComponentType, type ReactNode, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { cn } from 'cn';
import { Button, buttonVariants } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { NativeSelect } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Finder, GRADES, Key, Keys, Lines, Names, OR_FAMILY, Paragraphs, Small, Web } from '@/components/tree';
import { TreeProvider, type TreeView, useTree } from '@/components/tree/context';
import { Fan, type Zoomable } from '@/components/tree/fan';
import { Doubles, doublesOf } from '@/components/tree/doubles';
import { ImportReport } from '@/components/tree/import-report';
import { From } from '@/components/tree/person';
import { Album, albumOf, Look } from '@/components/tree/pictures';
import { hasMap, MapStage, PlaceList, PlacePanel } from '@/components/tree/places';
import { dated, Timeline } from '@/components/tree/timeline';
import { CopyButton, Windows } from '@/components/windows';
import { useExternalSync } from '@/hooks/use-external-sync';
import { saveAs } from '@/lib/browser';
import { whoIs } from '@/lib/people';
import { look as lookNow, type Look as Colours, wear } from '@/lib/look';
import { plain } from '@/lib/plain.js';
import { sureOf } from '@/lib/proof.js';
import { count, LANGS, lang, type Said, T } from '@/lib/say';
import { useStore } from '@/lib/store';
import type { Family, Lang, Person, Task, Told } from '@/lib/types';
import { openWindow } from '@/lib/windows';
import { speak } from '@/lib/words.js';
import { Bring, Chat, Rich, USAGE } from './chat';
import { Download } from './download';
import { PersonPanel } from './person';
import { Next } from './start';
import { TakeOut } from '@/components/tree/take-out';
import { answered, api, app, asksAbout, bringTree, chatIsTab, go, host, joiner, kept, phone, see, type Tab, t, take, tabNow, toMap, turn, waitingFor } from './state';

/** What only the website has. */
export interface Extras {
  Top: ComponentType; More: ComponentType; Family: ComponentType; Comments: ComponentType<{ p: Person }>; Agent: ComponentType; Settings: ComponentType;
  /** How many comments nobody has read. */
  useFresh: () => number;
}
const none = () => 0;

export function App({ extras }: { extras?: Extras }) {
  const x = useStore(app, (s) => s), { s } = x, small = useSyncExternalStore(phone.subscribe, phone.get, () => false), [dropping, setDropping] = useState(false), accept = useEffectEvent((files: FileList) => { if (s) void take(files); });
  useExternalSync(() => {
    const paste = (e: ClipboardEvent) => { if (e.clipboardData?.files.length) { e.preventDefault(); accept(e.clipboardData.files); } };
    const over = (e: DragEvent) => { e.preventDefault(); setDropping(true); }, out = (e: DragEvent) => { if (!e.relatedTarget) setDropping(false); };
    const drop = (e: DragEvent) => { e.preventDefault(); setDropping(false); if (e.dataTransfer?.files.length) accept(e.dataTransfer.files); };
    addEventListener('paste', paste); addEventListener('dragover', over); addEventListener('dragleave', out); addEventListener('drop', drop);
    return () => { removeEventListener('paste', paste); removeEventListener('dragover', over); removeEventListener('dragleave', out); removeEventListener('drop', drop); };
  }, [], 'dom');
  const family = s?.family, view = useMemo<TreeView | null>(() => family ? { family, see, place: hasMap(family) ? toMap : undefined, open: (p) => host.at(`/pages/${p.page}`), look: (list, i) => app.set({ look: { list, i } }), title: (y) => plain(y.title, lang) ?? '', says: (y) => plain(y.says, lang) } : null, [family]);
  if (x.broken) return <p className="m-4 bg-wash px-3.5 py-3">{x.broken}</p>;
  if (!s || !view) return null;
  const full = { chat: chatIsTab(small), tree: true, map: !!s.family.root && hasMap(s.family), time: dated(s.family), pictures: albumOf(s.family).length > 0, stories: [s.family.stories, s.family.questions, s.family.branches].some((all) => all?.length), todo: true, log: true, family: !!extras };
  // Somebody who has just come in to the website has one thing to do, so there is nothing else to press.
  const fresh = !!extras && !Object.keys(s.family.people).length, asked = tabNow(x.tab, small), tab = fresh ? 'chat' : full[asked] ? asked : 'tree', shown = fresh ? [] : (Object.keys(full) as Tab[]).filter((k) => full[k]);
  return (
    <TreeProvider value={view}>
      <Tabs value={tab} onValueChange={(to) => turn(to as Tab)} className="grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] overflow-hidden">
        <Header tabs={shown} tab={tab} Top={extras?.Top} More={extras?.Settings} useFresh={extras?.useFresh ?? none} />
        <main className={cn('grid min-h-0', extras ? 'grid-cols-[minmax(0,1fr)]' : 'grid-cols-[minmax(21rem,27rem)_minmax(0,1fr)] phone:grid-cols-[minmax(0,1fr)]')}>
          {!extras && (!small || tab === 'chat') && <Chat />}
          {(extras || tab !== 'chat') && <TabsContent key={tab} value={tab} className="grid min-h-0"><Work tab={tab} extras={extras} /></TabsContent>}
        </main>
      </Tabs>
      {x.look && <Look list={x.look.list} i={x.look.i} turn={(i) => app.set({ look: x.look && { ...x.look, i } })} close={() => app.set({ look: null })} />}
      {extras && x.note && <div role="alert" className="fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-120 items-start gap-3 border border-ink bg-wash px-3.5 py-3"><p className="flex-1">{x.note}</p><Button variant="plain" onClick={() => app.set({ note: null })}>{t.close}</Button></div>}
      <Notices />
      <Windows />
      {dropping && <div className="pointer-events-none fixed inset-3 z-50 grid place-items-center border-[3px] border-dashed border-stamp bg-(--veil-paper) font-heading text-[2.2rem]">{t.drop}</div>}
    </TreeProvider>
  );
}

const Badge = ({ children, label }: { children: ReactNode; label?: string }) => <b aria-label={label} className="ml-1.5 rounded-full bg-seal px-[0.42rem] text-[0.82rem] font-semibold text-white phone:ml-1">{children}</b>;
function Header({ tabs, tab, Top, More, useFresh }: { tabs: Tab[]; tab: Tab; Top?: ComponentType; More?: ComponentType; useFresh: () => number }) {
  const { family } = useTree(), demo = useStore(app, (x) => x.s?.demo), live = useStore(app, (x) => !!x.live), fresh = useFresh(), waiting = family.tasks.filter((x) => !x.done).length + waitingFor(family).length;
  const many = (k: Tab) => (k === 'todo' ? waiting : k === 'family' ? fresh : 0);
  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-ink px-[1.15rem] py-2 phone:gap-x-1 phone:gap-y-0 phone:px-0 phone:pt-1.5 phone:pb-0">
      <p className="font-heading text-[2.1rem] leading-none tracking-[-0.03em] phone:mr-auto phone:ml-4 phone:text-[1.75rem]">Bisnonno</p>
      {demo && <p className="text-[0.9rem] text-stamp phone:order-1 phone:w-full phone:px-4 phone:pb-1">{t.demo}</p>}
      <TabsList aria-label="Bisnonno" className={cn('ml-auto gap-1 phone:order-2 phone:m-0 phone:w-full phone:gap-0 phone:overflow-x-auto phone:border-t phone:px-1.5 phone:[scrollbar-width:none]', !tabs.length && 'phone:hidden')}>
        {tabs.map((k) => <TabsTrigger key={k} value={k} onClick={() => { if (k === tab) turn(k); }} className={cn('py-2 phone:px-2 data-selected:shadow-[inset_0_-2px_var(--ink)] phone:min-h-11 phone:flex-[1_0_auto] phone:py-0 phone:text-[0.95rem]')}>{(t as Record<string, string>)[k]}{k === 'chat' && live && tab !== 'chat' && <Badge label={t.thinking}>…</Badge>}{many(k) > 0 && <Badge>{many(k)}</Badge>}</TabsTrigger>)}
      </TabsList>
      {Top && <Top />}
      <Button variant="nav" className="phone:mr-2" onClick={() => openWindow((close) => <Settings close={close} More={More} />)}>{t.settings}</Button>
    </header>
  );
}

const focus = (e: HTMLElement | null) => e?.focus({ preventScroll: true });
const panel = 'min-h-0 overflow-y-auto border-l bg-sheet px-5 pt-5 pb-8 outline-none [overflow-wrap:anywhere]';
function Work({ tab, extras }: { tab: Tab; extras?: Extras }) {
  const { family } = useTree(), picked = useStore(app, (x) => x.picked), spot = useStore(app, (x) => x.spot);
  if (tab === 'map') return (
    <section className="relative grid min-h-0 grid-cols-[minmax(0,1fr)_min(24rem,45%)] overflow-hidden phone:grid-cols-[minmax(0,1fr)] phone:grid-rows-[46%_54%]">
      <div className="relative min-h-0 overflow-hidden"><MapStage picked={spot} onPick={toMap} /></div>
      <aside key={spot} ref={spot ? focus : undefined} tabIndex={-1} onKeyDown={(e) => { if (e.key === 'Escape' && spot) toMap(null); }} className={cn(panel, 'relative phone:border-t phone:border-l-0 phone:border-ink')}>{spot ? <PlacePanel id={spot} close={() => toMap(null)} /> : <PlaceList onPick={toMap} />}</aside>
    </section>
  );
  if (tab === 'tree' && family.root && extras) return <div className="flex min-h-0 min-w-0 flex-col"><Next Share={extras.Top} /><TreeStage p={picked ? family.people[picked] : undefined} extras={extras} /></div>;
  if (tab === 'tree') return family.root ? <TreeStage p={picked ? family.people[picked] : undefined} extras={extras} /> : <section className="grid place-content-center p-8 text-center text-soft"><h2 className="mb-2.5 text-[1.9rem] text-ink">{t.empty}</h2><p>{t.emptyText}</p></section>;
  return (
    <section key={tab} className="min-h-0 overflow-y-auto px-6 pt-6 pb-12 phone:px-4 phone:pt-5">
      <div className={cn(tab === 'pictures' ? 'max-w-312' : 'max-w-168')}>{tab === 'time' ? <Timeline /> : tab === 'pictures' ? <Album /> : tab === 'stories' ? <Stories /> : tab === 'todo' ? <Todo /> : tab === 'log' ? <Log /> : extras && (tab === 'chat' ? <extras.Agent /> : <extras.Family />)}</div>
    </section>
  );
}
function TreeStage({ p, extras }: { p?: Person; extras?: Extras }) {
  const { family } = useTree(), at = useRef<Zoomable>(null), [words] = useState(() => ({ tree: t.tree, proven: t.proven, probable: t.probable, lead: t.lead, family: GRADES('family') }));
  return (
    <section className={cn('relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden', p && 'fold:grid fold:grid-rows-[46%_54%]')}>
      <Finder family={family} onPick={see} className={cn('z-1 w-60 flex-none wide:absolute! wide:top-4 wide:left-5 phone:mx-4 phone:mt-3', p && 'fold:hidden')} />
      <Fan ref={at} family={family} picked={p?.id ?? null} words={words} grade={sureOf} onPick={see} className={cn('fan grid min-h-0 flex-1 place-items-center px-5 pt-16 pb-3 phone:px-2 phone:pt-2', p && 'min-[1200px]:pr-[25.2rem] fold:px-2 fold:py-2.5')} />
      <Keys className={cn('flex-none px-5 pb-3.5 phone:px-4', p && 'fold:hidden')}>
        <Key kind="proven">{family.links.some((l) => sureOf(l) === 'family') ? OR_FAMILY() : t.proven}</Key><Key kind="probable">{t.probable}</Key><Key kind="missing">{t.missing}</Key>
        <li><Button variant="plain" size="sm" onClick={() => at.current?.whole()}>{t.zoom}</Button></li>
        {extras && <extras.More />}
      </Keys>
      {p && <aside key={p.id} id="person" ref={focus} tabIndex={-1} onKeyDown={(e) => { if (e.key === 'Escape') see(null); }} className={cn(panel, 'absolute inset-y-0 right-0 z-2 w-[min(24rem,100%)] fold:relative fold:w-auto fold:border-t fold:border-l-0 fold:border-ink fold:px-6')}><PersonPanel p={p} Comments={extras?.Comments} /></aside>}
    </section>
  );
}

function Stories() {
  const { family, title } = useTree(), list = (all: Told[] | undefined, name: string, who = false) => !!all?.length && <section className="mt-10 first:mt-0"><h2 className="mb-3 text-[1.9rem]">{name}</h2>{all.map((x) => <article key={x.title} className="border-t py-4"><h3 className="text-[1.3rem]">{x.title}</h3>{!!x.people?.length && <p className="mt-1.5"><Names people={x.people.map((k) => whoIs(family, k)).filter((p) => p !== undefined)} see={see} /></p>}<Paragraphs text={x.text} />{who && <From sources={x.sources} title={title} />}</article>)}</section>;
  return (
    <>
      {family.stories?.map((x) => <section key={x.title} className="mt-10 first:mt-0"><h2 className="text-[1.9rem]">{x.title}</h2><Paragraphs text={x.text} /><From sources={x.sources} title={title} /></section>)}
      {list(family.questions, T('To ask the family', 'Para preguntarle a la familia', 'Что спросить у семьи'))}
      {list(family.branches, T('Other branches', 'Otras ramas', 'Другие ветви'), true)}
    </>
  );
}

function Card({ x }: { x: Task }) {
  return (
    <article className={cn('border-t py-[1.1rem] [overflow-wrap:anywhere]', x.done && 'opacity-60')}>
      <h3 className="mb-1.5 text-[1.3rem]">{x.title}</h3>
      {x.details && <p className="mb-3"><Rich text={x.details} /></p>}
      {x.message && <blockquote className="mb-3 bg-sheet px-3.5 py-3 whitespace-pre-line">{x.message}</blockquote>}
      {x.translation && <Collapsible><CollapsibleTrigger className="py-1">{t.show}</CollapsibleTrigger><CollapsibleContent><Lines>{x.translation}</Lines></CollapsibleContent></Collapsible>}
      {!x.done && x.kind === 'open' && <Small className="mb-2">{t.back}</Small>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">{x.url && <Web href={x.url}>{t.openSite}</Web>}{x.message && <CopyButton value={x.message} />}<Button variant="plain" onClick={() => go(api('/api/task', { id: x.id, done: !x.done }))}>{x.done ? t.undone : t.done}</Button></div>
    </article>
  );
}
/** What only a person can do: read a document, ask somebody, open a site that doesn't want robots. */
function Todo() {
  const { family } = useTree(), all = family.tasks.toReversed(), now = all.filter((x) => !x.done), past = all.filter((x) => x.done), links = waitingFor(family), twice = doublesOf(family).length;
  return (
    <>
      <h2 className="mb-4 text-[1.9rem]">{t.todo}</h2>
      {links.map((l) => { const says = asksAbout(l); return says && <article key={`${l.child} ${l.parent}`} className="border-t py-[1.1rem]"><h3 className="mb-1.5 text-[1.3rem]">{t.readyTitle(family.people[l.child].name, family.people[l.parent].name)}</h3><p>{says[0]}</p><Lines className="mt-1 mb-3 text-[0.9rem] text-soft">{says[1]}</Lines><Button variant="line" onClick={() => { see(l.child); setTimeout(() => document.getElementById('checks')?.scrollIntoView(), 50); }}>{t.readIt}</Button></article>; })}
      {now.map((x) => <Card key={x.id} x={x} />)}
      {!now.length && !links.length && !twice && <p>{t.todoEmpty}</p>}
      <Doubles how={joiner} className={cn((now.length > 0 || links.length > 0) && 'mt-8')} />
      {past.length > 0 && <Collapsible className="mt-10 border-t pt-3"><CollapsibleTrigger className="py-1 text-soft">{T('Already done', 'Ya hecho', 'Уже сделано')} ({past.length})</CollapsibleTrigger><CollapsibleContent><div className="mt-3">{past.map((x) => <Card key={x.id} x={x} />)}</div></CollapsibleContent></Collapsible>}
    </>
  );
}
/** Every search, also the ones that found nothing. */
function Log() {
  const { family } = useTree(), log = kept().log, second = t.second as Record<string, string>;
  return (
    <>
      <h2 className="mb-4 text-[1.9rem]">{t.log}</h2>
      {!log.length && !family.searched?.length && <p>{t.logEmpty}</p>}
      {log.toReversed().map((x, i) => (
        <article key={log.length - i} className="border-t py-[1.1rem] [overflow-wrap:anywhere]">
          {x.type === 'second' ? <><h3 className="mb-1.5 text-[1.3rem]">{t.secondOf}: {x.child}, {x.parent}</h3><p>{second[x.result]}</p><Small className="mt-1">{t.saw(x as never)}</Small></>
            : <><h3 className="mb-1.5 text-[1.3rem]">{[x.place, x.record, x.years].filter(Boolean).join(', ')}</h3><p>{x.result}</p><Small className="mt-1">{t.lookedFor}: {x.target}. {t.read}: {x.read}{x.control && `. ${t.control}: ${x.control}`}</Small></>}
        </article>
      ))}
      {family.searched?.map((x, i) => <article key={`s${i}`} className="border-t py-[1.1rem]"><h3 className="mb-1.5 text-[1.3rem]">{x.title}</h3><Lines>{x.text}</Lines></article>)}
    </>
  );
}

// Windows
/** The tree with its photos and scans, put together here so it never passes through anybody else. */
async function withPhotos(tell: (x: string) => void) {
  const [{ pagesIn }, { treeZip }] = await Promise.all([import('@/lib/gedcom.js'), import('@/lib/zip.js')]), ged = await (await answered('/api/tree.ged?pictures=1')).text();
  saveAs((await treeZip(ged, pagesIn(ged), async (p: string) => (await answered(`/pages/${p}`)).arrayBuffer(), (n: number, all: number) => tell(`${n} / ${all}`))) as BlobPart[], 'family.zip', 'application/zip');
}
interface Models { models: { id: string; name: string }[]; chosen: string }
const LOOKS: Record<Colours, Said> = { device: ['Same as my device', 'Igual que mi dispositivo', 'Как на устройстве'], light: ['Light', 'Claro', 'Светлое'], dark: ['Dark', 'Oscuro', 'Тёмное'] };
function Settings({ close, More }: { close: () => void; More?: ComponentType }) {
  const s = kept(), a = s.account, [models, setModels] = useState<Models | string | null>(null), row = 'mt-4', b = 'font-semibold';
  useExternalSync(() => { let here = true; if (a.mode) void api<Models>('/api/models').then((m) => { if (here) setModels(m); }, (e: unknown) => { if (here) setModels(plain((e as Error).message, lang) ?? ''); }); return () => { here = false; }; }, [a.mode], 'servidor');
  return (
    <>
      <DialogTitle>{t.settings}</DialogTitle>
      {a.mode && (
        <>
          <p className={row}><b className={b}>{t.account}</b><br />{a.mode === 'plan' ? <>{a.email && <>{a.email}<br /></>}{t.plan} · <Web href={USAGE}>{t.usage}</Web></> : t.key}</p>
          <p className={row}><Label htmlFor="model">{t.model}</Label>{models && typeof models === 'object' ? <NativeSelect id="model" defaultValue={models.chosen} onChange={(e) => go(api('/api/model', { id: e.currentTarget.value }))}>{models.models.map((m) => <option key={m.id} value={m.id}>{m.name ?? m.id}</option>)}</NativeSelect> : <NativeSelect id="model" disabled><option>{models}</option></NativeSelect>}</p>
        </>
      )}
      {!host.online && <p className={row}><b className={b}>{t.folder}</b><br /><code className="text-[0.9rem]">{s.folder}</code></p>}
      <p className={row}><Label htmlFor="lang">{t.language}</Label><NativeSelect id="lang" defaultValue={lang} onChange={(e) => speak(e.currentTarget.value as Lang)}>{Object.entries(LANGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</NativeSelect></p>
      <p className={row}><Label htmlFor="look">{T('Appearance', 'Apariencia', 'Оформление')}</Label><NativeSelect id="look" defaultValue={lookNow()} onChange={(e) => wear(e.currentTarget.value as Colours)}>{Object.entries(LOOKS).map(([k, v]) => <option key={k} value={k}>{T(...v)}</option>)}</NativeSelect></p>
      <p className={row}><Bring /><br /><span className="text-[0.9rem] text-soft">{t.bringText}</span></p>
      <p className={row}><Download work={async () => saveAs([await (await answered('/api/tree.ged')).text()], 'family.ged', 'text/plain')}>{t.export}</Download><br /><span className="text-[0.9rem] text-soft">{t.exportText}</span><br /><Download small work={withPhotos}>{T('Download it with photos and scans', 'Descargarlo con fotos y documentos', 'Скачать с фото и документами')}</Download>{!!s.family.root && <><br /><Button variant="plain" size="sm" onClick={() => { close(); openWindow((shut) => <TakeOut family={s.family} title={t.tree} first="print" close={shut} />); }}>{T('Print it, or take it to Excel', 'Imprimirlo, o llevarlo a Excel', 'Распечатать или открыть в Excel')}</Button></>}</p>
      <p className={row}><Web href={lang === 'es' ? 'https://bisnonno.com/es/#ask' : 'https://bisnonno.com/#ask'}>{t.help}</Web></p>
      {More && <More />}
      <DialogFooter>
        {(a.mode || a.planRefused) && <Button variant="plain" onClick={() => { close(); go(api<{ confirmed?: boolean }>('/api/logout', {}).then((r) => { if (!r.confirmed) app.set({ note: t.outMaybe }); })); }}>{t.out}</Button>}
        <Button onClick={close}>{t.close}</Button>
      </DialogFooter>
    </>
  );
}
/** What the app says by itself: a file arrived, the plan ran out, somebody has just come in. */
function Notices() {
  const { found, asks, limit, welcome } = useStore(app, (x) => x), { family } = useTree();
  const box = (close: () => void, kids: ReactNode) => <Dialog open onOpenChange={(open) => { if (!open) close(); }}><DialogContent>{kids}</DialogContent></Dialog>;
  if (asks) { const no = () => app.set({ asks: null }); return box(no, <><DialogTitle>{t.replace}</DialogTitle><p className="mt-3">{t.replaceText}</p><DialogFooter><Button variant="plain" onClick={no}>{t.no}</Button><Button onClick={() => void bringTree(asks, true)}>{t.yes}</Button></DialogFooter></>); }
  if (found) return box(() => app.set({ found: null }), <Found family={family} />);
  if (limit) { const shut = () => app.set({ limit: false }); return box(shut, <><Small>ChatGPT</Small><DialogTitle>{t.limit}</DialogTitle><p className="mt-3">{t.limitText}</p><DialogFooter><Button variant="plain" onClick={shut}>{t.close}</Button><a href={USAGE} target="_blank" rel="noopener" className={buttonVariants()}>{t.usage}</a></DialogFooter></>); }
  if (welcome) { const shut = () => app.set({ welcome: false, ready: app.get().ready + 1 }); return box(shut, <><Small>ChatGPT</Small><DialogTitle>{t.welcome}</DialogTitle><p className="mt-3">{t.welcomeText} <Web href={USAGE}>{t.usage}</Web></p><DialogFooter><Button onClick={shut}>{t.got}</Button></DialogFooter></>); }
  return null;
}
function Found({ family }: { family: Family }) {
  const r = useStore(app, (x) => x.found), [chosen, setChosen] = useState(family.root);
  if (!r) return null;
  return (
    <>
      <DialogTitle>{t.got2(count(r.people))}</DialogTitle>
      <p className="mt-3">{t.gotText}</p>
      {r.living > 0 && <p className="mt-3">{t.gotLiving(count(r.living))}</p>}
      <ImportReport r={r} />
      {r.kept && <Small className="mt-3">{t.kept} {!host.online && <code>{r.kept}</code>}</Small>}
      <h3 className="mt-5 text-[1.3rem]">{t.who}</h3><Small className="mt-1 mb-2">{t.whoText}</Small>
      <Finder family={family} value={family.root ? family.people[family.root].name : ''} onPick={setChosen} />
      <DialogFooter><Button onClick={() => { app.set({ found: null }); go(api('/api/root', { id: chosen })); }}>{t.start}</Button></DialogFooter>
    </>
  );
}
