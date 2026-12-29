'use client';

// The same person, twice in the tree: who they may be, both side by side, and making them one. The app and the shared tree each say how it's saved.
import { type ReactNode, useId, useState } from 'react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Table, TableBody, TableCell, TableHead, TableRow } from '@/components/ui/table';
import { word } from '@/lib/events.js';
import { partners } from '@/lib/kin.js';
import { doubles } from '@/lib/merge.js';
import { when } from '@/lib/plain.js';
import { count, lang, some, T } from '@/lib/say';
import { once } from '@/lib/store';
import type { Family, Happening, Person } from '@/lib/types';
import { openWindow } from '@/lib/windows';
import { Finder, Partly, Small, span } from './bits';
import { useTree } from './context';

/** How two people become one here. Each fails with something to show. */
export interface Joiner {
  /** Gives back how to undo it, when it can be undone. */
  merge: (keep: string, drop: string) => Promise<(() => Promise<void>) | undefined>;
  apart: (a: string, b: string) => Promise<void>;
  say: (e: unknown) => string;
}
interface Pair { a: string; b: string; why: 'birth' | 'partner' }
export const doublesOf = once((f: Family) => doubles(f as never, 2000) as Pair[]);

/** How much is known about somebody, to offer the fuller one first. */
const weight = (f: Family, p: Person) => (p.sources?.length ?? 0) + (p.life?.length ?? 0) + [p.birth?.date, p.birth?.place, p.death?.date, p.death?.place, p.notes, p.photo].filter(Boolean).length + f.links.filter((l) => l.child === p.id || l.parent === p.id).length;
const at = (e?: Happening) => [when(e?.date, lang), e?.place].filter(Boolean).join(', ');

/** Everybody who may be there twice. Nothing is decided here: it opens both, side by side. */
export function Doubles({ how, className }: { how: Joiner; className?: string }) {
  const { family } = useTree(), list = doublesOf(family), n = list.length;
  if (!n) return null;
  return (
    <section className={className}>
      <h3 className="text-[1.3rem]">{T(n === 1 ? '1 person may be here twice' : `${count(n)} people may be here twice`, n === 1 ? '1 persona puede estar dos veces' : `${count(n)} personas pueden estar dos veces`, `${count(n)} ${some(n, 'человек, возможно, записан', 'человека, возможно, записаны', 'человек, возможно, записаны')} дважды`, n === 1 ? '1 pessoa pode estar aqui duas vezes' : `${count(n)} pessoas podem estar aqui duas vezes`, n === 1 ? '1 Person ist vielleicht doppelt' : `${count(n)} Personen sind vielleicht doppelt`)}</h3>
      <Small className="mt-1.5 mb-2">{T('Look at both and say if they are the same person. Nothing changes until you do.', 'Mirá a las dos y decí si son la misma persona. No cambia nada hasta que lo digas.', 'Сравните обоих и скажите, один ли это человек. До этого ничего не изменится.', 'Olhe as duas e diga se são a mesma pessoa. Nada muda até você dizer.', 'Sieh dir beide an und sag, ob es dieselbe Person ist. Vorher ändert sich nichts.')}</Small>
      <Partly list={list} first={20} more={50}>{(part) => (
        <ul>{part.map(({ a, b, why }) => (
          <li key={`${a} ${b}`} className="border-t">
            <Button variant="bare" onClick={() => openWindow((close) => <Compare a={a} b={b} how={how} close={close} />)} className="group flex min-h-12 w-full items-center gap-2.5 py-1.5">
              <span className="flex-1"><b className="font-medium group-hover:text-stamp">{family.people[a].name}</b> <span className="text-[0.92rem] text-soft">{[family.people[a], family.people[b]].map((p) => span(p)).filter(Boolean).join(' · ')}</span><span className="block text-[0.86rem] text-soft">{why === 'birth' ? T('The same name and year of birth', 'El mismo nombre y año de nacimiento', 'Совпадают имя и год рождения', 'O mesmo nome e ano de nascimento', 'Derselbe Name und dasselbe Geburtsjahr') : T('The same name, and a partner with the same name', 'El mismo nombre, y una pareja con el mismo nombre', 'Совпадают имя и имя супруга', 'O mesmo nome, e um par com o mesmo nome', 'Derselbe Name, und ein Partner mit demselben Namen')}</span></span>
              <span aria-hidden="true" className="text-[1.35rem] leading-none text-soft">›</span>
            </Button>
          </li>
        ))}</ul>
      )}</Partly>
    </section>
  );
}

/** From somebody's page, when the tree didn't notice: first who else they are. */
export function MergeWith({ p, how }: { p: Person; how: Joiner }) {
  return <Button variant="plain" onClick={() => openWindow((close) => <Choose p={p} how={how} close={close} />)}>{T('They\'re in the tree twice', 'Está dos veces en el árbol', 'Записан в древе дважды', 'Está duas vezes na árvore', 'Steht zweimal im Stammbaum')}</Button>;
}
function Choose({ p, how, close }: { p: Person; how: Joiner; close: () => void }) {
  const { family } = useTree();
  return (
    <>
      <DialogTitle>{T('Who else are they?', '¿Quién más es?', 'Кто это ещё?', 'Quem mais é?', 'Wer ist es noch?')}</DialogTitle>
      <p className="mt-3 mb-3">{T(`Look for the other entry for ${p.name}. You'll see both before anything changes.`, `Buscá la otra ficha de ${p.name}. Vas a ver las dos antes de que cambie algo.`, `Найдите вторую запись: ${p.name}. Прежде чем что-то изменится, вы увидите обе.`, `Procure a outra ficha de ${p.name}. Você vai ver as duas antes de qualquer mudança.`, `Such den anderen Eintrag für ${p.name}. Du siehst beide, bevor sich etwas ändert.`)}</p>
      <Finder family={family} onPick={(id) => { if (id === p.id) return; close(); openWindow((shut) => <Compare a={p.id} b={id} how={how} close={shut} />); }} />
      <DialogFooter><Button variant="plain" onClick={close}>{T('Not now', 'Ahora no', 'Не сейчас', 'Agora não', 'Nicht jetzt')}</Button></DialogFooter>
    </>
  );
}

/** Both, line by line. What they don't agree on stands out, because that's what decides it. */
function Compare({ a, b, how, close }: { a: string; b: string; how: Joiner; close: () => void }) {
  const { family } = useTree(), which = useId(), [people] = useState(() => [family.people[a], family.people[b]] as const), [keep, setKeep] = useState(() => (weight(family, people[1]) > weight(family, people[0]) ? 1 : 0)), [busy, setBusy] = useState(false), [error, setError] = useState(''), [done, setDone] = useState<{ undo?: () => Promise<void> }>();
  const [rows] = useState(() => {
    const names = (ids: string[]) => ids.map((id) => family.people[id]?.name).filter(Boolean).join(', '), solid = family.links.filter((l) => l.grade !== 'lead'), say = (k: string) => word(k, lang) ?? '';
    const all: [string, (p: Person) => string][] = [
      [T('Name', 'Nombre', 'Имя', 'Nome', 'Name'), (p) => p.name],
      [T('Born', 'Nació', 'Рождение', 'Nascimento', 'Geboren'), (p) => (p.living ? '' : at(p.birth))], [T('Died', 'Murió', 'Смерть', 'Morte', 'Gestorben'), (p) => at(p.death)],
      [say('parents'), (p) => names(solid.filter((l) => l.child === p.id).map((l) => l.parent))],
      [say('partner'), (p) => names([...(partners(family as never, p.id) as unknown as Map<string, boolean>).keys()])],
      [say('children'), (p) => names(solid.filter((l) => l.parent === p.id).map((l) => l.child))],
      [T('Sources', 'Fuentes', 'Источники', 'Fontes', 'Quellen'), (p) => String(p.sources?.length || '')],
    ];
    return all.map(([label, f]) => [label, f(people[0]), f(people[1])] as const).filter(([, x, y]) => x || y);
  });
  const work = async (f: () => Promise<void>) => { setBusy(true); setError(''); try { await f(); } catch (e) { setError(how.say(e)); } setBusy(false); };
  if (done) return (
    <>
      <DialogTitle>{T('Now they\'re one', 'Ahora es una sola', 'Теперь это одна запись', 'Agora é uma só', 'Jetzt ist es ein Eintrag')}</DialogTitle>
      <p className="mt-3">{T(`Everything both had is in ${people[keep].name}. If a date didn't agree, you'll find it there as another birth or death.`, `Todo lo que tenían las dos está en ${people[keep].name}. Si una fecha no coincidía, la vas a ver ahí como otro nacimiento u otra muerte.`, `Всё, что было в обеих записях, теперь здесь: ${people[keep].name}. Если даты не совпали, вторая записана как другое рождение или другая смерть.`, `Tudo o que as duas tinham está em ${people[keep].name}. Se uma data não batia, você a encontra ali como outro nascimento ou outra morte.`, `Alles aus beiden Einträgen steht jetzt bei ${people[keep].name}. Wenn ein Datum nicht übereinstimmte, findest du es dort als andere Geburt oder anderen Tod.`)}</p>
      <Small role="alert" className="mt-2">{error}</Small>
      <DialogFooter>{done.undo && <Button variant="plain" disabled={busy} onClick={() => void work(async () => { await done.undo?.(); close(); })}>{T('Undo', 'Deshacer', 'Отменить', 'Desfazer', 'Rückgängig')}</Button>}<Button onClick={close}>{T('Done', 'Listo', 'Готово', 'Pronto', 'Fertig')}</Button></DialogFooter>
    </>
  );
  const [first, second] = people, other = people[1 - keep], cell = (x: string, y: string): ReactNode => <span className={cn(!x && 'text-soft', x && y && x !== y && 'font-semibold')}>{x || '—'}</span>;
  return (
    <>
      <DialogTitle>{T('Is this the same person?', '¿Es la misma persona?', 'Это один и тот же человек?', 'É a mesma pessoa?', 'Ist das dieselbe Person?')}</DialogTitle>
      <Small className="mt-1.5">{T('A name isn\'t enough. Look for something else that agrees, such as the partner, the parents or the town.', 'El nombre no alcanza. Fijate si coincide algo más, como la pareja, los padres o el pueblo.', 'Одного имени мало. Должно совпасть что-то ещё: супруг, родители или место.', 'O nome não basta. Veja se algo mais coincide, como o par, os pais ou a cidade.', 'Ein Name reicht nicht. Such nach etwas anderem, das passt, etwa Partner, Eltern oder Ort.')}</Small>
      <Table className="mt-4 table-fixed text-[0.95rem]">
        <colgroup><col className="w-[5.6rem]" /><col /><col /></colgroup>
        <TableBody>{rows.map(([label, x, y]) => <TableRow key={label}><TableHead scope="row">{label}</TableHead><TableCell>{cell(x, y)}</TableCell><TableCell>{cell(y, x)}</TableCell></TableRow>)}</TableBody>
      </Table>
      <div className="mt-4">
        <p id={which} className="font-semibold">{T('If they are one, which name and dates go first?', 'Si es una sola, ¿qué nombre y fechas van primero?', 'Если это один человек, чьё имя и даты главные?', 'Se for uma só, qual nome e quais datas vêm primeiro?', 'Wenn es eine Person ist: Welcher Name und welche Daten gelten zuerst?')}</p>
        <RadioGroup aria-labelledby={which} value={String(keep)} onValueChange={(to) => setKeep(Number(to))} className="mt-1.5 flex flex-wrap gap-x-6 gap-y-1.5">{[first, second].map((p, i) => <Label key={p.id} className="flex min-h-8 items-center gap-2 font-normal"><RadioGroupItem value={String(i)} />{first.name === second.name ? (i ? T('The one on the right', 'La de la derecha', 'Правая запись', 'A da direita', 'Rechts') : T('The one on the left', 'La de la izquierda', 'Левая запись', 'A da esquerda', 'Links')) : p.name}</Label>)}</RadioGroup>
      </div>
      {!!first.living !== !!second.living && <Small className="mt-3">{T('Only one of them is marked as having died. Together they count as somebody who has died.', 'Solo una figura como fallecida. Juntas cuentan como alguien que murió.', 'Умершим отмечен только один из них. Вместе они считаются умершим.', 'Só uma consta como falecida. Juntas, contam como alguém que morreu.', 'Nur einer der Einträge ist als verstorben markiert. Zusammen gelten sie als verstorben.')}</Small>}
      <Small role="alert" className="mt-3 text-stamp">{error}</Small>
      <DialogFooter>
        <Button variant="plain" disabled={busy} onClick={() => void work(async () => { await how.apart(a, b); close(); })}>{T('They\'re two people', 'Son dos personas', 'Это разные люди', 'São duas pessoas', 'Es sind zwei Personen')}</Button>
        <Button disabled={busy} onClick={() => void work(async () => { const undo = await how.merge(people[keep].id, other.id); setDone({ undo }); })}>{T('They\'re the same person', 'Es la misma persona', 'Это один человек', 'É a mesma pessoa', 'Es ist dieselbe Person')}</Button>
      </DialogFooter>
    </>
  );
}
