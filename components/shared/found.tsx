'use client';

import { useState } from 'react';
import { Finder } from '@/components/tree/bits';
import { ImportReport } from '@/components/tree/import-report';
import { TakeOut } from '@/components/tree/take-out';
import { Button } from '@/components/ui/button';
import { DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { count, some, T } from '@/lib/say';
import type { Report } from '@/lib/types';
import * as tree from './state';

/** A file has arrived: how many people, who it starts from and what somebody should look at. brief: the page behind it says that last part, and better. */
export function Found({ r, brief = false, close }: { r: Report; brief?: boolean; close: () => void }) {
  const [family] = useState(() => tree.familyOf(tree.store.get()));
  return (
    <>
      <DialogTitle>{T(`${count(r.people)} people`, `${count(r.people)} personas`, `${count(r.people)} ${some(r.people, 'человек', 'человека', 'человек')}`, `${count(r.people)} pessoas`, `${count(r.people)} Personen`)}</DialogTitle>
      <p className="mt-3"><b className="font-semibold">{T('Who does the tree start from?', '¿Desde quién empieza el árbol?', 'С кого начать древо?', 'De quem parte a árvore?', 'Bei wem beginnt der Stammbaum?')}</b><br /><span className="text-[0.92rem] text-soft">{T('Usually you. The tree shows their ancestors.', 'Casi siempre, vos. El árbol muestra a sus antepasados.', 'Обычно с вас. Древо показывает предков.', 'Quase sempre, de você. A árvore mostra os antepassados dessa pessoa.', 'Meistens bei dir. Der Stammbaum zeigt die Vorfahren dieser Person.')}</span></p>
      {family?.root && <Finder family={family} className="mt-2 mb-5" value={family.people[family.root].name} onPick={tree.begin} />}
      {!brief && <ImportReport r={r} />}
      <DialogFooter><Button onClick={close}>{T('Start here', 'Empezar acá', 'Начать отсюда', 'Começar aqui', 'Hier beginnen')}</Button></DialogFooter>
    </>
  );
}
/** The tree that is open, on paper or as a table. */
export function TakeOutThis({ first, close }: { first: 'print' | 'sheet'; close: () => void }) {
  const [{ family, title }] = useState(() => { const s = tree.store.get(); return { family: tree.familyOf(s), title: s.title }; });
  return family && <TakeOut family={family} title={title} first={first} close={close} />;
}
export const Problem = ({ text, close }: { text: string; close: () => void }) => <><p role="alert" className="pr-10">{text}</p><DialogFooter><Button onClick={close}>{T('Close', 'Cerrar', 'Закрыть', 'Fechar', 'Schließen')}</Button></DialogFooter></>;
