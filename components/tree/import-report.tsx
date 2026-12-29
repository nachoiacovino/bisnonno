'use client';

import type { ReactNode } from 'react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { plain, when } from '@/lib/plain.js';
import { count as n, lang, some, T } from '@/lib/say';
import type { Report } from '@/lib/types';
import { Small } from './bits';

function Fold<V>({ count, title, list = [], row }: { count?: number; title: string; list?: V[]; row: (x: V) => ReactNode }) {
  if (!count) return null;
  const left = count - list.length;
  return <Collapsible className="my-2.5"><CollapsibleTrigger className="py-1">{title}</CollapsibleTrigger><CollapsibleContent><ul className="max-h-36 list-disc overflow-y-auto pl-5">{list.map((x, i) => <li key={i}>{row(x)}</li>)}</ul>{left > 0 && <Small>{T(`And ${n(left)} more.`, `Y ${n(left)} más.`, `И ещё ${n(left)}.`)}</Small>}</CollapsibleContent></Collapsible>;
}

/** What an imported file has that somebody should look at. Nothing here changes the tree. */
export function ImportReport({ r }: { r: Report }) {
  const solid = r.solid ?? 0, paper = solid - (r.bare ?? 0), odd = r.oddCount ?? 0, doubt = r.doubtCount ?? 0, twin = r.twinCount ?? 0;
  const said = (x: { name: string; why: string }) => <><b className="font-semibold">{x.name}</b> {plain(x.why, lang)}</>;
  return (
    <>
      {/* A file of our own can bring links somebody had already proven. Those say so on each person. */}
      {solid > 0 && !r.proven && <Small className="mt-3">{!paper ? T('None of the links between parents and children names a document in your file. Nothing here is proven yet.', 'Ningún vínculo entre padres e hijos nombra un documento en tu archivo. Acá todavía no hay nada probado.', 'Ни у одной связи родителей и детей в файле не указан документ. Здесь пока ничего не доказано.')
        : T(`${n(paper)} of ${n(solid)} links between parents and children name a source in your file. Nobody has checked them here, so nothing counts as proven.`, `${n(paper)} de ${n(solid)} vínculos entre padres e hijos nombran una fuente en tu archivo. Acá nadie las revisó, así que nada cuenta como probado.`, `Связей родителей и детей, у которых в файле указан источник: ${n(paper)} из ${n(solid)}. Здесь их никто не проверял, поэтому доказанными они не считаются.`)}</Small>}
      <Fold count={odd} list={r.odd} row={said} title={T(`${n(odd)} ${odd === 1 ? 'link looks' : 'links look'} impossible, so ${odd === 1 ? 'it\'s' : 'they\'re'} out of the tree`, odd === 1 ? '1 vínculo parece imposible y queda fuera del árbol' : `${n(odd)} vínculos parecen imposibles y quedan fuera del árbol`, `Невозможных связей: ${n(odd)}. В древе их нет`)} />
      <Fold count={doubt} list={r.doubts} row={said} title={T(`${n(doubt)} ${doubt === 1 ? 'date doesn\'t' : 'dates don\'t'} fit`, doubt === 1 ? '1 fecha no cierra' : `${n(doubt)} fechas no cierran`, `${n(doubt)} ${some(doubt, 'дата не сходится', 'даты не сходятся', 'дат не сходится')}`)} />
      <Fold count={twin} list={r.twins} row={(x) => <><b className="font-semibold">{x.name}</b> {when(x.born, lang)}</>} title={T(`${n(twin)} ${twin === 1 ? 'person' : 'people'} may be in the file twice`, twin === 1 ? '1 persona puede estar dos veces en el archivo' : `${n(twin)} personas pueden estar dos veces en el archivo`, `Возможно, записаны дважды: ${n(twin)}`)} />
    </>
  );
}
