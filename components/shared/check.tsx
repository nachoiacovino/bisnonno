'use client';

// What to look at in a file somebody brought: which steps of their line have nothing behind them, closest first, and what can't be right. lib/check.js finds it.
import type { ReactNode } from 'react';
import { Names, Partly, Small, span } from '@/components/tree';
import { useTree } from '@/components/tree/context';
import { Doubles } from '@/components/tree/doubles';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { check } from '@/lib/check.js';
import { plain, reason } from '@/lib/plain.js';
import { count as n, lang, some, T } from '@/lib/say';
import { once, useStore } from '@/lib/store';
import type { Family } from '@/lib/types';
import * as tree from './state';

interface Step { child: string; parents: string[]; g: number; on: 'link' | 'person' | 'tree' | 'nothing'; above: number }
interface Found { line: Step[]; impossible: { child: string; parent: string; why: string }[]; others: { child: string; parents: string[] }[]; dates: { id: string; why: string }[] }
const checked = once((f: Family) => check(f as never) as unknown as Found);

/** Somebody, and what there is to say about them. */
function Row({ id, children }: { id: string; children: ReactNode }) {
  const { family, see } = useTree(), p = family.people[id];
  return <li className="border-t py-2.5"><Button variant="bare" onClick={() => see(id)} className="group min-h-8"><b className="font-medium group-hover:text-stamp">{p.name}</b> <span className="text-[0.92rem] text-soft">{span(p)}</span></Button><div className="text-[0.95rem] text-soft">{children}</div></li>;
}
function Part({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return <section className="mt-10"><h2 className="text-[1.9rem]">{title}</h2>{text && <Small className="mt-1.5">{text}</Small>}<div className="mt-3">{children}</div></section>;
}

export function Check() {
  const { family, see } = useTree(), mine = useStore(tree.store, tree.canChange), { line, impossible, others, dates } = checked(family), start = family.root ? family.people[family.root] : null;
  const weak = line.filter((x) => x.on === 'nothing' || x.on === 'tree'), about = line.filter((x) => x.on === 'person'), good = line.length - weak.length - about.length;
  const people = (ids: string[]) => <Names people={ids.map((id) => family.people[id])} see={see} and />;
  const steps = (list: Step[]) => (
    <Partly list={list} first={40}>{(part) => (
      <ul>{part.map((x) => {
        const how = x.g > 0 && tree.kinOf(family.people[x.child]);
        return (
          <Row key={x.child} id={x.child}>
            {how && <p className="font-heading text-[1.05rem] italic">{how}</p>}
            <p>{T('Parents in the file:', 'Padres en el archivo:', 'Родители в файле:', 'Pais no arquivo:', 'Eltern in der Datei:')} {people(x.parents)}</p>
            {x.on === 'tree' && <p>{T('The only source is somebody else\'s tree.', 'La única fuente es el árbol de otra persona.', 'Единственный источник: чужое древо.', 'A única fonte é a árvore de outra pessoa.', 'Die einzige Quelle ist der Stammbaum von jemand anderem.')}</p>}
            {x.above > x.parents.length && <p>{T(`${n(x.above)} ancestors depend on this step.`, `De este paso dependen ${n(x.above)} antepasados.`, `От этого шага зависят предки: ${n(x.above)}.`, `${n(x.above)} antepassados dependem deste passo.`, `${n(x.above)} Vorfahren hängen an diesem Schritt.`)}</p>}
          </Row>
        );
      })}</ul>
    )}</Partly>
  );
  return (
    <>
      <h2 className="text-[1.9rem]">{T('Your line, step by step', 'Tu línea, paso a paso', 'Ваша линия, шаг за шагом', 'Sua linha, passo a passo', 'Deine Linie, Schritt für Schritt')}</h2>
      {line.length === 0 ? <p className="mt-3">{start ? T(`${start.name} has no parents in this file. Find somebody in "Relatives" and start the tree from them.`, `${start.name} no tiene padres en este archivo. Buscá a alguien en "Parientes" y empezá el árbol desde ahí.`, `В этом файле нет родителей: ${start.name}. Найдите кого-нибудь в разделе «Родня» и начните древо оттуда.`, `${start.name} não tem pais neste arquivo. Procure alguém em "Parentes" e comece a árvore por ali.`, `${start.name} hat in dieser Datei keine Eltern. Such jemanden unter „Verwandte“ und beginne den Stammbaum dort.`) : null}</p> : (
        <>
          <p className="mt-3">{T(`Each step is somebody and their parents. Of ${n(line.length)}, starting from ${start?.name}:`, `Cada paso es alguien y sus padres. De ${n(line.length)}, empezando por ${start?.name}:`, `Каждый шаг: человек и его родители. Всего ${n(line.length)}, начало: ${start?.name}.`, `Cada passo é alguém e seus pais. De ${n(line.length)}, começando por ${start?.name}:`, `Jeder Schritt ist eine Person mit ihren Eltern. Von ${n(line.length)}, ausgehend von ${start?.name}:`)}</p>
          <ul className="mt-2 list-disc pl-5">
            <li>{T(`${n(good)} with a source for the parents`, `${n(good)} con una fuente para los padres`, `с источником о родителях: ${n(good)}`, `${n(good)} com uma fonte para os pais`, `${n(good)} mit einer Quelle für die Eltern`)}</li>
            <li>{T(`${n(about.length)} with a source only for the child`, `${n(about.length)} con una fuente solo para el hijo o la hija`, `с источником только о ребёнке: ${n(about.length)}`, `${n(about.length)} com uma fonte só para o filho ou a filha`, `${n(about.length)} mit einer Quelle nur für das Kind`)}</li>
            <li>{T(`${n(weak.length)} with nothing, or only another tree`, `${n(weak.length)} sin nada, o solo con otro árbol`, `без источника или только с чужим древом: ${n(weak.length)}`, `${n(weak.length)} sem nada, ou só com outra árvore`, `${n(weak.length)} ohne alles oder nur mit einem anderen Stammbaum`)}</li>
          </ul>
          <Small className="mt-3">{T('We only see what the file says. A source still has to be opened and read, to know if it names the parents.', 'Solo vemos lo que dice el archivo. Igual hay que abrir cada fuente y leerla, para saber si nombra a los padres.', 'Мы видим только то, что записано в файле. Источник всё равно нужно открыть и прочитать, чтобы узнать, названы ли в нём родители.', 'Só vemos o que o arquivo diz. Ainda é preciso abrir e ler cada fonte, para saber se ela cita os pais.', 'Wir sehen nur, was in der Datei steht. Jede Quelle muss trotzdem geöffnet und gelesen werden, um zu wissen, ob sie die Eltern nennt.')}</Small>
          {weak.length > 0 && <Part title={T('Start with these', 'Empezá por estos', 'Начните с этих', 'Comece por estes', 'Fang mit diesen an')} text={T('Closest first. If a parent is the wrong person, all of their ancestors belong to another family.', 'Primero, los más cercanos. Si un padre o una madre es la persona equivocada, todos sus antepasados son de otra familia.', 'Сначала самые близкие. Если родитель указан неверно, все его предки из другой семьи.', 'Primeiro, os mais próximos. Se um pai ou uma mãe for a pessoa errada, todos os seus antepassados são de outra família.', 'Die nächsten zuerst. Ist ein Elternteil die falsche Person, gehören alle seine Vorfahren zu einer anderen Familie.')}>{steps(weak)}</Part>}
          {about.length > 0 && <Collapsible className="mt-8 border-t py-2.5"><CollapsibleTrigger>{T(`See if the source names the parents: ${n(about.length)}`, `Mirá si la fuente nombra a los padres: ${n(about.length)}`, `Проверьте, названы ли в источнике родители: ${n(about.length)}`, `Veja se a fonte cita os pais: ${n(about.length)}`, `Prüfe, ob die Quelle die Eltern nennt: ${n(about.length)}`)}</CollapsibleTrigger><CollapsibleContent>{steps(about)}</CollapsibleContent></Collapsible>}
        </>
      )}
      {impossible.length > 0 && <Part title={T('Parents that can\'t be', 'Padres que no pueden ser', 'Невозможные родители', 'Pais que não podem ser', 'Eltern, die es nicht sein können')} text={T('We left these out of the tree. Either a date or a person is wrong.', 'Los dejamos fuera del árbol. Está mal una fecha o una persona.', 'В древе их нет. Неверна дата или указан не тот человек.', 'Ficaram fora da árvore. Há uma data ou uma pessoa errada.', 'Sie sind nicht im Stammbaum. Entweder ein Datum oder eine Person stimmt nicht.')}><Partly list={impossible} first={40}>{(part) => <ul>{part.map((x) => <Row key={`${x.child} ${x.parent}`} id={x.child}><p>{T('Parent in the file:', 'Padre o madre en el archivo:', 'Родитель в файле:', 'Pai ou mãe no arquivo:', 'Elternteil in der Datei:')} {people([x.parent])}</p><p>{reason(x.why, lang)}</p></Row>)}</ul>}</Partly></Part>}
      {others.length > 0 && <Part title={T('More than two parents', 'Más de dos padres', 'Больше двух родителей', 'Mais de dois pais', 'Mehr als zwei Eltern')} text={T('The file has more than one father or mother for them. The tree shows the first ones.', 'El archivo les pone más de un padre o una madre. El árbol muestra los primeros.', 'В файле у них больше одного отца или матери. В древе показаны первые.', 'O arquivo traz mais de um pai ou mãe para eles. A árvore mostra os primeiros.', 'Die Datei nennt mehr als einen Vater oder eine Mutter. Der Stammbaum zeigt die ersten.')}><Partly list={others} first={40}>{(part) => <ul>{part.map((x) => <Row key={x.child} id={x.child}><p>{people(x.parents)}</p></Row>)}</ul>}</Partly></Part>}
      {dates.length > 0 && <Part title={T(`${n(dates.length)} ${dates.length === 1 ? 'date doesn\'t' : 'dates don\'t'} fit`, dates.length === 1 ? '1 fecha no cierra' : `${n(dates.length)} fechas no cierran`, `${n(dates.length)} ${some(dates.length, 'дата не сходится', 'даты не сходятся', 'дат не сходится')}`, dates.length === 1 ? '1 data não bate' : `${n(dates.length)} datas não batem`, dates.length === 1 ? '1 Datum passt nicht' : `${n(dates.length)} Daten passen nicht`)}><Partly list={dates} first={40}>{(part) => <ul>{part.map((x) => <Row key={`${x.id} ${x.why}`} id={x.id}><p>{plain(x.why, lang)}</p></Row>)}</ul>}</Partly></Part>}
      {impossible.length + others.length + dates.length === 0 && <p className="mt-10">{T('No date is impossible, and nobody has more than two parents.', 'No hay fechas imposibles, y nadie tiene más de dos padres.', 'Невозможных дат нет, и ни у кого нет больше двух родителей.', 'Nenhuma data é impossível, e ninguém tem mais de dois pais.', 'Kein Datum ist unmöglich, und niemand hat mehr als zwei Eltern.')}</p>}
      {mine && <Doubles how={tree.joiner} className="mt-10" />}
    </>
  );
}
