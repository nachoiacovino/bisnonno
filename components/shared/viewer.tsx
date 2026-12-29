'use client';

import { type FormEvent, type ReactNode, useMemo, useRef, useState } from 'react';
import { cn } from 'cn';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Input, NativeSelect, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Close, Dot, Finder, GRADES, Key, Keys, Leads, Lines, NameButton, Names, OR_FAMILY, Paragraphs, Partly, seatsOf, Small, span, Unsure, Web, Zooms } from '@/components/tree';
import { TreeProvider, type TreeView, useTree } from '@/components/tree/context';
import { Doubles, MergeWith } from '@/components/tree/doubles';
import { Fan, type Zoomable } from '@/components/tree/fan';
import { Born, Died, Doubts, From, imported, Life, paperOf, Papers, Relatives } from '@/components/tree/person';
import { Album, albumOf, Cards, Look, PageShot, travelsOf } from '@/components/tree/pictures';
import { hasMap, MapStage, PlaceList, PlacePanel } from '@/components/tree/places';
import { AllTalk, type Speaker, TalkAbout, TalkForm } from '@/components/tree/talk';
import { Timeline } from '@/components/tree/timeline';
import { Copy, Sure, Windows } from '@/components/windows';
import { PHOTOS, TREES, typed } from '@/lib/browser';
import { hasRelatives, relatives } from '@/lib/kin.js';
import { keyOf, whoIs } from '@/lib/people';
import { notes as notesIn, plain, reason } from '@/lib/plain.js';
import { best } from '@/lib/proof.js';
import { count, LANGS, lang, some, T } from '@/lib/say';
import { PAGES } from '@/lib/shared-tree';
import { useStore } from '@/lib/store';
import { inside } from '@/lib/talk.js';
import type { Family, Lang, Link, Note, Person, Picture, Source, Told } from '@/lib/types';
import { openWindow } from '@/lib/windows';
import { TakeOutThis } from './found';
import * as tree from './state';

const words = () => ({ tree: T('Tree', 'Árbol', 'Древо', 'Árvore', 'Stammbaum'), proven: GRADES('proven'), family: GRADES('family'), probable: GRADES('probable'), lead: GRADES('lead') });
const TABS = (): [tree.View, string][] => [['tree', T('Tree', 'Árbol', 'Древо', 'Árvore', 'Stammbaum')], ['people', T('People', 'Personas', 'Люди', 'Pessoas', 'Personen')], ['cousins', T('Relatives', 'Parientes', 'Родня', 'Parentes', 'Verwandte')], ['map', T('Map', 'Mapa', 'Карта', 'Mapa', 'Karte')], ['time', T('Timeline', 'Tiempo', 'Время', 'Linha do tempo', 'Zeitleiste')], ['pictures', T('Photos', 'Fotos', 'Фото', 'Fotos', 'Fotos')], ['stories', T('Stories', 'Historias', 'Истории', 'Histórias', 'Geschichten')]];
const first = (p: Person) => p.name.split(' ')[0];

export function Viewer({ family }: { family: Family }) {
  const s = useStore(tree.store, (x) => x), me = tree.meIn(s), stage = useRef<HTMLDivElement>(null);
  const eye = me?.id ?? family.root, relatedTo = useMemo(() => hasRelatives(family as never, eye), [family, eye]);
  const full: Partial<Record<tree.View, boolean>> = { tree: true, people: true, cousins: !!family.branches || relatedTo, map: hasMap(family), time: true, pictures: albumOf(family).length > 0, stories: !!(family.stories ?? family.questions) };
  const view = full[s.view] ? s.view : 'tree', side = s.side && (/^(all|place )/.test(s.side) || family.people[s.side]) ? s.side : null, spot = side?.startsWith('place ') ? side.slice(6) : null;
  const known = useMemo<TreeView>(() => ({ family, see: tree.see, place: hasMap(family) ? (at) => tree.go({ view: 'map', side: `place ${at}` }) : undefined, open: tree.openPicture, look: tree.look, title: (x) => plain(x.title, lang) ?? '', says: (x) => x.says }), [family]);
  // Inside a picture, going somewhere else closes it for good.
  const inLook = useMemo<TreeView>(() => ({ ...known, see: (id) => tree.leaveLook({ side: id }), place: known.place && ((at) => tree.leaveLook({ view: 'map', side: `place ${at}` })) }), [known]);
  const list = !/^(tree|map)$/.test(view), aside = side === 'all' ? <Comments key="all" /> : spot ? <PlacePanel key={spot} id={spot} close={() => tree.go({ side: null })}>{view === 'map' && <p className="mt-5"><Button variant="plain" onClick={() => tree.go({ side: null })}>{T('All the places', 'Todos los lugares', 'Все места', 'Todos os lugares', 'Alle Orte')}</Button></p>}<TalkOn on={{ what: 'place', id: spot, title: family.places?.[spot]?.name ?? '' }} /></PlacePanel> : side ? <PersonPanel key={side} p={family.people[side]} /> : view === 'map' ? <PlaceList onPick={(id) => tree.go({ side: `place ${id}` })} /> : null;
  const screen = { tree: <TreeStage picked={side} />, people: <People />, cousins: <Cousins eye={eye} me={me} />, map: <MapStage picked={spot} onPick={(id) => tree.go({ side: `place ${id}` })} />, time: <Timeline how={me && tree.kinOf} />, pictures: <Album />, stories: <Stories /> }[view];
  return (
    <TreeProvider value={known}>
      <Tabs value={view} onValueChange={(to) => tree.go({ view: to as tree.View, side: null })} className="grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_minmax(0,1fr)_auto]">
        <Bar me={me} />
        <TabsList aria-label={s.title} className="overflow-x-auto border-y border-ink px-1.5 [scrollbar-width:none] phone:px-0">
          {TABS().map(([k, name]) => full[k] && <TabsTrigger key={k} value={k} onClick={() => { if (k !== view) return; stage.current?.scrollTo(0, 0); tree.go({ view: k, side: null }); }} className="min-h-11 flex-none data-selected:font-semibold data-selected:shadow-[inset_0_-3px_var(--stamp)] phone:flex-[1_0_auto] phone:px-1.5 phone:text-[0.95rem]">{name}</TabsTrigger>)}
        </TabsList>
        <TabsContent key={view} value={view} className={cn('relative grid min-h-0 overflow-hidden', aside ? 'grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)] phone:grid-cols-[minmax(0,1fr)]' : 'grid-cols-[minmax(0,1fr)]', aside && (list ? 'phone:grid-rows-[100%]' : 'phone:grid-rows-[42%_58%]'))}>
          <div ref={stage} className={cn('relative min-h-0 min-w-0', list ? 'overflow-y-auto' : 'grid overflow-hidden')}>
            {list ? <div className={cn('mx-auto px-[1.15rem] pt-6 pb-16', view === 'pictures' ? 'max-w-312' : 'max-w-176')}>{screen}</div> : screen}
          </div>
          {/* Over a list there is nothing to keep in view, so on a phone the person gets the whole screen. */}
          {aside && <aside key={side ?? 'places'} ref={side ? focus : undefined} tabIndex={-1} onKeyDown={(e) => { if (e.key === 'Escape' && side) tree.go({ side: null }); }} className={cn('relative min-h-0 overflow-y-auto border-l bg-sheet px-5 pt-5 pb-10 outline-none [overflow-wrap:anywhere] phone:border-t phone:border-l-0 phone:border-ink phone:px-4', list && 'phone:absolute phone:inset-0 phone:z-4 phone:border-t-0')}>{aside}</aside>}
        </TabsContent>
        <Yours />
      </Tabs>
      {s.look && <TreeProvider value={inLook}><Look list={s.look.list} i={s.look.i} turn={tree.turn} close={tree.closeLook}><TalkOn key={s.look.i} on={thing(s.look.list[s.look.i])} /></Look></TreeProvider>}
      {s.asking && <WhoAreYou />}
      <Windows />
    </TreeProvider>
  );
}
/** A picture as something to talk about. A scan goes by its document. */
const thing = (x: Picture): Note['on'] => ({ what: 'picture', id: x.paper ?? x.id, title: x.title ?? '' });
const focus = (e: HTMLElement | null) => e?.focus({ preventScroll: true });

function Bar({ me }: { me?: Person }) {
  const { shared, invented, title, notes } = useStore(tree.store, (x) => x), side = useStore(tree.store, (x) => x.side), fresh = tree.told(notes).filter((n) => n.at > tree.seenAt(shared?.id) && !tree.wrote(n.id)).length;
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-[1.15rem] pt-2.5 pb-1.5 phone:px-4 phone:pt-2 phone:pb-1">
      <p className="mr-auto font-heading text-[1.6rem] phone:flex-1 phone:text-[1.45rem]">{title}</p>
      {shared && <Button variant="plain" onClick={() => tree.store.set({ asking: true })}>{me ? T(`You: ${first(me)}`, `Sos ${first(me)}`, `Вы: ${first(me)}`, `Você: ${first(me)}`, `Du: ${first(me)}`) : T('Who are you?', '¿Quién sos?', 'Кто вы?', 'Quem é você?', 'Wer bist du?')}</Button>}
      {(shared || invented) && <Button variant="plain" onClick={() => tree.go({ side: side === 'all' ? null : 'all' })}>{T('Comments', 'Comentarios', 'Комментарии', 'Comentários', 'Kommentare')}{fresh > 0 && <b className="ml-1.5 inline-block rounded-full bg-seal px-2 text-[0.82rem] text-white">{count(fresh)}</b>}</Button>}
      {shared?.owner ? <Button onClick={() => openWindow((close) => <Sharing close={close} />)}>{T('Sharing', 'Compartido', 'Доступ', 'Compartilhada', 'Geteilt')}</Button> : !shared && !invented && <Button onClick={() => openWindow((close) => <Share close={close} />)}>{T('Share with my family', 'Compartir con mi familia', 'Поделиться с семьёй', 'Compartilhar com minha família', 'Mit meiner Familie teilen')}</Button>}
      <Button variant="plain" onClick={() => openWindow((close) => <TakeOutThis first="print" close={close} />)}>{T('Print or save', 'Imprimir o guardar', 'Распечатать или сохранить', 'Imprimir ou salvar', 'Drucken oder speichern')}</Button>
      {!(invented && location.pathname.includes('/demo')) && <Button variant="plain" className="phone:hidden" onClick={tree.another}>{shared && !shared.owner ? T('Open my own tree', 'Abrir mi propio árbol', 'Открыть своё древо', 'Abrir minha própria árvore', 'Meinen eigenen Stammbaum öffnen') : T('Open another', 'Abrir otro', 'Открыть другое', 'Abrir outra', 'Einen anderen öffnen')}</Button>}
    </div>
  );
}

/** Under the invented family: whoever likes it can have theirs. */
const Yours = () => useStore(tree.store, (s) => s.invented) && (
  <div className="flex items-center gap-x-6 gap-y-2 border-t border-ink bg-sheet py-3 pr-3 pl-[1.15rem] phone:block phone:p-2.5">
    <p className="flex-1 text-soft phone:hidden">{T('Nobody here is real. Press anybody, open the map, write a comment: nothing is kept.', 'Nadie acá es real. Tocá a cualquiera, abrí el mapa, escribí un comentario: no se guarda nada.', 'Все здесь вымышлены. Нажмите на любого, откройте карту, напишите комментарий: ничего не сохранится.', 'Ninguém aqui é real. Toque em qualquer pessoa, abra o mapa, escreva um comentário: nada fica guardado.', 'Niemand hier ist echt. Tippe jemanden an, öffne die Karte, schreib einen Kommentar: Nichts wird gespeichert.')}</p>
    <a href="/app/" className={buttonVariants({ size: 'big', className: 'text-[1.25rem] phone:w-full' })}>{T('Start your own tree', 'Empezá tu propio árbol', 'Начать своё древо', 'Comece sua própria árvore', 'Beginne deinen eigenen Stammbaum')}</a>
  </div>
);

const graded = (l: Link) => l.said ?? l.grade;
function TreeStage({ picked }: { picked: string | null }) {
  const { family, see } = useTree(), at = useRef<Zoomable>(null), [said] = useState(words), sure = family.links.some((l) => l.said), known = family.links.some((l) => l.said === 'family');
  return (
    <section className="relative flex min-h-0 min-w-0 flex-col">
      <Finder family={family} onPick={see} className="z-2 w-[min(16rem,calc(100%-2rem))] flex-none wide:absolute! wide:top-3 wide:left-4 phone:mx-4 phone:mt-3" />
      {!picked && <Small className="hidden flex-none px-4 pt-2.5 phone:block">{T('Press somebody to read about them. Spread two fingers to come closer. In "People" they are all in a list.', 'Tocá a alguien para leer sobre esa persona. Separá dos dedos para acercarte. En "Personas" están todos en una lista.', 'Нажмите на человека, чтобы прочитать о нём. Раздвиньте два пальца, чтобы приблизить. В разделе «Люди» все собраны списком.', 'Toque em alguém para ler sobre a pessoa. Afaste dois dedos para se aproximar. Em "Pessoas" estão todos em uma lista.', 'Tippe jemanden an, um mehr zu lesen. Zieh zwei Finger auseinander, um näher heranzugehen. Unter „Personen“ stehen alle in einer Liste.')}</Small>}
      <Fan ref={at} family={family} picked={picked} words={said} grade={graded} onPick={see} className="fan grid min-h-0 min-w-0 flex-1 px-4 pt-16 pb-2 phone:px-1.5 phone:pt-2" />
      <div className={cn('flex flex-none flex-wrap items-end gap-x-6 gap-y-2 pr-3 pb-3 pl-4', picked && 'phone:hidden')}>
        <Keys>
          {sure && <Key kind="proven">{known ? OR_FAMILY() : GRADES('proven')}</Key>}
          {family.links.some((l) => graded(l) === 'probable') && <Key kind="probable">{sure ? GRADES('probable') : T('From the file, nobody has checked it here', 'Del archivo, acá nadie lo revisó', 'Из файла, здесь не проверено', 'Do arquivo, ninguém conferiu aqui', 'Aus der Datei, hier von niemandem geprüft')}</Key>}
          <Key kind="missing">{T('Nobody yet', 'Todavía nadie', 'Пока не знаем', 'Ninguém ainda', 'Noch niemand')}</Key>
        </Keys>
        <Zooms of={at} whole={T('Whole tree', 'Árbol entero', 'Всё древо', 'Árvore inteira', 'Ganzer Stammbaum')} className="ml-auto" />
      </div>
    </section>
  );
}

/** A line in a list of people. */
function PersonRow({ p, children, sign }: { p: Person; children?: ReactNode; sign?: ReactNode }) {
  const { see } = useTree();
  return <li className="flex items-center gap-2 border-t"><Button variant="bare" onClick={() => see(p.id)} className="group min-h-12 flex-1 py-1.5"><b className="font-medium group-hover:text-stamp">{p.name}</b> <span className="text-[0.92rem] text-soft">{span(p)}</span>{children}</Button>{sign}</li>;
}
const Tag = ({ l }: { l: Link }) => { const said = l.said ?? (l.grade === 'lead' ? 'lead' : null); return said && <Badge variant={said} className="ml-2">{GRADES(said)}</Badge>; };

/** Everybody, by how far back they are. On a phone it's easier to read than the drawing. */
const age = (g: number) => [T('Where the tree starts', 'Donde empieza el árbol', 'Начало древа', 'Onde a árvore começa', 'Wo der Stammbaum beginnt'), T('Parents', 'Padres', 'Родители', 'Pais', 'Eltern'), T('Grandparents', 'Abuelos', 'Бабушки и дедушки', 'Avós', 'Großeltern'), T('Great-grandparents', 'Bisabuelos', 'Прабабушки и прадедушки', 'Bisavós', 'Urgroßeltern'), T('Great-great-grandparents', 'Tatarabuelos', 'Прапрабабушки и прапрадедушки', 'Trisavós', 'Ururgroßeltern')][g] ?? T(`Ancestors, generation ${g}`, `Antepasados, generación ${g}`, `Предки, ${g}-е поколение`, `Antepassados, geração ${g}`, `Vorfahren, Generation ${g}`);
function People() {
  const { family, see } = useTree(), mine = useStore(tree.store, tree.canChange);
  const { groups, joined, apart } = useMemo(() => {
    const seen = new Set<string>(), rings: [Person, Link?][][] = [], said = new Map(family.links.filter((l) => l.grade !== 'lead').map((l) => [l.child, l]));
    for (const s of seatsOf(family)) if (s.id && !seen.has(s.id)) { seen.add(s.id); (rings[s.g] ??= []).push([family.people[s.id], s.link]); }
    const rest = Object.values(family.people).filter((p) => !seen.has(p.id)), linked = new Set(family.links.flatMap((l) => (l.grade === 'lead' ? [] : [l.child, l.parent])));
    return { groups: rings, joined: rest.filter((p) => linked.has(p.id)).map((p): [Person, Link?] => [p, said.get(p.id)]), apart: rest.filter((p) => !linked.has(p.id)).map((p): [Person, Link?] => [p]) };
  }, [family]);
  const group = (name: string, list: [Person, Link?][], text?: string) => list?.length > 0 && <section key={name} className="mt-10"><h2 className="text-[1.9rem]">{name}</h2>{text && <Small className="mt-1.5">{text}</Small>}<div className="mt-2"><Partly list={list} first={300}>{(part) => <ul>{part.map(([p, l]) => <PersonRow key={p.id} p={p} sign={l && <Tag l={l} />} />)}</ul>}</Partly></div></section>;
  return (
    <>
      <Finder family={family} onPick={see} />
      {mine && <Doubles how={tree.joiner} className="mt-8" />}
      {groups.map((g, i) => group(age(i), g))}
      {group(T('Brothers, sisters and others', 'Hermanos, hermanas y otros', 'Братья, сёстры и другие родные', 'Irmãos, irmãs e outros', 'Geschwister und andere'), joined)}
      {group(T('Not joined to the tree', 'Sin unir al árbol', 'Не связаны с древом', 'Sem ligação com a árvore', 'Nicht mit dem Stammbaum verbunden'), apart, T('We don\'t know yet if they are family.', 'Todavía no sabemos si son de la familia.', 'Пока не знаем, родня ли это.', 'Ainda não sabemos se são da família.', 'Wir wissen noch nicht, ob sie zur Familie gehören.'))}
    </>
  );
}

type Group = { up: number; tops: string[]; people: { id: string }[] };
const Branch = ({ b }: { b: Told }) => <Collapsible className="border-t py-2.5"><CollapsibleTrigger>{T('What we know about this branch', 'Qué sabemos de esta rama', 'Что мы знаем об этой ветви', 'O que sabemos deste ramo', 'Was wir über diesen Zweig wissen')}<Unsure sure={b.sure} />{b.sure === 'proven' && <Badge className="ml-2">{GRADES('proven')}</Badge>}</CollapsibleTrigger><CollapsibleContent><Paragraphs text={b.text} /></CollapsibleContent></Collapsible>;
/** Everybody who isn't an ancestor: brothers and sisters, uncles, cousins. Nearest first, and together with those who come from the same couple. */
function Cousins({ eye, me }: { eye: string | null; me?: Person }) {
  const { family, see } = useTree(), { side } = travelsOf(family), shared = useStore(tree.store, (s) => s.shared), limit = family.branches ? Infinity : 40;
  const { groups, branches, left } = useMemo(() => {
    const all = relatives(family as never, eye) as unknown as Group[], alone = new Set(family.branches), known = new Map<Group, Told[]>();
    for (const g of all) { const refs = new Set(g.tops.map((id) => keyOf(family.people[id]))), mine = [...alone].filter((b) => b.people.some((x) => refs.has(x))); known.set(g, mine); for (const b of mine) alone.delete(b); }
    return { groups: all, branches: known, left: [...alone] };
  }, [family, eye]);
  const row = ({ id }: { id: string }) => { const p = family.people[id], how = tree.kinOf(p); return <PersonRow key={id} p={p}>{how && <span className="block font-heading text-[1.05rem] text-soft italic">{how}</span>}</PersonRow>; };
  const couple = (g: Group) => {
    const hue = side.get(g.tops[0]), more = g.people.slice(12);
    return (
      <div key={g.tops.join()} className="mt-6">
        <h3 className="mb-1.5 text-[1.3rem]">{hue !== undefined && <Dot side={hue} />}<Names people={g.tops.map((id) => family.people[id])} see={see} and className="no-underline" /></h3>
        {branches.get(g)?.map((b) => <Branch key={b.title} b={b} />)}
        <ul>{g.people.slice(0, 12).map(row)}</ul>
        {more.length > 0 && <Collapsible><CollapsibleTrigger className="border-t py-2.5">{T(`${count(more.length)} more`, `${count(more.length)} más`, `Ещё ${count(more.length)}`, `mais ${count(more.length)}`, `${count(more.length)} weitere`)}</CollapsibleTrigger><CollapsibleContent><Partly list={more} first={60}>{(part) => <ul>{part.map(row)}</ul>}</Partly></CollapsibleContent></Collapsible>}
      </div>
    );
  };
  const NEAR = [T('Brothers, sisters and their children', 'Hermanos y sobrinos', 'Братья, сёстры и их дети', 'Irmãos e sobrinhos', 'Geschwister und ihre Kinder'), T('Uncles, aunts and cousins', 'Tíos y primos', 'Дяди, тёти и двоюродные', 'Tios e primos', 'Onkel, Tanten, Cousins und Cousinen'), T('From the same great-grandparents', 'De los mismos bisabuelos', 'От общих прабабушек и прадедушек', 'Dos mesmos bisavós', 'Von denselben Urgroßeltern'), T('From the same great-great-grandparents', 'De los mismos tatarabuelos', 'От общих прапрабабушек и прапрадедушек', 'Dos mesmos trisavós', 'Von denselben Ururgroßeltern')];
  const far = groups.filter((g) => g.up > 4), farther = far.reduce((n, g) => n + g.people.length, 0), section = 'mt-10 first:mt-0';
  return (
    <>
      {!me && shared && <p className="mb-6">{T('Say who you are and we\'ll tell you how each one is related to you.', 'Decinos quién sos y te contamos qué es cada uno tuyo.', 'Скажите, кто вы, и мы покажем, кем вам приходится каждый.', 'Diga quem você é e contamos o que cada um é seu.', 'Sag, wer du bist, und wir zeigen dir, wie ihr verwandt seid.')} <Button variant="plain" onClick={() => tree.store.set({ asking: true })}>{T('Who are you?', '¿Quién sos?', 'Кто вы?', 'Quem é você?', 'Wer bist du?')}</Button></p>}
      {NEAR.map((name, i) => { const list = groups.filter((g) => g.up === i + 1); return list.length > 0 && <section key={name} className={section}><h2 className="text-[1.9rem]">{name}</h2><Partly list={list} first={limit}>{(part) => part.map(couple)}</Partly></section>; })}
      {far.length > 0 && <section className={section}><h2 className="text-[1.9rem]">{T('Further back', 'Más atrás', 'Дальше вглубь', 'Mais atrás', 'Weiter zurück')}</h2><Collapsible><CollapsibleTrigger className="py-2.5">{T(`${count(farther)} relatives`, `${count(farther)} parientes`, `Родственников: ${count(farther)}`, `${count(farther)} parentes`, `${count(farther)} Verwandte`)}</CollapsibleTrigger><CollapsibleContent><Partly list={far} first={limit}>{(part) => part.map(couple)}</Partly></CollapsibleContent></Collapsible></section>}
      {left.length > 0 && <section className={section}><h2 className="text-[1.9rem]">{T('Other branches', 'Otras ramas', 'Другие ветви', 'Outros ramos', 'Andere Zweige')}</h2>{left.map((b) => <div key={b.title} className="mt-6"><h3 className="mb-1.5 text-[1.3rem]">{b.title}</h3><Branch b={b} /></div>)}</section>}
    </>
  );
}

const Scan = ({ s }: { s: Source }) => { const { family } = useTree(), p = paperOf(family, s); return p && <PageShot p={p} />; };
function Stories() {
  const { family, see, title } = useTree(), shared = useStore(tree.store, (s) => s.shared), papers = Object.values(family.sources).filter((s) => !imported(s)).slice(0, 500);
  const cited = useMemo(() => { const all = new Map<string, Person[]>(); for (const p of Object.values(family.people)) for (const id of p.sources ?? []) all.set(id, [...(all.get(id) ?? []), p]); return all; }, [family]);
  const section = 'mt-10 border-t border-ink pt-6 first:mt-0 first:border-t-0 first:pt-0';
  return (
    <>
      {family.stories?.map((x) => <section key={x.title} className={section}><h2 className="text-[1.9rem]">{x.title}</h2><Paragraphs text={x.text} className="leading-[1.7]" />{!!x.sources?.length && <From sources={x.sources} title={title} />}<TalkOn on={{ what: 'story', title: x.title }} /></section>)}
      {family.questions && <section className={section}><h2 className="text-[1.9rem]">{T('Do you know?', '¿Vos sabés?', 'Может быть, вы знаете?', 'Você sabe?', 'Weißt du es?')}</h2><ul className="mt-2">{family.questions.map((q) => <Question key={q.title} q={q} answer={!!shared} />)}</ul></section>}
      {papers.length > 0 && <section className={section}><h2 className="mb-2 text-[1.9rem]">{T('Documents', 'Documentos', 'Документы', 'Documentos', 'Dokumente')}</h2>{papers.map((s) => { const about = cited.get(s.id) ?? []; return <Collapsible key={s.id} className="border-t py-2.5"><CollapsibleTrigger>{title(s)}</CollapsibleTrigger><CollapsibleContent>{s.says && s.says !== s.title && <blockquote className="my-2 max-h-72 overflow-y-auto bg-ground px-3 py-2.5 whitespace-pre-line">{s.says}</blockquote>}<Scan s={s} />{about.length > 0 && <p className="mt-2"><Names people={about.slice(0, 12)} see={see} /></p>}{s.url && <p className="mt-2"><Web href={s.url}>{T('Open the document', 'Abrir el documento', 'Открыть документ', 'Abrir o documento', 'Dokument öffnen')}</Web></p>}</CollapsibleContent></Collapsible>; })}</section>}
      {family.searched && <section className={section}><h2 className="text-[1.9rem]">{T('Where we looked', 'Dónde buscamos', 'Где мы искали', 'Onde procuramos', 'Wo wir gesucht haben')}</h2><Small className="mt-1.5 mb-2">{T('Also where we found nothing, so nobody does it twice. We didn\'t always read the whole book.', 'También donde no encontramos nada, para que nadie lo repita. No siempre leímos el libro entero.', 'И там, где ничего не нашли, чтобы не искать дважды. Книги не всегда прочитаны целиком.', 'Também onde não achamos nada, para que ninguém repita. Nem sempre lemos o livro inteiro.', 'Auch dort, wo wir nichts gefunden haben, damit niemand doppelt sucht. Wir haben nicht immer das ganze Buch gelesen.')}</Small>{family.searched.map((x, i) => <Collapsible key={i} className="border-t py-2.5"><CollapsibleTrigger>{x.title}</CollapsibleTrigger><CollapsibleContent>{x.text?.split('\n').map((l, j) => <p key={j} className="mt-1.5">{l}</p>)}</CollapsibleContent></Collapsible>)}</section>}
    </>
  );
}
function Question({ q, answer }: { q: Told; answer: boolean }) {
  const [open, setOpen] = useState(false);
  return <li className="border-t py-4"><b className="font-semibold">{q.title}</b>{q.text && <Lines className="mt-1">{q.text}</Lines>}{open ? <Talk on={{ what: 'question', title: q.title }} /> : answer && <p className="mt-3"><Button onClick={() => setOpen(true)}>{T('Answer', 'Responder', 'Ответить', 'Responder', 'Antworten')}</Button></p>}</li>;
}

// Somebody
/** What a parent stands on: the document the file names, or that there's none. About somebody who may be alive we don't say. */
function Stands({ l }: { l: Link }) {
  const { family, title } = useTree(), tag = l.said && <Badge variant={l.said}>{GRADES(l.said)}</Badge>, paper = l.sources.map((s) => family.sources[s]).find((s) => s && !imported(s));
  if (family.people[l.child].living || family.people[l.parent].living) return tag;
  const text = paper ? `${T('Source', 'Fuente', 'Источник', 'Fonte', 'Quelle')}: ${title(paper)}${l.said === 'proven' || best(l.sources, family.sources) ? '' : `. ${T('Not checked here', 'Sin revisar acá', 'Здесь не проверено', 'Não conferido aqui', 'Hier nicht geprüft')}`}` : l.said === 'proven' || l.said === 'family' ? null : T('No document yet', 'Todavía sin documento', 'Документа пока нет', 'Ainda sem documento', 'Noch kein Dokument');
  return <>{tag}{text && <span className="mt-0.5 block text-[0.82rem] text-soft">{text}</span>}</>;
}
function PersonPanel({ p }: { p: Person }) {
  const { family } = useTree(), { shared, root } = useStore(tree.store, (s) => s), talks = useStore(tree.store, tree.canTalk), mine = useStore(tree.store, tree.canChange), me = tree.meIn(tree.store.get()), up = family.links.filter((l) => l.child === p.id), solid = up.filter((l) => l.grade !== 'lead'), leads = up.filter((l) => l.grade === 'lead');
  const papers = [...new Set([...(p.sources ?? []), ...up.flatMap((l) => l.sources)])].map((s) => family.sources[s]).filter((s) => s && !imported(s)), shots = albumOf(family).filter((x) => x.people.some((k) => whoIs(family, k) === p)), about = notesIn(p.notes, lang) as string | undefined, kin = tree.kinOf(p);
  return (
    <>
      <Close onClick={() => tree.go({ side: null })} />
      {p.photo && shared && <Face photo={p.photo} />}
      <h2 className="pr-10 text-[1.9rem]">{p.name}</h2>
      {kin && <p className="mt-1.5 mb-2 font-heading text-[1.15rem] text-soft italic">{kin}</p>}
      {p.living && p.maybe && <Small className="mb-2">{T('For privacy, we only show the name.', 'Por privacidad, solo mostramos el nombre.', 'Ради приватности показываем только имя.', 'Por privacidade, mostramos só o nome.', 'Aus Datenschutzgründen zeigen wir nur den Namen.')}</Small>}
      <Born p={p} /><Died p={p} /><Doubts p={p} />
      {about && (about.length > 1500 ? <Collapsible><CollapsibleTrigger className="py-1">{T('Notes', 'Notas', 'Заметки', 'Notas', 'Notizen')}</CollapsibleTrigger><CollapsibleContent><Lines>{about}</Lines></CollapsibleContent></Collapsible> : <Lines className="mt-2">{about}</Lines>)}
      {p === me && !solid.length && <p className="mt-3 border border-ink px-3.5 py-3">{T('We don\'t have your parents yet, so the tree can\'t start from you. Write their names below and whoever keeps the tree can add them.', 'Todavía no tenemos a tus padres, así que el árbol no puede empezar desde vos. Escribí sus nombres acá abajo y quien lleva el árbol los agrega.', 'Мы пока не знаем ваших родителей, поэтому древо не может начаться с вас. Напишите ниже, как их зовут, и их добавят.', 'Ainda não temos seus pais, então a árvore não pode começar em você. Escreva os nomes deles abaixo e quem cuida da árvore pode adicioná-los.', 'Deine Eltern fehlen noch, deshalb kann der Stammbaum nicht bei dir beginnen. Schreib unten ihre Namen, dann kann sie jemand eintragen.')}</p>}
      <Relatives p={p} mark={(l) => <Stands l={l} />} />
      {leads.length > 0 && <Leads title={T('Parents we\'re not sure about', 'Padres sin confirmar', 'Родители: не подтверждено', 'Pais não confirmados', 'Eltern, bei denen wir nicht sicher sind')}>{leads.map((l) => <div key={l.parent} className="mb-2"><p><NameButton p={family.people[l.parent]} /><Badge variant="lead">{GRADES('lead')}</Badge></p>{reason(l.why, lang) && <Small className="mt-1">{reason(l.why, lang)}</Small>}</div>)}</Leads>}
      <Life p={p} after={(e) => { const other = e.what === '_ASSO' ? undefined : whoIs(family, e.with); return <><Unsure sure={e.sure} />{other && `: ${other.name}`}</>; }} />
      {shots.length > 0 && <><h3 className="mt-6 text-[1.3rem]">{T('Photos', 'Fotos', 'Фото', 'Fotos', 'Fotos')}</h3><Cards list={shots} /></>}
      <Papers list={papers} shot={(s) => <Scan s={s} />} />
      {talks && <><h3 className="mt-6 mb-2 text-[1.3rem]">{T('What the family says', 'Lo que cuenta la familia', 'Что рассказывает семья', 'O que a família conta', 'Was die Familie erzählt')}</h3><Talk p={p} /></>}
      {shared?.owner && <PhotoOf p={p} />}
      {mine && <p className="mt-4"><MergeWith p={p} how={tree.joiner} /></p>}
      {p.id !== root && <p className="mt-6"><Button variant="plain" onClick={() => tree.startFrom(p.id)}>{T('Start the tree from here', 'Empezar el árbol desde acá', 'Показать древо от этого человека', 'Começar a árvore daqui', 'Stammbaum hier beginnen')}</Button></p>}
    </>
  );
}
/** Photos stay locked until somebody looks at them. */
function Face({ photo }: { photo: string }) {
  const [url, setUrl] = useState<string>(), ask = (e: HTMLElement | null) => { if (e && !url) void Promise.resolve(tree.openPicture({ file: photo, people: [] })).then(setUrl, () => {}); };
  return <div ref={ask} className={cn('mount print mt-2 mb-6 ml-1.5 w-fit p-2', !url && 'hidden')}>{url && <img src={url} alt="" className="block h-44 w-36 object-cover" />}</div>;
}
function PhotoOf({ p }: { p: Person }) {
  const pick = useRef<HTMLInputElement>(null), [said, setSaid] = useState('');
  const save = async (work: Promise<void>) => { setSaid(T('Saving…', 'Guardando…', 'Сохраняем…', 'Salvando…', 'Wird gespeichert…')); try { await work; setSaid(''); } catch (e) { setSaid((e as { status?: number }).status === undefined ? T('We couldn\'t read that picture.', 'No pudimos leer esa imagen.', 'Не удалось прочитать этот снимок.', 'Não conseguimos ler essa imagem.', 'Wir konnten dieses Bild nicht lesen.') : tree.say(e)); } };
  return (
    <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
      <Input ref={pick} type="file" accept={PHOTOS} hidden onChange={(e) => { const f = e.currentTarget.files?.[0]; if (f) void save(tree.addPhoto(p, f)); e.currentTarget.value = ''; }} />
      <Button variant="plain" onClick={() => pick.current?.click()}>{p.photo ? T('Change the photo', 'Cambiar la foto', 'Заменить фото', 'Trocar a foto', 'Foto ändern') : T('Add a photo', 'Agregar una foto', 'Добавить фото', 'Adicionar uma foto', 'Foto hinzufügen')}</Button>
      {p.photo && <Button variant="plain" onClick={() => void save(tree.setPhoto(p, async () => undefined))}>{T('Take it away', 'Sacarla', 'Убрать', 'Tirar', 'Entfernen')}</Button>}
      <span role="alert" className="text-[0.92rem] text-soft">{said}</span>
    </p>
  );
}

// Comments
/** Whoever is reading, for the conversations. */
function useSpeaker(): Speaker {
  const s = useStore(tree.store, (x) => x);
  return { me: tree.meIn(s), name: tree.myName(), keeps: !!s.shared?.owner, ask: s.shared ? () => tree.store.set({ asking: true }) : undefined, write: tree.write, drop: tree.unwrite, mine: (n) => tree.wrote(n.id), say: tree.say };
}
function Talk({ p, on }: { p?: Person; on?: Note['on'] }) {
  const notes = useStore(tree.store, (s) => s.notes), by = useSpeaker();
  return <TalkAbout notes={notes} by={by} p={p} on={on} open={!!p} />;
}
/** Under a picture, a place or a story, once the tree has a link. */
function TalkOn({ on }: { on: Note['on'] }) { const open = useStore(tree.store, tree.canTalk); return open && <div className="mt-5"><Talk on={on} /></div>; }
function Comments() {
  const { family, see } = useTree(), notes = useStore(tree.store, (s) => s.notes), by = useSpeaker(), here = inside(notes).map((k) => whoIs(family, k)).filter((p) => p !== undefined);
  return (
    <div ref={() => tree.seen()}>
      <Close onClick={() => tree.go({ side: null })} />
      <h2 className="mb-2 text-[1.9rem]">{T('Comments', 'Comentarios', 'Комментарии', 'Comentários', 'Kommentare')}</h2>
      {here.length > 0 && <Small className="mb-2">{T('Already here: ', 'Ya entraron: ', 'Уже здесь: ', 'Já entraram: ', 'Schon hier: ')}<Names people={here} see={see} /></Small>}
      <AllTalk notes={notes} by={by} empty={<Small>{T('Nobody has written yet. Choose a person in the tree, or write here.', 'Todavía no escribió nadie. Elegí a una persona en el árbol, o escribí acá.', 'Пока никто не написал. Выберите человека в древе или напишите здесь.', 'Ninguém escreveu ainda. Escolha uma pessoa na árvore ou escreva aqui.', 'Noch hat niemand geschrieben. Wähle eine Person im Stammbaum oder schreib hier.')}</Small>} />
      <h3 className="mt-7 text-[1.3rem]">{T('Leave a comment', 'Dejar un comentario', 'Написать комментарий', 'Deixar um comentário', 'Kommentar schreiben')}</h3>
      <TalkForm by={by} fix label={T('About the family', 'Sobre la familia', 'О семье', 'Sobre a família', 'Über die Familie')} hint={T('A story, a date, a mistake…', 'Una historia, una fecha, un error…', 'История, дата, ошибка…', 'Uma história, uma data, um erro…', 'Eine Geschichte, ein Datum, ein Fehler…')} />
    </div>
  );
}

// Windows
/** The link is an invitation. Whoever opens it finds themselves in the tree, or says they aren't there. */
function WhoAreYou() {
  const { family } = useTree(), { shared } = useStore(tree.store, (s) => s), me = tree.meIn(tree.store.get()), alive = Object.values(family.people).filter((p) => p.living), [absent, setAbsent] = useState(false), [close, setClose] = useState<string>(), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = typed(e.currentTarget, 'name'), text = typed(e.currentTarget, 'text');
    if (!name || !text) return;
    setBusy(true); setError('');
    try { await tree.write({ name, text: `${T('Not in the tree yet.', 'Todavía no está en el árbol.', 'Пока нет в древе.', 'Ainda não está na árvore.', 'Noch nicht im Stammbaum.')} ${text}`, person: close ? keyOf(family.people[close]) : null }); tree.justLooking(); } catch (x) { setBusy(false); setError(tree.say(x)); }
  };
  return (
    <Dialog open onOpenChange={(open) => { if (!open) tree.store.set({ asking: false }); }}>
      <DialogContent>
        {absent ? (
          <>
            <DialogTitle>{T('You\'re not in the tree yet', 'Todavía no estás en el árbol', 'Вас пока нет в древе', 'Você ainda não está na árvore', 'Du bist noch nicht im Stammbaum')}</DialogTitle>
            <p className="mt-3">{T('Tell the family who you are, so they can add you.', 'Contale a la familia quién sos, así te agregan.', 'Расскажите семье, кто вы, и вас добавят.', 'Conte à família quem você é, para que possam adicionar você.', 'Sag der Familie, wer du bist, damit sie dich eintragen kann.')}</p>
            <form onSubmit={(e) => void send(e)} className="mt-3 grid gap-2.5">
              <div><Label htmlFor="w-n">{T('Your name', 'Tu nombre', 'Ваше имя', 'Seu nome', 'Dein Name')}</Label><Input id="w-n" name="name" maxLength={80} required autoFocus defaultValue={tree.myName()} /></div>
              <div><Label htmlFor="w-t">{T('How are you part of the family?', '¿Cómo sos parte de la familia?', 'Кем вы приходитесь семье?', 'Como você faz parte da família?', 'Wie gehörst du zur Familie?')}</Label><Textarea id="w-t" name="text" rows={3} maxLength={1000} required placeholder={T('I\'m the daughter of… and granddaughter of…', 'Soy hija de… y nieta de…', 'Я дочь… и внучка…', 'Sou filha de… e neta de…', 'Ich bin die Tochter von… und die Enkelin von…')} /></div>
              <div><b className="font-semibold">{T('Who in the tree are you closest to?', '¿Con quién del árbol sos más cercano?', 'Кто из древа вам ближе всего?', 'De quem na árvore você é mais próximo?', 'Wem im Stammbaum stehst du am nächsten?')}</b><Finder family={family} onPick={setClose} value={close ? family.people[close].name : ''} /></div>
              <p role="alert" className="text-[0.92rem] text-soft">{error}</p>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2"><Button type="submit" disabled={busy}>{T('Send', 'Enviar', 'Отправить', 'Enviar', 'Senden')}</Button><Button variant="plain" onClick={() => setAbsent(false)}>{T('Back', 'Volver', 'Назад', 'Voltar', 'Zurück')}</Button><Button variant="plain" onClick={tree.justLooking}>{T('I\'m not family, just looking', 'No soy de la familia, solo miro', 'Я не родственник, просто смотрю', 'Não sou da família, só estou olhando', 'Ich gehöre nicht zur Familie, ich schaue nur')}</Button></div>
            </form>
          </>
        ) : (
          <>
            <DialogTitle>{T('Who are you?', '¿Quién sos?', 'Кто вы?', 'Quem é você?', 'Wer bist du?')}</DialogTitle>
            <p className="mt-3">{T('Choose yourself and you\'ll see the tree from your place in it.', 'Elegite y vas a ver el árbol desde tu lugar.', 'Выберите себя, и древо откроется с вашего места.', 'Escolha você e vai ver a árvore a partir do seu lugar.', 'Wähle dich aus, dann siehst du den Stammbaum von deinem Platz aus.')}{!shared?.owner && T(' The family will see that you\'re here.', ' La familia va a ver que entraste.', ' Семья увидит, что вы здесь.', ' A família vai ver que você entrou.', ' Die Familie sieht dann, dass du hier bist.')}</p>
            {alive.length > 0 && <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(min(12rem,100%),1fr))] gap-2">{alive.slice(0, 14).map((p) => <li key={p.id}><Button variant="bare" aria-pressed={p === me} onClick={() => void tree.iAm(p)} className="size-full min-h-12 border border-ink px-3 py-2 hover:bg-primary hover:text-primary-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground">{p.name}</Button></li>)}</ul>}
            {alive.length > 14 && <Finder family={family} className="mt-3" onPick={(id) => void tree.iAm(family.people[id])} />}
            <DialogFooter><Button variant="plain" onClick={() => setAbsent(true)}>{T('I\'m not in the tree', 'No estoy en el árbol', 'Меня нет в древе', 'Não estou na árvore', 'Ich bin nicht im Stammbaum')}</Button><Button variant="plain" onClick={tree.justLooking}>{T('Just looking', 'Solo quiero mirar', 'Просто посмотреть', 'Só quero olhar', 'Nur schauen')}</Button></DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
function Share({ close }: { close: () => void }) {
  const { raw, title } = tree.store.get(), living = Object.values(raw?.people ?? {}).filter((p) => p.living).length, [name, setName] = useState(title), [hide, setHide] = useState(true), [said, setSaid] = useState(''), [busy, setBusy] = useState(false);
  const make = async () => { setBusy(true); setSaid(T('Locking it…', 'Cifrando…', 'Шифруем…', 'Criptografando…', 'Wird verschlüsselt…')); try { await tree.share(name, hide, setSaid); close(); openWindow((shut) => <Sharing close={shut} />); } catch (e) { setBusy(false); setSaid(tree.say(e)); } };
  return (
    <>
      <DialogTitle>{T('Share with your family', 'Compartir con tu familia', 'Поделиться с семьёй', 'Compartilhar com sua família', 'Mit deiner Familie teilen')}</DialogTitle>
      <p className="mt-3">{T('You get a private link. Whoever has it can see the tree and comment, without an account.', 'Te da un enlace privado. Quien lo tenga puede ver el árbol y comentar, sin cuenta.', 'Вы получите личную ссылку. Все, у кого она есть, смогут смотреть древо и писать комментарии без регистрации.', 'Você recebe um link privado. Quem tiver o link pode ver a árvore e comentar, sem conta.', 'Du bekommst einen privaten Link. Wer ihn hat, kann den Stammbaum sehen und kommentieren, ohne Konto.')}</p>
      <p className="mt-3"><Label htmlFor="sh-t">{T('Name of the tree', 'Nombre del árbol', 'Название древа', 'Nome da árvore', 'Name des Stammbaums')}</Label><Input id="sh-t" maxLength={80} value={name} onInput={(e: FormEvent<HTMLInputElement>) => setName(e.currentTarget.value)} /></p>
      {living > 0 && <Label className="mt-4 flex gap-2.5 font-normal"><Checkbox checked={hide} onCheckedChange={(to) => setHide(to === true)} className="mt-1" /><span>{T(`Only show the names of ${count(living)} people who may be alive, without dates, places, notes or pictures.`, `Mostrar solo el nombre de ${count(living)} personas que pueden estar vivas, sin fechas, lugares, notas ni fotos.`, `Показывать только имена живых (${count(living)} ${some(living, 'человек', 'человека', 'человек')}): без дат, мест, заметок и снимков.`, `Mostrar só o nome de ${count(living)} pessoas que podem estar vivas, sem datas, lugares, notas nem fotos.`, `Von ${count(living)} Personen, die noch leben könnten, nur den Namen zeigen, ohne Daten, Orte, Notizen oder Bilder.`)}</span></Label>}
      <Small role="alert" className="mt-2">{said}</Small>
      <DialogFooter><Button variant="plain" onClick={close}>{T('Not now', 'Ahora no', 'Не сейчас', 'Agora não', 'Nicht jetzt')}</Button><Button disabled={busy} onClick={() => void make()}>{T('Create the link', 'Crear el enlace', 'Создать ссылку', 'Criar o link', 'Link erstellen')}</Button></DialogFooter>
    </>
  );
}
function Sharing({ close }: { close: () => void }) {
  const shared = useStore(tree.store, (s) => s.shared), [speaks, setSpeaks] = useState<Lang>(lang), [said, setSaid] = useState(''), pick = useRef<HTMLInputElement>(null);
  const replace = async (f: File) => { setSaid(T('Reading…', 'Leyendo…', 'Читаем…', 'Lendo…', 'Wird gelesen…')); try { await tree.replaceWith(f, setSaid); close(); } catch (e) { setSaid((e as { status?: number }).status === undefined ? T('That is not a GEDCOM file.', 'Ese no es un archivo GEDCOM.', 'Это не файл GEDCOM.', 'Esse não é um arquivo GEDCOM.', 'Das ist keine GEDCOM-Datei.') : tree.say(e)); } };
  if (!shared) return null;
  return (
    <>
      <DialogTitle>{T('Your tree is shared', 'Tu árbol está compartido', 'Древо открыто для семьи', 'Sua árvore está compartilhada', 'Dein Stammbaum ist geteilt')}</DialogTitle>
      <p className="mt-3 font-semibold">{T('For your family', 'Para tu familia', 'Для семьи', 'Para sua família', 'Für deine Familie')}</p>
      {/* The link opens in the language of whoever gets it. */}
      <Copy key={speaks} value={shared.link(location.origin + PAGES[speaks])} />
      <p className="mt-2 flex items-center gap-3"><Label htmlFor="sh-l" className="flex-none">{T('They read it in', 'Lo leen en', 'На каком языке', 'Eles leem em', 'Sie lesen ihn auf')}</Label><NativeSelect id="sh-l" value={speaks} onChange={(e) => setSpeaks(e.currentTarget.value as Lang)}>{Object.entries(LANGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</NativeSelect></p>
      <p className="mt-5"><b className="font-semibold">{T('Only for you', 'Solo para vos', 'Только для вас', 'Só para você', 'Nur für dich')}</b><br /><span className="text-[0.92rem] text-soft">{T('Opens it on another device as the owner, so you can update or delete it. Keep it somewhere safe: we can\'t recover it.', 'Lo abre en otro dispositivo como dueño, para actualizarlo o borrarlo. Guardalo bien: no podemos recuperarlo.', 'Открывает древо как хозяину: можно обновить или удалить. Сохраните её, восстановить мы не сможем.', 'Abre a árvore em outro aparelho como dono, para atualizar ou apagar. Guarde bem: não conseguimos recuperar.', 'Öffnet ihn auf einem anderen Gerät als Besitzer, zum Aktualisieren oder Löschen. Bewahre ihn sicher auf: Wir können ihn nicht wiederherstellen.')}</span></p>
      <Copy value={shared.link(tree.base(), { owner: true })} />
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
        <Input ref={pick} type="file" accept={TREES} hidden onChange={(e) => { const f = e.currentTarget.files?.[0]; if (f) void replace(f); e.currentTarget.value = ''; }} />
        <Button variant="plain" onClick={() => pick.current?.click()}>{T('Replace with a newer file', 'Reemplazar por un archivo más nuevo', 'Заменить новым файлом', 'Substituir por um arquivo mais novo', 'Durch eine neuere Datei ersetzen')}</Button>
        <Sure ask={T('Delete the tree and every comment? Press again', '¿Borrar el árbol y todos los comentarios? Tocá de nuevo', 'Удалить древо и все комментарии? Нажмите ещё раз', 'Apagar a árvore e todos os comentários? Toque de novo', 'Stammbaum und alle Kommentare löschen? Noch einmal tippen')} work={() => tree.remove().then(close, (e) => tree.say(e))}>{T('Delete it', 'Borrarlo', 'Удалить', 'Apagar', 'Löschen')}</Sure>
      </div>
      <Small role="alert" className="mt-2">{said}</Small>
      <DialogFooter><Button onClick={close}>{T('Done', 'Listo', 'Готово', 'Pronto', 'Fertig')}</Button></DialogFooter>
    </>
  );
}
