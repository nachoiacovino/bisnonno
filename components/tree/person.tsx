'use client';

import type { ReactNode } from 'react';
import { cn } from 'cn';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { happened, word } from '@/lib/events.js';
import { partners } from '@/lib/kin.js';
import { plain, when } from '@/lib/plain.js';
import { best, standing } from '@/lib/proof.js';
import { isWeb, lang, T } from '@/lib/say';
import { union } from '@/lib/shared.js';
import type { Family, Happening, Link, Person, Source } from '@/lib/types';
import { doubts, year, yearText } from '@/lib/years.js';
import { Lines, Small, Web } from './bits';
import { useTree } from './context';

/** The importer's own note about a file isn't a paper about anybody. */
export const imported = (s: Source) => s.kind === 'file' && !!s.says?.startsWith('Imported on');

/** Every paper about somebody, and about who their parents are. The file it all came from isn't one. */
export const papersOf = (family: Family, p: Person) => union(p.sources, ...family.links.filter((l) => l.child === p.id).map((l) => l.sources)).map((id) => family.sources[id]).filter((s) => s && !imported(s));

const Quoted = ({ children, className }: { children: ReactNode; className?: string }) => <span className={cn('text-[0.86rem] text-soft italic', className)}>{children}</span>;

/** What a date or an event stands on, right next to it: the source's name, or that there isn't one. */
export function Proof({ e, p, block = false }: { e?: Happening; p: Person; block?: boolean }) {
  const { family, title } = useTree(), on = p.living ? undefined : standing(e, p, family.sources);
  if (on === undefined || on === 'person') return null;
  if (on === null || on === 'file') return <Badge variant="none">{on ? T('Not checked', 'Sin comprobar', 'Не проверено', 'Não conferido', 'Nicht geprüft') : T('No source yet', 'Todavía sin fuente', 'Пока без источника', 'Ainda sem fonte', 'Noch keine Quelle')}</Badge>;
  return <Quoted className={cn(block && 'block')}>{(e?.sources ?? []).map((id) => family.sources[id]).filter(Boolean).map((s) => (s.told_by ? `${title(s)} (${s.told_by})` : title(s))).join(' · ')}</Quoted>;
}
/** Where a text comes from, or that nothing says it. */
export function From({ sources: ids, title }: { sources?: string[]; title: (s: Source) => string }) {
  const { family } = useTree();
  return <p className="mt-3"><Quoted>{best(ids, family.sources) ? `${T('From', 'De', 'Источник', 'De', 'Aus')}: ${(ids ?? []).map((id) => family.sources[id]).filter(Boolean).map(title).join(' · ')}` : T('No source yet', 'Todavía sin fuente', 'Пока без источника', 'Ainda sem fonte', 'Noch keine Quelle')}</Quoted></p>;
}

export function Fact({ label, e, p }: { label: string; e?: Happening; p: Person }) {
  if (!e?.date && !e?.place) return null;
  return <p className="mb-1"><b className="font-semibold">{label}</b> {[when(e.date, lang), e.place].filter(Boolean).join(', ')} <Proof e={e} p={p} block /></p>;
}
export const Born = ({ p }: { p: Person }) => <Fact label={p.birth?.what ? word(p.birth.what, lang) ?? '' : T('Born', 'Nació', 'Рождение:', 'Nascimento', 'Geboren')} e={p.birth} p={p} />;
export const Died = ({ p }: { p: Person }) => <Fact label={p.death?.what ? word(p.death.what, lang) ?? '' : T('Died', 'Murió', 'Смерть:', 'Morte', 'Gestorben')} e={p.death} p={p} />;

const born = (p: Person) => year(p.birth?.date) ?? 9999;
const years = (p: Person) => { if (p.living) return ''; const [a, b] = [p.birth?.date, p.death?.date].map(yearText); return a || b ? `${a ?? '?'}–${b ?? ''}` : ''; };

/** Everybody close, one line each, with what they are to this person on the left. mark: a sign next to a parent, for how sure it is. */
export function Relatives({ p, mark }: { p: Person; mark: (l: Link) => ReactNode }) {
  const { family, see } = useTree(), { people } = family, say = (k: string) => word(k, lang) ?? '', solid = family.links.filter((l) => l.grade !== 'lead');
  const up = solid.filter((l) => l.child === p.id).toSorted((a, b) => Number(people[a.parent].sex === 'F') - Number(people[b.parent].sex === 'F')), parents = new Set(up.map((l) => l.parent));
  const sorted = (ids: string[]) => [...new Set(ids)].map((id) => people[id]).toSorted((a, b) => born(a) - born(b));
  const one = (x: Person, sign?: ReactNode) => (
    <li key={x.id} className="border-t first:border-t-0">
      <Button variant="name" onClick={() => see(x.id)} className="flex min-h-11 w-full items-center gap-2.5 py-1.5 font-semibold">
        <span className="flex-1">{x.name}{years(x) && <small className="text-[0.88rem] font-normal whitespace-nowrap text-soft"> {years(x)}</small>}{sign && <span className="mt-0.5 block font-normal">{sign}</span>}</span>
        <span aria-hidden="true" className="text-[1.35rem] leading-none text-soft">›</span>
      </Button>
    </li>
  );
  const row = (key: string, label: string, kids: ReactNode[]) => kids.length > 0 && <div key={key} className="grid grid-cols-[6.2rem_minmax(0,1fr)] gap-x-3 border-t"><h4 className="py-3 text-[0.88rem] leading-snug text-soft">{label}</h4><ul>{kids}</ul></div>;
  return (
    <section className="my-6 border-t border-ink">
      <h3 className="mt-3.5 mb-1.5 text-[1.3rem]">{say('family')}</h3>
      {up.length ? up.map((l) => { const x = people[l.parent]; return row(x.id, say(x.sex === 'M' ? 'father' : x.sex === 'F' ? 'mother' : 'parents'), [one(x, mark(l))]); })
        : <div className="grid grid-cols-[6.2rem_minmax(0,1fr)] gap-x-3 border-t"><h4 className="py-3 text-[0.88rem] text-soft">{say('parents')}</h4><p className="py-2.5">{say('unknown')}</p></div>}
      {[...(partners(family as never, p.id) as unknown as Map<string, boolean>)].map(([id, wed]) => row(id, say(!wed || !people[id].sex ? 'partner' : people[id].sex === 'F' ? 'wife' : 'husband'), [one(people[id])]))}
      {row('children', say('children'), sorted(solid.filter((l) => l.parent === p.id).map((l) => l.child)).map((x) => one(x)))}
      {row('siblings', say('siblings'), sorted(solid.filter((l) => parents.has(l.parent) && l.child !== p.id).map((l) => l.child)).map((x) => one(x)))}
    </section>
  );
}

/** What can't be right about somebody, said where they are read about. */
export function Doubts({ p }: { p: Person }) {
  const { family } = useTree();
  if (p.living) return null;
  const all = doubts(p as never, undefined, family.links.filter((l) => l.child === p.id && l.grade !== 'lead').map((l) => family.people[l.parent]).filter((x) => !x.living) as never) as string[];
  return all.length > 0 && <div role="note" className="my-3 border-l-[3px] border-stamp py-0.5 pl-3"><b className="font-semibold">{T('Something doesn\'t fit here', 'Acá hay algo que no cierra', 'Здесь что-то не сходится', 'Há algo que não bate aqui', 'Hier passt etwas nicht')}</b>{all.map((x) => <p key={x} className="mt-0.5">{plain(x, lang)}</p>)}</div>;
}

export const PlaceName = ({ e }: { e: Happening }) => { const { family, place } = useTree(); return e.at && place && family.places?.[e.at] ? <Button variant="plain" size="sm" className="decoration-soft decoration-dotted underline-offset-4" onClick={() => place(e.at ?? '')}>{e.place}</Button> : e.place; };
/** What happened to somebody, in order. after: what else to say about each one. */
export function Life({ p, after }: { p: Person; after?: (e: Happening) => ReactNode }) {
  return !!p.life?.length && (
    <section>
      <h3 className="mt-6 mb-2 text-[1.3rem]">{word('life', lang)}</h3>
      <ul>{p.life.map((e, i) => <li key={i} className="border-t py-2"><b className="font-semibold">{when(e.date, lang)}</b> {happened(e, lang)}{after?.(e)}{e.place && <><br /><PlaceName e={e} /></>}{e.text && <Lines className="mt-0.5 text-[0.9rem] text-soft">{e.text}</Lines>} <Proof e={e} p={p} block /></li>)}</ul>
    </section>
  );
}

/** The papers, with the page first and what it says under it. shot: the picture, or nothing when there's no scan. */
export function Papers({ list, shot, kind }: { list: Source[]; shot: (s: Source) => ReactNode; kind?: (s: Source) => ReactNode }) {
  const { title, says } = useTree();
  return list.length > 0 && (
    <section className="my-6 border-t border-ink">
      <h3 className="mt-3.5 mb-3 text-[1.3rem]">{word('papers', lang)}</h3>
      {list.map((s) => (
        <article key={s.id} className="border-t pt-5 pb-5 first-of-type:border-t-0 first-of-type:pt-0">
          {shot(s)}
          <h4 className="mt-3 mb-1.5 font-semibold">{title(s)}</h4>{s.where && <Small className="mb-1.5">{s.where}</Small>}{kind?.(s)}
          {s.says && s.says !== s.title && <Lines className="mb-2">{says(s)}</Lines>}
          {isWeb(s.url) && <p><Web href={s.url}>{word('archive', lang)}</Web></p>}
        </article>
      ))}
    </section>
  );
}

/** What a page says about somebody's parents that isn't certain enough for the tree. */
export const Leads = ({ title, children }: { title: string; children: ReactNode }) => <><h3 className="mt-6 mb-2 text-[1.3rem]">{title}</h3>{children}</>;
export const NameButton = ({ p }: { p: Person }) => { const { see } = useTree(); return <Button variant="plain" size="sm" className="mr-2.5 font-semibold" onClick={() => see(p.id)}>{p.name}</Button>; };
/** The scan of a document, among the pictures. */
export const paperOf = (family: Family, s: Source) => family.pictures?.find((x) => x.paper === s.id);
