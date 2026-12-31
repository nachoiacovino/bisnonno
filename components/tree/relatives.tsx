'use client';

// The tab with everybody in the family: first the cousins, with a map of where they went, and then the whole list. The app and the family's link show the same one.
import { type ReactNode, useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { hasRelatives, relatives } from '@/lib/kin.js';
import { keyOf } from '@/lib/people';
import { count, some, T } from '@/lib/say';
import type { Family, Link, Person, Told } from '@/lib/types';
import { Dot, Finder, GRADES, Names, Paragraphs, Partly, seatsOf, Small, span, Unsure, Zooms } from './bits';
import { Chart } from './chart';
import { useTree } from './context';
import type { Zoomable } from './fan';
import { travelsOf } from './pictures';

/** A line in a list of people. */
function PersonRow({ p, children, sign }: { p: Person; children?: ReactNode; sign?: ReactNode }) {
  const { see } = useTree();
  return <li className="flex items-center gap-2 border-t"><Button variant="bare" onClick={() => see(p.id)} className="group min-h-12 flex-1 py-1.5"><b className="font-medium group-hover:text-stamp">{p.name}</b> <span className="text-[0.92rem] text-soft">{span(p)}</span>{children}</Button>{sign}</li>;
}
const Tag = ({ l }: { l: Link }) => { const said = l.said ?? (l.grade === 'lead' ? 'lead' : null); return said && <Badge variant={said} className="ml-2">{GRADES(said)}</Badge>; };

/** Everybody, by how far back they are. On a phone it's easier to read than the drawing. */
const age = (g: number) => [T('Where the tree starts', 'Donde empieza el árbol', 'Начало древа', 'Onde a árvore começa', 'Wo der Stammbaum beginnt'), T('Parents', 'Padres', 'Родители', 'Pais', 'Eltern'), T('Grandparents', 'Abuelos', 'Бабушки и дедушки', 'Avós', 'Großeltern'), T('Great-grandparents', 'Bisabuelos', 'Прабабушки и прадедушки', 'Bisavós', 'Urgroßeltern'), T('Great-great-grandparents', 'Tatarabuelos', 'Прапрабабушки и прапрадедушки', 'Trisavós', 'Ururgroßeltern')][g] ?? T(`Ancestors, generation ${g}`, `Antepasados, generación ${g}`, `Предки, ${g}-е поколение`, `Antepassados, geração ${g}`, `Vorfahren, Generation ${g}`);
function Everybody({ twice }: { twice?: ReactNode }) {
  const { family, see } = useTree();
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
      {twice}
      {groups.map((g, i) => group(age(i), g))}
      {group(T('Brothers, sisters and others', 'Hermanos, hermanas y otros', 'Братья, сёстры и другие родные', 'Irmãos, irmãs e outros', 'Geschwister und andere'), joined)}
      {group(T('Not joined to the tree', 'Sin unir al árbol', 'Не связаны с древом', 'Sem ligação com a árvore', 'Nicht mit dem Stammbaum verbunden'), apart, T('We don\'t know yet if they are family.', 'Todavía no sabemos si son de la familia.', 'Пока не знаем, родня ли это.', 'Ainda não sabemos se são da família.', 'Wir wissen noch nicht, ob sie zur Familie gehören.'))}
    </>
  );
}

type Group = { up: number; tops: string[]; people: { id: string }[] };
type About = Told & { people: string[]; places?: string[] };
const Branch = ({ b }: { b: Told }) => <Collapsible className="border-t py-2.5"><CollapsibleTrigger data-press="about a branch">{T('What we know about this branch', 'Qué sabemos de esta rama', 'Что мы знаем об этой ветви', 'O que sabemos deste ramo', 'Was wir über diesen Zweig wissen')}<Unsure sure={b.sure} />{b.sure === 'proven' && <Badge className="ml-2">{GRADES('proven')}</Badge>}</CollapsibleTrigger><CollapsibleContent><Paragraphs text={b.text} /></CollapsibleContent></Collapsible>;

const happenings = (p: Person) => [p.birth, ...(p.life ?? []), p.death].filter((e) => e !== undefined);
/** Where somebody was born and where they ended up, as far as the tree says. */
function way(p: Person) {
  const towns = happenings(p).map((e) => e.place?.split(/,| \(/)[0].trim()).filter(Boolean), last = towns.at(-1);
  return p.birth?.place && last !== towns[0] ? `${towns[0]} → ${last}` : last ?? '';
}
/** Everybody who isn't an ancestor, with those who come from the same couple, and what is known about each branch. */
const cousinsOf = (family: Family, eye: string | null) => {
  const groups = relatives(family as never, eye) as unknown as Group[], alone = new Set<About>(family.branches), branches = new Map<Group, About[]>();
  for (const g of groups) { const refs = new Set(g.tops.map((id) => keyOf(family.people[id]))), mine = [...alone].filter((b) => b.people.some((x) => refs.has(x))); branches.set(g, mine); for (const b of mine) alone.delete(b); }
  return { groups, branches, left: [...alone] };
};
/** Who of these was in each place, for the map. A branch counts too: some cousins are only in what is written about it. */
function spread(family: Family, groups: Group[]) {
  const people = new Set(groups.flatMap((g) => g.people.map((x) => x.id))), at = new Map<string, Set<string>>(), told = new Set((family.branches ?? []).flatMap((b) => b.places ?? []).filter((id) => family.places?.[id]));
  for (const id of people) for (const e of happenings(family.people[id])) if (e.at && family.places?.[e.at]) at.set(e.at, (at.get(e.at) ?? new Set()).add(id));
  return { at, all: new Set([...at.keys(), ...told]), among: { people, places: told } };
}

/** Where they went. Pressing a place leaves only the ones who were there. */
function CousinsMap({ where, picked, onPick }: { where: ReturnType<typeof spread>; picked: string | null; onPick: (id: string | null) => void }) {
  const { family } = useTree(), at = useRef<Zoomable>(null), place = picked ? family.places?.[picked] : undefined, m = where.all.size;
  return (
    <section className="mb-10">
      <h2 className="text-[1.9rem]">{T('Where our cousins are', 'Dónde están nuestros primos', 'Где наши двоюродные', 'Onde estão nossos primos', 'Wo unsere Cousins sind')}</h2>
      <Small className="mt-1">{T(`We know ${count(m)} places where they lived. Press one to see who was there.`, `Conocemos ${count(m)} lugares donde vivieron. Tocá uno para ver quién estuvo ahí.`, `Мы знаем ${count(m)} ${some(m, 'место', 'места', 'мест')}, где они жили. Нажмите на место, чтобы увидеть, кто там был.`, `Conhecemos ${count(m)} lugares onde viveram. Toque em um para ver quem esteve lá.`, `Wir kennen ${count(m)} Orte, an denen sie gelebt haben. Tippe auf einen, um zu sehen, wer dort war.`)}</Small>
      <div className="relative mt-3 h-88 border border-ink phone:h-60"><Chart ref={at} family={family} picked={picked} among={where.among} onPick={(id) => onPick(id === picked ? null : id)} /></div>
      <Zooms of={at} whole={T('Whole map', 'Mapa entero', 'Вся карта', 'Mapa inteiro', 'Ganze Karte')} className="mt-2 ml-auto w-fit" />
      {place && <p className="mt-3 flex flex-wrap items-baseline gap-x-4 bg-sheet px-3.5 py-2.5"><b className="font-semibold">{place.name}</b><Button variant="plain" className="ml-auto" onClick={() => onPick(null)}>{T('Show everybody', 'Mostrar a todos', 'Показать всех', 'Mostrar todos', 'Alle zeigen')}</Button></p>}
    </section>
  );
}

type Show = { me?: Person; /** What somebody is to whoever is looking. */ how: (p: Person) => string | null | undefined; /** Opens "who are you?", where we don't know. */ ask?: () => void };
/** Brothers and sisters, uncles, cousins. Nearest first. */
function Cousins({ eye, me, how, ask }: Show & { eye: string | null }) {
  const { family, see } = useTree(), { side } = travelsOf(family), limit = family.branches ? Infinity : 40, [place, setPlace] = useState<string | null>(null);
  const { groups: all, branches, left: loose } = useMemo(() => cousinsOf(family, eye), [family, eye]), where = useMemo(() => spread(family, all), [family, all]);
  const there = place ? where.at.get(place) ?? new Set<string>() : null, tells = (b: About) => !place || !!b.places?.includes(place), left = loose.filter(tells);
  const groups = there ? all.map((g) => ({ ...g, from: g, people: g.people.filter((x) => there.has(x.id)) })).filter((g) => g.people.length || branches.get(g.from)?.some(tells)) : all.map((g) => ({ ...g, from: g }));
  const row = ({ id }: { id: string }) => { const p = family.people[id], kin = how(p), road = way(p); return <PersonRow key={id} p={p}>{(kin || road) && <span className="block text-[0.92rem] text-soft">{kin && <span className="mr-2.5 font-heading text-[1.05rem] italic">{kin}</span>}{road}</span>}</PersonRow>; };
  const couple = (g: (typeof groups)[number]) => {
    const hue = side.get(g.tops[0]), more = g.people.slice(12);
    return (
      <div key={g.tops.join()} className="mt-6">
        <h3 className="mb-1.5 text-[1.3rem]">{hue !== undefined && <Dot side={hue} />}<Names people={g.tops.map((id) => family.people[id])} see={see} and className="no-underline" /></h3>
        {branches.get(g.from)?.filter(tells).map((b) => <Branch key={b.title} b={b} />)}
        <ul>{g.people.slice(0, 12).map(row)}</ul>
        {more.length > 0 && <Collapsible><CollapsibleTrigger className="border-t py-2.5">{T(`${count(more.length)} more`, `${count(more.length)} más`, `Ещё ${count(more.length)}`, `mais ${count(more.length)}`, `${count(more.length)} weitere`)}</CollapsibleTrigger><CollapsibleContent><Partly list={more} first={60}>{(part) => <ul>{part.map(row)}</ul>}</Partly></CollapsibleContent></Collapsible>}
      </div>
    );
  };
  const NEAR = [T('Brothers, sisters and their children', 'Hermanos y sobrinos', 'Братья, сёстры и их дети', 'Irmãos e sobrinhos', 'Geschwister und ihre Kinder'), T('Uncles, aunts and cousins', 'Tíos y primos', 'Дяди, тёти и двоюродные', 'Tios e primos', 'Onkel, Tanten, Cousins und Cousinen'), T('From the same great-grandparents', 'De los mismos bisabuelos', 'От общих прабабушек и прадедушек', 'Dos mesmos bisavós', 'Von denselben Urgroßeltern'), T('From the same great-great-grandparents', 'De los mismos tatarabuelos', 'От общих прапрабабушек и прапрадедушек', 'Dos mesmos trisavós', 'Von denselben Ururgroßeltern')];
  const far = groups.filter((g) => g.up > 4), farther = far.reduce((n, g) => n + g.people.length, 0), section = 'mt-10 first:mt-0';
  return (
    <>
      {!me && ask && <p className="mb-6">{T('Say who you are and we\'ll tell you how each one is related to you.', 'Decinos quién sos y te contamos qué es cada uno tuyo.', 'Скажите, кто вы, и мы покажем, кем вам приходится каждый.', 'Diga quem você é e contamos o que cada um é seu.', 'Sag, wer du bist, und wir zeigen dir, wie ihr verwandt seid.')} <Button variant="plain" onClick={ask}>{T('Who are you?', '¿Quién sos?', 'Кто вы?', 'Quem é você?', 'Wer bist du?')}</Button></p>}
      {where.all.size > 1 && <CousinsMap where={where} picked={place} onPick={setPlace} />}
      {NEAR.map((name, i) => { const list = groups.filter((g) => g.up === i + 1); return list.length > 0 && <section key={name} className={section}><h2 className="text-[1.9rem]">{name}</h2><Partly list={list} first={limit}>{(part) => part.map(couple)}</Partly></section>; })}
      {far.length > 0 && <section className={section}><h2 className="text-[1.9rem]">{T('Further back', 'Más atrás', 'Дальше вглубь', 'Mais atrás', 'Weiter zurück')}</h2>{place ? far.map(couple) : <Collapsible><CollapsibleTrigger className="py-2.5">{farther === 1 ? T('1 relative', '1 pariente', 'Родственников: 1', '1 parente', '1 verwandte Person') : T(`${count(farther)} relatives`, `${count(farther)} parientes`, `Родственников: ${count(farther)}`, `${count(farther)} parentes`, `${count(farther)} Verwandte`)}</CollapsibleTrigger><CollapsibleContent><Partly list={far} first={limit}>{(part) => part.map(couple)}</Partly></CollapsibleContent></Collapsible>}</section>}
      {left.length > 0 && <section className={section}><h2 className="text-[1.9rem]">{T('Other branches', 'Otras ramas', 'Другие ветви', 'Outros ramos', 'Andere Zweige')}</h2>{left.map((b) => <div key={b.title} className="mt-6"><h3 className="mb-1.5 text-[1.3rem]">{b.title}</h3><Branch b={b} /></div>)}</section>}
    </>
  );
}

/** twice: people who may be here two times, for whoever can put them together. */
export function RelativesTab({ me, how, ask, twice }: Show & { twice?: ReactNode }) {
  const { family } = useTree(), eye = me?.id ?? family.root, [all, setAll] = useState(false), cousins = useMemo(() => !!family.branches?.length || hasRelatives(family as never, eye), [family, eye]);
  if (!cousins) return <Everybody twice={twice} />;
  return (
    <>
      <ToggleGroup aria-label={T('Relatives', 'Parientes', 'Родня', 'Parentes', 'Verwandte')} deselectable={false} value={[all ? 'all' : 'cousins']} onValueChange={([to]) => setAll(to === 'all')} className="mb-7"><ToggleGroupItem value="cousins" data-press="cousins">{T('Cousins and more', 'Primos y más', 'Двоюродные и другие', 'Primos e mais', 'Cousins und mehr')}</ToggleGroupItem><ToggleGroupItem value="all" data-press="everybody">{T('Everybody', 'Todos', 'Все', 'Todos', 'Alle')}</ToggleGroupItem></ToggleGroup>
      {all ? <Everybody twice={twice} /> : <Cousins eye={eye} me={me} how={how} ask={ask} />}
    </>
  );
}
