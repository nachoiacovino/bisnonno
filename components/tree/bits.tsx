'use client';

import { type ComponentProps, Fragment, type ReactNode, type RefObject, useDeferredValue, useState } from 'react';
import { cn } from 'cn';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from '@/components/ui/combobox';
import { place } from '@/lib/fan.js';
import { colour } from '@/lib/map.js';
import { count, fold, isWeb, T } from '@/lib/say';
import { once } from '@/lib/store';
import type { Family, Grade, Person } from '@/lib/types';
import { yearText } from '@/lib/years.js';
import type { Zoomable } from './fan';

export interface Seat { id: string | null; of?: string; g: number; slot: number; link?: import('@/lib/types').Link }
/** Who sits where in the drawing. */
export const seatsOf = once((f: Family) => place(f as never) as Seat[]);

export const GRADES = (g?: string) => ({ proven: T('Proven', 'Probado', 'Подтверждено', 'Provado', 'Belegt'), family: T('The family knows', 'Lo sabe la familia', 'Знает семья', 'A família sabe', 'Die Familie weiß es'), probable: T('Probable', 'Probable', 'Вероятно', 'Provável', 'Wahrscheinlich'), lead: T('Not sure', 'Sin confirmar', 'Не подтверждено', 'Não confirmado', 'Nicht sicher') } as Record<string, string>)[g ?? ''];
/** For the key under the tree: what a solid color means when the family knows some of it. */
export const OR_FAMILY = () => T('A document, or the family knows', 'Un documento, o lo sabe la familia', 'Подтверждено или знает семья', 'Um documento, ou a família sabe', 'Ein Dokument, oder die Familie weiß es');
/** Something that isn't certain says so. */
export const Unsure = ({ sure }: { sure?: string }) => (/^(probable|lead)$/.test(sure ?? '') ? <Badge variant={sure as Grade} className="ml-2">{GRADES(sure)}</Badge> : null);

export function Web({ href, children, className }: { href?: string; children: ReactNode; className?: string }) {
  return <a href={isWeb(href) ? href : '#'} target="_blank" rel="noopener noreferrer nofollow" className={cn('underline underline-offset-[0.2em] hover:text-stamp', className)}>{children}</a>;
}
export const Small = ({ className, ...p }: ComponentProps<'p'>) => <p className={cn('text-[0.9rem] text-soft', className)} {...p} />;
export const Lines = ({ className, ...p }: ComponentProps<'p'>) => <p className={cn('whitespace-pre-line', className)} {...p} />;
/** A text with paragraphs. */
export const Paragraphs = ({ text, className }: { text?: string; className?: string }) => text?.split(/\n{2,}/).map((x, i) => <Lines key={i} className={cn('mt-3', className)}>{x}</Lines>);

/** Which grandparent, as a square of their colour. */
export const Dot = ({ side, className }: { side?: number; className?: string }) => <i className={cn('mr-2 inline-block size-[0.85rem] flex-none border border-ink align-[-0.08rem]', className)} style={{ background: colour(side) }} />;

/** What has just opened at the side takes the keyboard. */
export const focus = (e: HTMLElement | null) => e?.focus({ preventScroll: true });

/** A in a list, B and C. */
export function Names({ people, see, and = false, className }: { people: Person[]; see: (id: string) => void; and?: boolean; className?: string }) {
  return people.map((p, i) => <Fragment key={p.id}>{i > 0 && (and && i === people.length - 1 ? ` ${T('and', 'y', 'и', 'e', 'und')} ` : ', ')}<Button variant="plain" size="sm" className={className} onClick={() => see(p.id)}>{p.name}</Button></Fragment>);
}

/** 1881–1950. Nothing for somebody alive: a label saying so reads grim. */
export const span = (p: Person) => (p.living ? '' : [p.birth?.date, p.death?.date].map((x) => yearText(x) ?? '?').join('–').replace('?–?', '').replace(/–\?$/, '–'));

/** The first of a long list, and a button for the next ones. A big tree has more people than a phone can draw. */
export function Partly<V>({ list, first = 100, more = 300, children }: { list: V[]; first?: number; more?: number; children: (part: V[]) => ReactNode }) {
  const [shown, setShown] = useState(first), left = list.length - shown;
  return (
    <>
      {children(left > 0 ? list.slice(0, shown) : list)}
      {left > 0 && <p><Button variant="plain" onClick={() => setShown(shown + more)}>{T(`${count(left)} more`, `${count(left)} más`, `Ещё ${count(left)}`, `mais ${count(left)}`, `${count(left)} weitere`)}</Button></p>}
    </>
  );
}

const searchable = once((f: Family) => Object.values(f.people).map((p) => [fold(p.name), p] as const));
/** A box to find anybody in the tree, also the ones the drawing doesn't show. */
export function Finder({ family, onPick, value = '', className }: { family: Family; onPick: (id: string) => void; value?: string; className?: string }) {
  const [text, setText] = useState(value), [open, setOpen] = useState(false), asked = useDeferredValue(text);
  const words = fold(asked).split(/\s+/).filter(Boolean), hits = open && words.length ? searchable(family).filter(([n]) => words.every((w) => n.includes(w))).slice(0, 40).map(([, p]) => p) : [];
  const ask = T('Find somebody', 'Buscar a alguien', 'Найти человека', 'Procurar alguém', 'Jemanden suchen'), nobody = T('Nobody with that name', 'Nadie con ese nombre', 'Никого с таким именем', 'Ninguém com esse nome', 'Niemand mit diesem Namen');
  // Nothing stays chosen here, so the same person can be chosen again. What was typed stays until somebody changes it.
  return (
    <div className={cn('relative', className)}>
      <Combobox
        value={null} filter={false} autoHighlight query={text} open={open && words.length > 0}
        onQueryChange={(to, { reason }) => { if (reason === 'input-change') setText(to); }}
        onOpenChange={(to, { reason }) => { if (reason !== 'trigger-press') setOpen(to); }}
        onValueChange={(id: string | null) => { if (!id) return; setText(family.people[id].name); setOpen(false); onPick(id); }}
        announcement={(x) => (x.type === 'results' ? (x.count ? T(`${count(x.count)} people`, `${count(x.count)} personas`, `Найдено: ${count(x.count)}`, `${count(x.count)} pessoas`, `${count(x.count)} Personen`) : nobody) : null)}
      >
        <ComboboxInput enterKeyHint="search" placeholder={ask} aria-label={ask} onFocus={(e) => e.currentTarget.select()} onKeyDown={(e) => { if (e.key === 'Enter' && !hits.length) { e.preventDefault(); setOpen(false); } }} />
        <ComboboxContent>
          <ComboboxEmpty>{nobody}</ComboboxEmpty>
          <ComboboxList>{hits.map((p) => <ComboboxItem key={p.id} value={p.id} label={p.name}>{p.name} <span className="text-[0.9rem] text-soft">{[span(p), !p.living && p.birth?.place].filter(Boolean).join(', ')}</span></ComboboxItem>)}</ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
  );
}

/** Closer, further, and everything again. */
export function Zooms({ of, whole, className = 'absolute right-3 bottom-3' }: { of: RefObject<Zoomable | null>; whole: string; className?: string }) {
  return (
    <div className={cn('z-1 flex items-center divide-x divide-line border border-ink bg-sheet', className)}>
      <Button variant="icon" size="sm" aria-label={T('Closer', 'Acercar', 'Ближе', 'Aproximar', 'Näher')} onClick={() => of.current?.zoom(0.6)}>+</Button>
      <Button variant="icon" size="sm" aria-label={T('Further', 'Alejar', 'Дальше', 'Afastar', 'Weiter weg')} onClick={() => of.current?.zoom(1.7)}>−</Button>
      <Button variant="name" className="min-h-[2.6rem] px-3 text-[0.92rem]" onClick={() => of.current?.whole()}>{whole}</Button>
    </div>
  );
}

export const Keys = ({ className, children }: { className?: string; children: ReactNode }) => <ul className={cn('flex flex-wrap gap-x-4 gap-y-1 text-[0.9rem] text-soft', className)}>{children}</ul>;
/** What the marks in the tree mean. */
export const Key = ({ kind, children }: { kind: 'proven' | 'probable' | 'missing'; children: ReactNode }) => <li className="flex items-center gap-1.5"><i className={cn('size-4 border border-ink', { proven: 'bg-side', probable: 'stripes [--w:2.5px]', missing: 'border-dotted' }[kind])} />{children}</li>;
/** One colour for each grandparent, the same as in the tree. */
export function Legend({ family, others = false, className }: { family: Family; others?: boolean; className?: string }) {
  return (
    <Keys className={className}>
      {seatsOf(family).map((s) => s.g === 2 && s.id && <li key={s.slot} className="flex items-center"><Dot side={s.slot} />{family.people[s.id].name.replace(/ \(.*/, '').split(' ').at(-1)}</li>)}
      {others && <li className="flex items-center"><Dot />{T('Other branches', 'Otras ramas', 'Другие ветви', 'Outros ramos', 'Andere Zweige')}</li>}
    </Keys>
  );
}

/** The way out of what opens at the side. It stays in the corner while the rest moves. */
export const Close = ({ onClick }: { onClick: () => void }) => <div className="sticky top-0 z-3 h-0"><Button variant="icon" aria-label={T('Close', 'Cerrar', 'Закрыть', 'Fechar', 'Schließen')} onClick={onClick} className="absolute -top-2 -right-2 bg-sheet">×</Button></div>;
