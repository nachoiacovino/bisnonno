'use client';

import { type FormEvent, useMemo, useRef, useState } from 'react';
import { cn } from 'cn';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Close, Finder, GRADES, Key, Keys, Leads, Lines, NameButton, Names, OR_FAMILY, Paragraphs, Small, Unsure, Web, Zooms } from '@/components/tree';
import { TreeProvider, type TreeView, useTree } from '@/components/tree/context';
import { Doubles, MergeWith } from '@/components/tree/doubles';
import { Fan, type Zoomable } from '@/components/tree/fan';
import { Born, Died, Doubts, From, imported, Life, paperOf, Papers, Relatives } from '@/components/tree/person';
import { Album, albumOf, Cards, Look, PageShot } from '@/components/tree/pictures';
import { hasMap, MapStage, PlaceList, PlacePanel } from '@/components/tree/places';
import { AllTalk, type Speaker, TalkAbout, TalkForm } from '@/components/tree/talk';
import { Questions } from '@/components/tree/questions';
import { RelativesTab } from '@/components/tree/relatives';
import { dated, Telling, tellingNames } from '@/components/tree/timeline';
import { Windows } from '@/components/windows';
import { useExternalSync } from '@/hooks/use-external-sync';
import { countAs, PHOTOS, pressed, tabbed, typed } from '@/lib/browser';
import { keyOf, whoIs } from '@/lib/people';
import { notes as notesIn, plain, reason } from '@/lib/plain.js';
import { best } from '@/lib/proof.js';
import { count, lang, T } from '@/lib/say';
import { useStore } from '@/lib/store';
import { inside } from '@/lib/talk.js';
import type { Family, Link, Note, Person, Picture, Source } from '@/lib/types';
import { openWindow } from '@/lib/windows';
import { Check } from './check';
import { TakeOutThis } from './found';
import { shareNow, Sharing, Suggest } from './share';
import * as tree from './state';

const words = () => ({ tree: T('Tree', 'Árbol', 'Древо', 'Árvore', 'Stammbaum'), proven: GRADES('proven'), family: GRADES('family'), probable: GRADES('probable'), lead: GRADES('lead') });
const TABS = (): [tree.View, string][] => [['check', T('Check', 'Revisar', 'Проверка', 'Conferir', 'Prüfen')], ['tree', T('Tree', 'Árbol', 'Древо', 'Árvore', 'Stammbaum')], ['relatives', T('Relatives', 'Parientes', 'Родня', 'Parentes', 'Verwandte')], ['map', T('Map', 'Mapa', 'Карта', 'Mapa', 'Karte')], ['pictures', T('Photos', 'Fotos', 'Фото', 'Fotos', 'Fotos')], ['stories', tellingNames().stories], ['questions', T('Questions', 'Preguntas', 'Вопросы', 'Perguntas', 'Fragen')]];
const first = (p: Person) => p.name.split(' ')[0];

/** Which tabs have something in them. told: there is something to read, and not only dates. */
function tabsOf(family: Family, check: boolean): Partial<Record<tree.View, boolean>> & { told: boolean } {
  const told = !!family.stories || (!!family.questions && (!!family.searched || Object.values(family.sources).some((s) => !imported(s))));
  return { told, check, tree: true, relatives: true, map: hasMap(family), pictures: albumOf(family).length > 0, stories: told || dated(family), questions: !!family.questions?.length };
}
/** suggest: this page tells whoever opened a file that it can be kept. The ones for printing or a table don't. check: it also has what to look at in the file. */
export function Viewer({ family, suggest, check }: { family: Family; suggest: boolean; check: boolean }) {
  const s = useStore(tree.store, (x) => x), me = tree.meIn(s), stage = useRef<HTMLDivElement>(null);
  const { told, ...full } = tabsOf(family, check), where = tree.countedAs(s);
  const view = full[s.view] ? s.view : 'tree', side = s.side && (/^(all|place )/.test(s.side) || family.people[s.side]) ? s.side : null, spot = side?.startsWith('place ') ? side.slice(6) : null;
  const known = useMemo<TreeView>(() => ({ family, see: (id) => { pressed('person'); tree.see(id); }, place: hasMap(family) ? (at) => { pressed('place'); tree.go({ view: 'map', side: `place ${at}` }); } : undefined, open: tree.openPicture, look: (list, i) => { pressed('picture'); tree.look(list, i); }, title: (x) => plain(x.title, lang) ?? '', says: (x) => x.says }), [family]);
  // Inside a picture, going somewhere else closes it for good.
  const inLook = useMemo<TreeView>(() => ({ ...known, see: (id) => tree.leaveLook({ side: id }), place: known.place && ((at) => tree.leaveLook({ view: 'map', side: `place ${at}` })) }), [known]);
  const list = !/^(tree|map)$/.test(view), aside = side === 'all' ? <Comments key="all" /> : spot ? <PlacePanel key={spot} id={spot} close={() => tree.go({ side: null })}>{view === 'map' && <p className="mt-5"><Button variant="plain" onClick={() => tree.go({ side: null })}>{T('All the places', 'Todos los lugares', 'Все места', 'Todos os lugares', 'Alle Orte')}</Button></p>}<TalkOn on={{ what: 'place', id: spot, title: family.places?.[spot]?.name ?? '' }} /></PlacePanel> : side ? <PersonPanel key={side} p={family.people[side]} /> : view === 'map' ? <PlaceList onPick={(id) => tree.go({ side: `place ${id}` })} /> : null;
  const screen = { check: <Check />, tree: <TreeStage picked={side} />, relatives: <RelativesTab me={me} how={tree.kinOf} ask={s.shared ? () => tree.store.set({ asking: true }) : undefined} twice={tree.canChange(s) && <Doubles how={tree.joiner} className="mt-8" />} />, map: <MapStage picked={spot} onPick={(id) => { pressed('place'); tree.go({ side: `place ${id}` }); }} />, pictures: <Album />, stories: <Telling stories={told ? <Stories /> : null} how={me && tree.kinOf} />, questions: <Ask /> }[view];
  useExternalSync(() => { countAs(where); tabbed(view); }, [where, view], 'servidor');
  return (
    <TreeProvider value={known}>
      <Tabs value={view} onValueChange={(to) => tree.go({ view: to as tree.View, side: null })} className="group/page grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_minmax(0,1fr)_auto]">
        <Bar me={me} />
        <TabsList aria-label={s.title} className="overflow-x-auto border-y border-ink px-1.5 [scrollbar-width:none] phone:px-0">
          {TABS().map(([k, name]) => full[k] && <TabsTrigger key={k} value={k} onClick={() => { if (k !== view) return; stage.current?.scrollTo(0, 0); tree.go({ view: k, side: null }); }} className="min-h-11 flex-none data-selected:font-semibold data-selected:shadow-[inset_0_-3px_var(--stamp)] phone:flex-[1_0_auto] phone:px-1 phone:text-[0.9rem]">{k === 'stories' && !told ? tellingNames().time : name}</TabsTrigger>)}
        </TabsList>
        <TabsContent key={view} value={view} className={cn('relative grid min-h-0 overflow-hidden', aside ? 'grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)] phone:grid-cols-[minmax(0,1fr)]' : 'grid-cols-[minmax(0,1fr)]', aside && (list ? 'phone:grid-rows-[100%]' : 'phone:grid-rows-[42%_58%]'))}>
          <div ref={stage} className={cn('relative min-h-0 min-w-0', list ? 'overflow-y-auto' : 'grid overflow-hidden')}>
            {list ? <div className={cn('mx-auto px-[1.15rem] pt-6 pb-16', view === 'pictures' ? 'max-w-312' : 'max-w-176')}>{screen}</div> : screen}
          </div>
          {/* Over a list there is nothing to keep in view, so on a phone the person gets the whole screen. */}
          {aside && <aside key={side ?? 'places'} ref={side ? focus : undefined} tabIndex={-1} onKeyDown={(e) => { if (e.key === 'Escape' && side) tree.go({ side: null }); }} className={cn('relative min-h-0 overflow-y-auto border-l bg-sheet px-5 pt-5 pb-10 outline-none [overflow-wrap:anywhere] phone:border-t phone:border-l-0 phone:border-ink phone:px-4', list && 'phone:absolute phone:inset-0 phone:z-4 phone:border-t-0')}>{aside}</aside>}
        </TabsContent>
        <Foot suggest={suggest} picked={!!side} />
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
  const { shared, invented, title, notes, only } = useStore(tree.store, (x) => x), side = useStore(tree.store, (x) => x.side), fresh = tree.told(notes).filter((n) => n.at > tree.seenAt(shared?.id) && !tree.wrote(n.id)).length;
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-[1.15rem] pt-2.5 pb-1.5 phone:px-4 phone:pt-2 phone:pb-1">
      <p className="mr-auto font-heading text-[1.6rem] phone:flex-1 phone:text-[1.45rem]">{title}</p>
      {shared && <Button variant="plain" data-press="who are you" onClick={() => tree.store.set({ asking: true })}>{me ? T(`You: ${first(me)}`, `Sos ${first(me)}`, `Вы: ${first(me)}`, `Você: ${first(me)}`, `Du: ${first(me)}`) : T('Who are you?', '¿Quién sos?', 'Кто вы?', 'Quem é você?', 'Wer bist du?')}</Button>}
      {(shared || invented) && <Button variant="plain" data-press="comments" onClick={() => tree.go({ side: side === 'all' ? null : 'all' })}>{T('Comments', 'Comentarios', 'Комментарии', 'Comentários', 'Kommentare')}{fresh > 0 && <b className="ml-1.5 inline-block rounded-full bg-seal px-2 text-[0.82rem] text-white">{count(fresh)}</b>}</Button>}
      {shared?.owner ? <Button data-press="share" onClick={() => openWindow((close) => <Sharing close={close} />)}>{T('Sharing', 'Compartido', 'Доступ', 'Compartilhada', 'Geteilt')}</Button> : !shared && !invented && !only && <Button data-press="share" onClick={() => void shareNow()}>{T('Share with my family', 'Compartir con mi familia', 'Поделиться с семьёй', 'Compartilhar com minha família', 'Mit meiner Familie teilen')}</Button>}
      {!only && <Button variant="plain" data-press="print or excel" onClick={() => openWindow((close) => <TakeOutThis first="print" close={close} />)}>{T('Print or save', 'Imprimir o guardar', 'Распечатать или сохранить', 'Imprimir ou salvar', 'Drucken oder speichern')}</Button>}
      {!only && !(invented && location.pathname.includes('/demo')) && <Button variant="plain" data-press="open another" className="phone:hidden" onClick={tree.another}>{shared && !shared.owner ? T('Open my own tree', 'Abrir mi propio árbol', 'Открыть своё древо', 'Abrir minha própria árvore', 'Meinen eigenen Stammbaum öffnen') : T('Open another', 'Abrir otro', 'Открыть другое', 'Abrir outra', 'Einen anderen öffnen')}</Button>}
    </div>
  );
}

/** Below the tree. With somebody open, a phone has no room to spare. */
function Foot({ suggest, picked }: { suggest: boolean; picked: boolean }) {
  const invented = useStore(tree.store, (s) => s.invented);
  if (invented) return <Yours />;
  return suggest && <Suggest className={cn(picked && 'phone:hidden')} />;
}
/** Under the invented family: whoever likes it can have theirs. */
const Yours = () => (
  <div className="flex items-center gap-x-6 gap-y-2 border-t border-ink bg-sheet py-3 pr-3 pl-[1.15rem] phone:block phone:p-2.5">
    <p className="flex-1 text-soft phone:hidden">{T('Nobody here is real. Press anybody, open the map, write a comment: nothing is kept.', 'Nadie acá es real. Tocá a cualquiera, abrí el mapa, escribí un comentario: no se guarda nada.', 'Все здесь вымышлены. Нажмите на любого, откройте карту, напишите комментарий: ничего не сохранится.', 'Ninguém aqui é real. Toque em qualquer pessoa, abra o mapa, escreva um comentário: nada fica guardado.', 'Niemand hier ist echt. Tippe jemanden an, öffne die Karte, schreib einen Kommentar: Nichts wird gespeichert.')}</p>
    <a href="/app/" data-press="start a tree" className={buttonVariants({ size: 'big', className: 'text-[1.25rem] phone:w-full' })}>{T('Start your own tree', 'Empezá tu propio árbol', 'Начать своё древо', 'Comece sua própria árvore', 'Beginne deinen eigenen Stammbaum')}</a>
  </div>
);

const graded = (l: Link) => l.said ?? l.grade;
function TreeStage({ picked }: { picked: string | null }) {
  const { family, see } = useTree(), at = useRef<Zoomable>(null), [said] = useState(words), sure = family.links.some((l) => l.said), known = family.links.some((l) => l.said === 'family');
  return (
    <section className="relative flex min-h-0 min-w-0 flex-col">
      <Finder family={family} onPick={see} className="z-2 w-[min(16rem,calc(100%-2rem))] flex-none wide:absolute! wide:top-3 wide:left-4 phone:mx-4 phone:mt-3" />
      {!picked && <Small className="hidden flex-none px-4 pt-2.5 phone:block short:group-has-data-suggest/page:hidden">{T('Press somebody to read about them. Spread two fingers to come closer. In "Relatives" they are all in a list.', 'Tocá a alguien para leer sobre esa persona. Separá dos dedos para acercarte. En "Parientes" están todos en una lista.', 'Нажмите на человека, чтобы прочитать о нём. Раздвиньте два пальца, чтобы приблизить. В разделе «Родня» все собраны списком.', 'Toque em alguém para ler sobre a pessoa. Afaste dois dedos para se aproximar. Em "Parentes" estão todos em uma lista.', 'Tippe jemanden an, um mehr zu lesen. Zieh zwei Finger auseinander, um näher heranzugehen. Unter „Verwandte“ stehen alle in einer Liste.')}</Small>}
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

const Scan = ({ s }: { s: Source }) => { const { family } = useTree(), p = paperOf(family, s); return p && <PageShot p={p} />; };
function Stories() {
  const { family, see, title } = useTree(), papers = Object.values(family.sources).filter((s) => !imported(s)).slice(0, 500);
  const cited = useMemo(() => { const all = new Map<string, Person[]>(); for (const p of Object.values(family.people)) for (const id of p.sources ?? []) all.set(id, [...(all.get(id) ?? []), p]); return all; }, [family]);
  const section = 'mt-10 border-t border-ink pt-6 first:mt-0 first:border-t-0 first:pt-0';
  return (
    <>
      {family.stories?.map((x) => <section key={x.title} className={section}><h2 className="text-[1.9rem]">{x.title}</h2><Paragraphs text={x.text} className="leading-[1.7]" />{!!x.sources?.length && <From sources={x.sources} title={title} />}<TalkOn on={{ what: 'story', id: x.id, title: x.title }} /></section>)}
      {papers.length > 0 && <section className={section}><h2 className="mb-2 text-[1.9rem]">{T('Documents', 'Documentos', 'Документы', 'Documentos', 'Dokumente')}</h2>{papers.map((s) => { const about = cited.get(s.id) ?? []; return <Collapsible key={s.id} className="border-t py-2.5"><CollapsibleTrigger>{title(s)}</CollapsibleTrigger><CollapsibleContent>{s.says && s.says !== s.title && <blockquote className="my-2 max-h-72 overflow-y-auto bg-ground px-3 py-2.5 whitespace-pre-line">{s.says}</blockquote>}<Scan s={s} />{about.length > 0 && <p className="mt-2"><Names people={about.slice(0, 12)} see={see} /></p>}{s.url && <p className="mt-2"><Web href={s.url}>{T('Open the document', 'Abrir el documento', 'Открыть документ', 'Abrir o documento', 'Dokument öffnen')}</Web></p>}</CollapsibleContent></Collapsible>; })}</section>}
      {family.searched && <section className={section}><h2 className="text-[1.9rem]">{T('Where we looked', 'Dónde buscamos', 'Где мы искали', 'Onde procuramos', 'Wo wir gesucht haben')}</h2><Small className="mt-1.5 mb-2">{T('Also where we found nothing, so nobody does it twice. We didn\'t always read the whole book.', 'También donde no encontramos nada, para que nadie lo repita. No siempre leímos el libro entero.', 'И там, где ничего не нашли, чтобы не искать дважды. Книги не всегда прочитаны целиком.', 'Também onde não achamos nada, para que ninguém repita. Nem sempre lemos o livro inteiro.', 'Auch dort, wo wir nichts gefunden haben, damit niemand doppelt sucht. Wir haben nicht immer das ganze Buch gelesen.')}</Small>{family.searched.map((x, i) => <Collapsible key={i} className="border-t py-2.5"><CollapsibleTrigger>{x.title}</CollapsibleTrigger><CollapsibleContent>{x.text?.split('\n').map((l, j) => <p key={j} className="mt-1.5">{l}</p>)}</CollapsibleContent></Collapsible>)}</section>}
    </>
  );
}
/** What only the family can say. They write it right there. */
const Ask = () => (
  <>
    <h2 className="text-[1.9rem]">{T('Do you know?', '¿Vos sabés?', 'Может быть, вы знаете?', 'Você sabe?', 'Weißt du es?')}</h2>
    <p className="mt-1.5 mb-5">{T('The papers don\'t say this yet. If you remember anything, write it here.', 'Los papeles todavía no lo dicen. Si te acordás de algo, escribilo acá.', 'В документах этого пока нет. Если что-то помните, напишите здесь.', 'Os papéis ainda não dizem isto. Se você lembrar de algo, escreva aqui.', 'Das steht noch in keinem Dokument. Wenn du dich an etwas erinnerst, schreib es hier.')}</p>
    <Questions Answers={TalkOn} />
  </>
);

// Somebody
/** What a parent stands on: the document the file names, or that there's none. About somebody who may be alive we don't say. */
function Stands({ l }: { l: Link }) {
  const { family, title } = useTree(), tag = l.said && <Badge variant={l.said}>{GRADES(l.said)}</Badge>, paper = l.sources.map((s) => family.sources[s]).find((s) => s && !imported(s));
  if (family.people[l.child].living || family.people[l.parent].living) return tag;
  const text = paper ? `${T('Source', 'Fuente', 'Источник', 'Fonte', 'Quelle')}: ${title(paper)}${l.said === 'proven' || best(l.sources, family.sources) ? '' : `. ${T('Not checked here', 'Sin revisar acá', 'Здесь не проверено', 'Não conferido aqui', 'Hier nicht geprüft')}`}` : l.said === 'proven' || l.said === 'family' ? null : T('No document yet', 'Todavía sin documento', 'Документа пока нет', 'Ainda sem documento', 'Noch kein Dokument');
  return <>{tag}{text && <span className="mt-0.5 block text-[0.82rem] text-soft">{text}</span>}</>;
}
function PersonPanel({ p }: { p: Person }) {
  const { family } = useTree(), { shared, root, only } = useStore(tree.store, (s) => s), talks = useStore(tree.store, tree.canTalk), mine = useStore(tree.store, tree.canChange), me = tree.meIn(tree.store.get()), up = family.links.filter((l) => l.child === p.id), solid = up.filter((l) => l.grade !== 'lead'), leads = up.filter((l) => l.grade === 'lead');
  const papers = [...new Set([...(p.sources ?? []), ...up.flatMap((l) => l.sources)])].map((s) => family.sources[s]).filter((s) => s && !imported(s)), shots = albumOf(family).filter((x) => x.people.some((k) => whoIs(family, k) === p)), about = notesIn(p.notes, lang) as string | undefined, kin = tree.kinOf(p);
  return (
    <>
      <Close onClick={() => tree.go({ side: null })} />
      {p.photo && (shared ?? only) && <Face photo={p.photo} />}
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
      {p.id !== root && <p className="mt-6"><Button variant="plain" data-press="start from here" onClick={() => tree.startFrom(p.id)}>{T('Start the tree from here', 'Empezar el árbol desde acá', 'Показать древо от этого человека', 'Começar a árvore daqui', 'Stammbaum hier beginnen')}</Button></p>}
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
function TalkOn({ on }: { on: Note['on'] }) { const open = useStore(tree.store, tree.canTalk); return open && <div className={on?.what === 'question' ? undefined : 'mt-5'}><Talk on={on} /></div>; }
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
