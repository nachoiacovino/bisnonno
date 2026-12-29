'use client';

// The tree out of the page: on paper, as a PDF, or as a table. All of it is made in the browser.
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Input, NativeSelect } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useExternalSync } from '@/hooks/use-external-sync';
import { counted, saveAs } from '@/lib/browser';
import { deep, lay, type Size } from '@/lib/paper';
import { count, lang, T } from '@/lib/say';
import type { Family } from '@/lib/types';
import { Small } from './bits';

const SIZES = (): [Size, string][] => [['A4', 'A4'], ['A3', 'A3'], ['A2', T('A2, for a print shop', 'A2, para una imprenta', 'A2, для типографии', 'A2, para uma gráfica', 'A2, für eine Druckerei')], ['A1', T('A1, a poster', 'A1, un póster', 'A1, плакат', 'A1, um pôster', 'A1, ein Poster')], ['Letter', T('Letter', 'Carta', 'Letter', 'Carta', 'Letter')], ['Tabloid', T('Tabloid (11 × 17 in)', 'Tabloide (11 × 17 in)', 'Tabloid (11 × 17 дюймов)', 'Tabloide (11 × 17 pol.)', 'Tabloid (11 × 17 Zoll)')]];
/** The paper they use at home, by the language of their browser. */
const usual = (): Size => (/-(US|CA|MX)$/i.test(navigator.language) ? 'Letter' : 'A4');

function Paper({ family, title }: { family: Family; title: string }) {
  const id = useId(), [most] = useState(() => deep(family)), total = Object.keys(family.people).length;
  const [name, setName] = useState(title), [size, setSize] = useState(usual), [rings, setRings] = useState(Math.min(most, 6)), [all, setAll] = useState(total <= 500), [unread, setUnread] = useState<number | null>(null);
  useExternalSync(() => {
    let away = () => {}, here = true;
    // Names are measured with the letters of the page, so they have to be there first. With a slow connection it doesn't wait forever.
    const letters = Promise.all(['500 16px "Source Serif 4 Variable"', '700 16px "Source Serif 4 Variable"', '16px "Old Standard TT"'].map((f) => document.fonts.load(f)));
    void Promise.race([letters.catch(() => {}), new Promise((ok) => { setTimeout(ok, 4000); })]).then(() => { if (!here) return; const p = lay(family, { title: name, size, rings, all }); ({ away } = p); setUnread(p.unread); });
    return () => { here = false; away(); setUnread(null); };
  }, [family, name, size, rings, all], 'dom');
  return (
    <section>
      <h3 className="mt-5 text-[1.3rem]">{T('On paper, or as a PDF', 'En papel, o en PDF', 'На бумаге или в PDF', 'Em papel, ou em PDF', 'Auf Papier oder als PDF')}</h3>
      <div className="mt-3 grid gap-x-4 gap-y-3 sm:grid-cols-2">
        <p className="sm:col-span-2"><Label htmlFor={`${id}n`}>{T('Title', 'Título', 'Заголовок', 'Título', 'Titel')}</Label><Input id={`${id}n`} maxLength={80} value={name} onChange={(e) => setName(e.currentTarget.value)} /></p>
        <p><Label htmlFor={`${id}s`}>{T('Paper', 'Papel', 'Бумага', 'Papel', 'Papier')}</Label><NativeSelect id={`${id}s`} value={size} onChange={(e) => setSize(e.currentTarget.value as Size)}>{SIZES().map(([k, v]) => <option key={k} value={k}>{v}</option>)}</NativeSelect></p>
        <p><Label htmlFor={`${id}g`}>{T('Generations back', 'Generaciones hacia atrás', 'Поколений назад', 'Gerações para trás', 'Generationen zurück')}</Label><NativeSelect id={`${id}g`} value={rings} onChange={(e) => setRings(Number(e.currentTarget.value))}>{Array.from({ length: Math.max(1, most) }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n === most ? T(`${n}, all of them`, `${n}, todas`, `${n}, все`, `${n}, todas`, `${n}, alle`) : n}</option>)}</NativeSelect></p>
      </div>
      <Label className="mt-3 flex items-center gap-2.5 font-normal"><Checkbox checked={all} onCheckedChange={(to) => setAll(to === true)} />{T(`Then a list of everybody (${count(total)})`, `Después, una lista de todos (${count(total)})`, `Затем список всех (${count(total)})`, `Depois, uma lista de todos (${count(total)})`, `Danach eine Liste aller Personen (${count(total)})`)}</Label>
      <Small role="status" className="mt-2">{!!unread && T(`${count(unread)} people have no room for their name in the drawing. Choose a bigger paper or fewer generations.`, `${count(unread)} personas no tienen lugar para su nombre en el dibujo. Elegí un papel más grande o menos generaciones.`, `В рисунке не поместилось имён: ${count(unread)}. Выберите бумагу побольше или меньше поколений.`, `${count(unread)} pessoas não têm espaço para o nome no desenho. Escolha um papel maior ou menos gerações.`, `Für die Namen von ${count(unread)} Personen ist in der Zeichnung kein Platz. Wähle ein größeres Papier oder weniger Generationen.`)}</Small>
      <p className="mt-3"><Button disabled={unread === null} onClick={() => { counted('tree_taken', { how: 'paper' }); print(); }}>{T('Print', 'Imprimir', 'Распечатать', 'Imprimir', 'Drucken')}</Button></p>
      <Small className="mt-2">{T('For a PDF, choose "Save as PDF" in the next window instead of a printer.', 'Para un PDF, en la ventana que sigue elegí "Guardar como PDF" en vez de una impresora.', 'Чтобы получить PDF, в следующем окне выберите «Сохранить как PDF» вместо принтера.', 'Para um PDF, na próxima janela escolha "Salvar como PDF" em vez de uma impressora.', 'Für ein PDF wähle im nächsten Fenster „Als PDF speichern“ statt eines Druckers.')}</Small>
    </section>
  );
}
function Table({ family, title }: { family: Family; title: string }) {
  const save = async (how: 'excel' | 'csv') => {
    const { sheets, xlsx, csv } = await import('@/lib/sheet.js'), all = sheets(family, lang), name = title.trim() || 'family';
    if (how === 'excel') saveAs(xlsx(all) as BlobPart[], `${name}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); else saveAs([csv(all[0])], `${name}.csv`, 'text/csv');
    counted('tree_taken', { how });
  };
  return (
    <section>
      <h3 className="mt-6 text-[1.3rem]">{T('As a table', 'En una planilla', 'Таблицей', 'Em uma planilha', 'Als Tabelle')}</h3>
      <p className="mt-2">{T(`${count(Object.keys(family.people).length)} people, one on each line, with their parents, partners, children, dates and places.`, `${count(Object.keys(family.people).length)} personas, una por fila, con sus padres, parejas, hijos, fechas y lugares.`, `${count(Object.keys(family.people).length)} чел., каждый в своей строке: родители, супруги, дети, даты и места.`, `${count(Object.keys(family.people).length)} pessoas, uma por linha, com pais, pares, filhos, datas e lugares.`, `${count(Object.keys(family.people).length)} Personen, eine pro Zeile, mit Eltern, Partnern, Kindern, Daten und Orten.`)}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2"><Button onClick={() => void save('excel')}>{T('Download for Excel', 'Descargar para Excel', 'Скачать для Excel', 'Baixar para o Excel', 'Für Excel herunterladen')}</Button><Button variant="plain" onClick={() => void save('csv')}>{T('Or as CSV', 'O en CSV', 'Или в CSV', 'Ou em CSV', 'Oder als CSV')}</Button></div>
      <Small className="mt-2">{T('Events and sources go in their own sheets. The CSV only has the people.', 'Los hechos y las fuentes van en sus propias hojas. El CSV solo trae a las personas.', 'События и источники на отдельных листах. В CSV только люди.', 'Os acontecimentos e as fontes vão em suas próprias abas. O CSV só traz as pessoas.', 'Ereignisse und Quellen stehen in eigenen Blättern. Die CSV-Datei enthält nur die Personen.')}</Small>
    </section>
  );
}

/** first: what they came for goes on top. */
export function TakeOut({ family, title, first, close }: { family: Family; title: string; first: 'print' | 'sheet'; close: () => void }) {
  const parts = [family.root && <Paper key="p" family={family} title={title} />, <Table key="t" family={family} title={title} />];
  return (
    <>
      <DialogTitle>{T('Print or save the tree', 'Imprimir o guardar el árbol', 'Распечатать или сохранить древо', 'Imprimir ou salvar a árvore', 'Stammbaum drucken oder speichern')}</DialogTitle>
      {first === 'sheet' ? parts.toReversed() : parts}
      <DialogFooter><Button variant="plain" onClick={close}>{T('Close', 'Cerrar', 'Закрыть', 'Fechar', 'Schließen')}</Button></DialogFooter>
    </>
  );
}
