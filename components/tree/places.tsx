'use client';

import { type ReactNode, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { happened } from '@/lib/events.js';
import { known } from '@/lib/map.js';
import { when } from '@/lib/plain.js';
import { count, lang, some, T } from '@/lib/say';
import { together, yearOf } from '@/lib/time.js';
import type { Family, Happening, Person, Place } from '@/lib/types';
import { Close, Legend, Lines, Names, Partly, Small, Unsure, Zooms } from './bits';
import { Chart } from './chart';
import { useTree } from './context';
import type { Zoomable } from './fan';
import { albumOf, Cards, travelsOf } from './pictures';

/** Only a tree with coordinates has a map. */
export const hasMap = (f: Family) => Object.keys(f.places ?? {}).length > 0;
/** Somebody on the map who comes from none of the four grandparents. */
const others = (f: Family) => { const { here, side } = travelsOf(f); return [...here.values()].flat().some((x) => !side.has(x.person.id)); };
const many = (f: Family, p: Place) => new Set((travelsOf(f).here.get(p.id) ?? []).map((x) => x.person.id)).size;
/** Why a place is here: how many of the family were in it, and when. */
function reason(f: Family, p: Place) {
  const n = many(f, p), dates = (travelsOf(f).here.get(p.id) ?? []).map((x) => yearOf(x.event)).filter((x) => x !== null && x !== undefined) as number[], a = Math.min(...dates), b = Math.max(...dates);
  if (!n) return '';
  const span = !dates.length ? '' : a === b ? `, ${a}` : `, ${a}–${b}`;
  return T(`${count(n)} ${n === 1 ? 'person' : 'people'} of the family${span}`, `${count(n)} ${n === 1 ? 'persona' : 'personas'} de la familia${span}`, `${count(n)} ${some(n, 'человек', 'человека', 'человек')} из семьи${span}`, `${count(n)} ${n === 1 ? 'pessoa' : 'pessoas'} da família${span}`, `${count(n)} ${n === 1 ? 'Person' : 'Personen'} aus der Familie${span}`);
}
const ONLY_PHOTOS = () => T('As far as we know, nobody in the tree lived here. It\'s where some of the photos are from, often of people who only share a surname with us.', 'Que sepamos, nadie del árbol vivió acá. De acá son algunas fotos, muchas veces de gente que solo comparte un apellido con nosotros.', 'Насколько мы знаем, никто из древа здесь не жил. Отсюда некоторые снимки, часто людей, у которых с нами только общая фамилия.', 'Que saibamos, ninguém da árvore morou aqui. Algumas fotos são daqui, muitas vezes de gente que só tem o mesmo sobrenome que nós.', 'Soweit wir wissen, hat niemand aus dem Stammbaum hier gelebt. Von hier stammen einige Fotos, oft von Leuten, die nur denselben Nachnamen haben.');

/** The map itself. picked: a place, or nothing. */
export function MapStage({ picked, onPick }: { picked: string | null; onPick: (id: string) => void }) {
  const { family } = useTree(), at = useRef<Zoomable>(null);
  return (
    <>
      <Chart ref={at} family={family} picked={picked} onPick={onPick} />
      <Legend family={family} others={others(family)} className="absolute bottom-3 left-3 max-w-[calc(100%-15rem)] border border-ink bg-sheet px-2.5 py-1 text-ink phone:hidden" />
      <Zooms of={at} whole={T('Whole map', 'Mapa entero', 'Вся карта', 'Mapa inteiro', 'Ganze Karte')} />
    </>
  );
}

/** Every place, with the ones most of the family passed through first. */
export function PlaceList({ onPick }: { onPick: (id: string) => void }) {
  const { family } = useTree(), ours = known(family as never, travelsOf(family).here as never) as Place[], rest = Object.values(family.places ?? {}).filter((p) => !ours.includes(p));
  const row = (p: Place) => <li key={p.id} className="border-t"><Button variant="name" className="min-h-11 w-full py-2" onClick={() => onPick(p.id)}>{p.name}<span className="block text-[0.9rem] text-soft">{reason(family, p)}</span></Button></li>;
  return (
    <>
      <h2 className="text-[1.9rem]">{T('Places', 'Lugares', 'Места', 'Lugares', 'Orte')}</h2>
      <Small className="mt-1.5">{T('Each pin is a place where somebody in the tree was born, married, lived or died. Press one to see who. Lines show who moved where. Dashed ones aren\'t certain.', 'Cada punto es un lugar donde alguien del árbol nació, se casó, vivió o murió. Tocá uno para ver quién. Las líneas muestran quién se mudó y a dónde. Las cortadas no son seguras.', 'Каждая точка: место, где кто-то из древа родился, женился, жил или умер. Нажмите, чтобы узнать кто. Линии показывают переезды. Пунктир: ещё не точно.', 'Cada ponto é um lugar onde alguém da árvore nasceu, se casou, morou ou morreu. Toque em um para ver quem. As linhas mostram quem se mudou e para onde. As tracejadas não são certas.', 'Jeder Punkt ist ein Ort, an dem jemand aus dem Stammbaum geboren wurde, geheiratet hat, gelebt hat oder gestorben ist. Tippe einen an, um zu sehen, wer. Linien zeigen, wer wohin gezogen ist. Gestrichelte sind nicht sicher.')}</Small>
      <Legend family={family} others={others(family)} className="mt-2.5 wide:hidden" />
      <ul className="mt-3">{ours.toSorted((a, b) => many(family, b) - many(family, a)).map(row)}</ul>
      {rest.length > 0 && <><h3 className="mt-6 text-[1.3rem]">{T('Only in the photos', 'Solo en las fotos', 'Только на снимках', 'Só nas fotos', 'Nur auf den Fotos')}</h3><Small className="mt-1.5">{ONLY_PHOTOS()}</Small><ul className="mt-3">{rest.map(row)}</ul></>}
    </>
  );
}

/** One place: who was there, what happened and its photos. */
export function PlacePanel({ id, close, children }: { id: string; close: () => void; children?: ReactNode }) {
  const { family, see } = useTree(), p = family.places?.[id];
  if (!p) return null;
  const all = together(family as never, (travelsOf(family).here.get(id) ?? []) as never) as { people: Person[]; event: Happening }[], shots = albumOf(family).filter((x) => x.at === id);
  return (
    <>
      <Close onClick={close} />
      <h2 className="pr-10 text-[1.9rem]">{p.name}</h2>
      {all.length > 0 ? <p className="mt-1.5 font-heading text-[1.15rem] text-soft italic">{reason(family, p)}</p> : !p.notes && <p className="mt-2">{ONLY_PHOTOS()}</p>}
      {p.notes && <Lines className="mt-2">{p.notes}</Lines>}
      {all.length > 0 && (
        <>
          <h3 className="mt-6 mb-2 text-[1.3rem]">{T('What happened here', 'Qué pasó acá', 'Что здесь было', 'O que aconteceu aqui', 'Was hier geschah')}</h3>
          <Partly list={all} first={60}>{(part) => <ul>{part.map(({ people, event: e }, i) => <li key={i} className="border-t py-2"><b className="font-semibold">{when(e.date, lang)}</b> {happened(e, lang)}<Unsure sure={e.sure} /><br /><Names people={people} see={see} />{e.text && <Lines className="mt-0.5 text-[0.9rem] text-soft">{e.text}</Lines>}</li>)}</ul>}</Partly>
        </>
      )}
      {shots.length > 0 && <><h3 className="mt-6 text-[1.3rem]">{T('Photos', 'Fotos', 'Фото', 'Fotos', 'Fotos')}</h3><Cards list={shots} /></>}
      {children}
    </>
  );
}
