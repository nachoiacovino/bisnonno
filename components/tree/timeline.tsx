'use client';

import { type ReactNode, useState } from 'react';
import { cn } from 'cn';
import { happened } from '@/lib/events.js';
import { when } from '@/lib/plain.js';
import { lang, T } from '@/lib/say';
import { once } from '@/lib/store';
import { timeline, yearOf } from '@/lib/time.js';
import type { Family, Happening, Person } from '@/lib/types';
import { yearText } from '@/lib/years.js';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Dot, Names, Partly, seatsOf, Unsure } from './bits';
import { useTree } from './context';
import { travelsOf } from './pictures';

type Row = { people: Person[]; event: Happening };
const everybodyIn = once((f: Family) => timeline(f as never) as Row[]);
const lineIn = once((f: Family) => timeline(f as never, new Set(seatsOf(f).map((s) => s.id).filter(Boolean)) as never) as Row[]);
/** Only a tree with dates has a timeline. */
export const dated = once((f: Family) => Object.values(f.people).some((p) => !p.living && [p.birth, p.death, ...(p.life ?? [])].some((e) => yearOf(e) !== null)));

const label = (c: number) => (c < 0 ? T(`${-c} BC and after`, `${-c} a. C. y después`, `${-c} до н. э. и позже`, `${-c} a.C. e depois`, `${-c} v. Chr. und danach`) : T(`${c}s`, `Años ${c}`, `${c}-е годы`, `Anos ${c}`, `${c}er`));

/** Everything with a date, in order. It starts with the direct line: with everybody it's a lot. how: what somebody is to whoever is looking. */
export function Timeline({ how }: { how?: (p: Person) => ReactNode }) {
  const { family, see } = useTree(), [everybody, setEverybody] = useState(false), all = everybody ? everybodyIn(family) : lineIn(family), { side } = travelsOf(family);
  const centuries = Map.groupBy(all, (x) => Math.floor((yearOf(x.event) ?? 0) / 100) * 100);
  return (
    <>
      <ToggleGroup aria-label={T('Timeline', 'Tiempo', 'Время', 'Linha do tempo', 'Zeitleiste')} deselectable={false} value={[everybody ? 'all' : 'line']} onValueChange={([to]) => setEverybody(to === 'all')}><ToggleGroupItem value="line">{T('Ancestors', 'Antepasados', 'Предки', 'Antepassados', 'Vorfahren')}</ToggleGroupItem><ToggleGroupItem value="all">{T('Everybody', 'Todos', 'Все', 'Todos', 'Alle')}</ToggleGroupItem></ToggleGroup>
      {!all.length && <p className="mt-4">{T('Nobody has a date yet.', 'Todavía nadie tiene fecha.', 'Дат пока нет.', 'Ninguém tem data ainda.', 'Noch hat niemand ein Datum.')}</p>}
      {centuries.size > 1 && <p className="mt-3.5 flex flex-wrap gap-x-4 gap-y-0.5">{[...centuries.keys()].map((c) => <Button key={c} variant="plain" onClick={() => document.getElementById(`c${c}`)?.scrollIntoView({ behavior: 'smooth' })}>{label(c)}</Button>)}</p>}
      {[...centuries].map(([c, list]) => (
        <section key={`${everybody} ${c}`} id={`c${c}`} className="mt-9">
          <h2 className="mb-1 text-[1.9rem]">{label(c)}</h2>
          <Partly list={list}>{(part) => (
            <ul>
              {part.map(({ people, event: e }, i) => {
                const again = i > 0 && yearOf(part[i - 1].event) === yearOf(e), hue = side.get(people[0].id), what = people.length === 1 && how?.(people[0]);
                return (
                  <li key={i} className="grid grid-cols-[3.6rem_minmax(0,1fr)] border-t py-2.5">
                    <b className={cn('font-heading text-xl leading-snug font-normal', again && 'invisible')}>{yearText(e.date)}</b>
                    <div>
                      {hue !== undefined && <Dot side={hue} />}<Names people={people} see={see} and className="font-medium no-underline" />
                      <span className="block text-[0.9rem] text-soft">{[happened(e, lang), (e.date?.length ?? 0) > 4 && when(e.date, lang), e.place?.split(',')[0]].filter(Boolean).join(' · ')}</span>
                      <Unsure sure={e.sure} />{what && <span className="block font-heading text-[1.05rem] text-soft italic">{what}</span>}
                      {e.text && <span className="block text-[0.9rem] whitespace-pre-line text-soft">{e.text}</span>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}</Partly>
        </section>
      ))}
    </>
  );
}

/** What the family tells and what has a date, in one tab. With only one of the two there's nothing to choose. stories: null when there are none. */
export function Telling({ stories, how }: { stories: ReactNode; how?: (p: Person) => ReactNode }) {
  const { family } = useTree(), [time, setTime] = useState(false), names = tellingNames();
  if (!stories || !dated(family)) return stories || <Timeline how={how} />;
  return (
    <>
      <ToggleGroup aria-label={names.stories} deselectable={false} value={[time ? 'time' : 'stories']} onValueChange={([to]) => setTime(to === 'time')} className="mb-7"><ToggleGroupItem value="stories" data-press="stories">{names.stories}</ToggleGroupItem><ToggleGroupItem value="time" data-press="timeline">{names.time}</ToggleGroupItem></ToggleGroup>
      <div>{time ? <Timeline how={how} /> : stories}</div>
    </>
  );
}
/** What the tab is called: by what is in it. */
export const tellingNames = () => ({ stories: T('Stories', 'Historias', 'Истории', 'Histórias', 'Geschichten'), time: T('Timeline', 'Tiempo', 'Время', 'Linha do tempo', 'Zeitleiste') });
