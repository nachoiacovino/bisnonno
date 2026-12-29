'use client';

import { type ComponentProps, type CSSProperties, type MouseEvent, type ReactNode, useCallback, useRef, useState } from 'react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { word } from '@/lib/events.js';
import { travels } from '@/lib/map.js';
import { when } from '@/lib/plain.js';
import { whoIs } from '@/lib/people';
import { lang, type Said, T } from '@/lib/say';
import { once } from '@/lib/store';
import type { Family, Mark, Person, Picture } from '@/lib/types';
import { Dot, Legend, Lines, Names, Small, Web } from './bits';
import { useTree } from './context';
import { From } from './person';

/** Said on every picture, so nobody takes a stranger for their grandfather. */
const SURE: [Picture['sure'], Said | null, Said][] = [
  ['proven', ['Our family', 'Nuestra familia', 'Наша семья', 'Nossa família', 'Unsere Familie'], ['Our people, and papers that name them.', 'Nuestra gente, y papeles que la nombran.', 'Наши родные и документы, в которых они названы.', 'Nossa gente, e papéis que a mencionam.', 'Unsere Leute und Papiere, die sie nennen.']],
  [undefined, null, ['Pictures', 'Fotos', 'Снимки', 'Fotos', 'Bilder']],
  ['probable', ['Maybe family', 'Quizás familia', 'Возможно, родня', 'Talvez família', 'Vielleicht Familie'], ['Much of it fits, but no paper proves it yet.', 'Muchas cosas coinciden, pero todavía ningún papel lo prueba.', 'Многое совпадает, но документа, который это доказывает, пока нет.', 'Muita coisa coincide, mas nenhum papel prova ainda.', 'Vieles passt, aber noch belegt es kein Papier.']],
  ['lead', ['Not proven to be family', 'Sin pruebas de que sea familia', 'Родство не доказано', 'Sem prova de que seja família', 'Nicht als Familie belegt'], ['They share a surname or a village with us. Most likely they are somebody else\'s family.', 'Comparten con nosotros un apellido o un pueblo. Lo más probable es que sean de otra familia.', 'У этих людей та же фамилия или то же село. Скорее всего, это чужая семья.', 'Têm o mesmo sobrenome ou a mesma aldeia que nós. O mais provável é que sejam de outra família.', 'Sie teilen mit uns einen Nachnamen oder ein Dorf. Wahrscheinlich gehören sie zu einer anderen Familie.']],
  ['context', ['Not family: a place or a time', 'No es familia: un lugar o una época', 'Не семья: место и время', 'Não é família: um lugar ou uma época', 'Nicht Familie: ein Ort oder eine Zeit'], ['How the places where our family lived looked. Nobody here is a relative of ours, as far as we know.', 'Cómo eran los lugares donde vivió la familia. Hasta donde sabemos, nadie acá es pariente.', 'Так выглядели места, где жила семья. Наших родных на этих снимках, насколько мы знаем, нет.', 'Como eram os lugares onde a família morou. Até onde sabemos, ninguém aqui é nosso parente.', 'So sahen die Orte aus, an denen unsere Familie lebte. Soweit wir wissen, ist hier niemand mit uns verwandt.']],
];

const peopleOf = (f: Family, p: Picture) => [...new Set(p.people.map((k) => whoIs(f, k)).filter((x) => x !== undefined))];
/** Scans go with their document, not in the album. */
export const albumOf = once((f: Family) => (f.pictures ?? []).filter((p) => !p.paper && (p.page || p.file || p.path)));
export const travelsOf = once((f: Family) => travels(f as never) as unknown as { here: Map<string, { person: Person; event: import('@/lib/types').Happening }[]>; moves: unknown[]; side: Map<string, number> });

/** The colours of the grandparents a picture has to do with: through its people, or through whoever lived in that place. */
function sidesOf(f: Family, p: Picture) {
  const { here, side } = travelsOf(f), of = (list: Person[]) => [...new Set(list.map((x) => side.get(x.id)).filter((x) => x !== undefined))].toSorted((a, b) => a - b), own = of(peopleOf(f, p));
  return own.length ? own : of((here.get(p.at ?? '') ?? []).map((x) => x.person));
}

/** A picture that stays locked until somebody is about to see it. */
export function Pic({ p, className, ...rest }: { p: Picture } & ComponentProps<'img'>) {
  const { open } = useTree(), [src, setSrc] = useState<string>(), [lost, setLost] = useState(false);
  const wait = useCallback((img: HTMLImageElement | null) => {
    if (!img) return;
    const near = new IntersectionObserver((all) => {
      if (!all.some((e) => e.isIntersecting)) return;
      near.disconnect();
      void Promise.resolve(open(p)).then(setSrc, () => setLost(true));
    }, { rootMargin: '400px' });
    near.observe(img);
    return () => near.disconnect();
  }, [open, p]);
  return <img ref={wait} src={src} alt={lost ? T('This picture didn\'t open', 'Esta foto no se abrió', 'Снимок не открылся', 'Esta foto não abriu', 'Dieses Bild ließ sich nicht öffnen') : p.title ?? ''} className={cn(!src && !lost && 'opacity-0', lost && 'p-4 text-[0.9rem]', className)} {...rest} />;
}

const badge = (p: Picture) => SURE.find(([k]) => k && k === p.sure);
function Stamp({ p }: { p: Picture }) {
  const s = badge(p);
  return s?.[1] && (
    <span className="block bg-album px-2.5 py-1.5 text-[0.86rem] leading-tight text-paper phone:px-2 phone:text-[0.8rem]">
      {p.sure !== 'context' && <i className={cn('mr-2 inline-block size-[0.7rem] border border-paper align-[-0.05rem]', { proven: 'bg-side', probable: 'stripes [--w:2px]', lead: 'border-dotted' }[p.sure ?? 'lead'])} />}
      {T(...s[1])}
    </span>
  );
}

export function Cards({ list, wide = false }: { list: Picture[]; wide?: boolean }) {
  const { family, look } = useTree();
  return (
    <ul className={cn('mx-1.5 mt-4 grid', wide ? 'grid-cols-[repeat(auto-fill,minmax(min(15rem,42%),1fr))] gap-x-8 gap-y-9' : 'grid-cols-[repeat(auto-fill,minmax(min(10rem,45%),1fr))] gap-x-5 gap-y-7')}>
      {list.map((p, i) => (
        <li key={p.file ?? p.page ?? p.path ?? i}>
          <Button variant="bare" className="group block w-full" onClick={() => look(list, i)}>
            <span className={cn('mount print block', wide ? 'p-2.5' : 'p-2')}><span className="relative block overflow-hidden bg-empty"><Pic p={p} className="block aspect-4/3 w-full object-cover object-[50%_22%]" /><Stamp p={p} /></span></span>
            <span className="mt-3 block font-heading text-[1.1rem] leading-snug italic group-hover:text-stamp">
              {sidesOf(family, p).map((s) => <Dot key={s} side={s} className="mr-1.5 size-3" />)}{p.title}{p.date && <span className="font-sans text-[0.88rem] text-soft not-italic"> {when(p.date, lang)}</span>}
            </span>
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function Album() {
  const { family } = useTree();
  return (
    <>
      <Legend family={family} className="mb-6" />
      {SURE.map(([sure, name, text]) => {
        const list = albumOf(family).filter((p) => p.sure === sure);
        return list.length > 0 && <section key={sure ?? ''} className="mt-10 first-of-type:mt-0"><h2 className="text-[1.9rem]">{T(...(name ?? text))}</h2>{name && <Small className="mt-1.5 max-w-160">{T(...text)}</Small>}<Cards list={list} wide /></section>;
      })}
    </>
  );
}

const boxOf = (m: Mark): CSSProperties => ({ left: `${m.at[0] * 100}%`, top: `${m.at[1] * 100}%`, width: `${m.at[2] * 100}%`, height: `${m.at[3] * 100}%` });

/** Old writing is small. One tap makes it bigger, and another puts it back. point: comes close to one of the marks. */
function usePage(marks: Mark[]) {
  const frame = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null), [zoom, setZoom] = useState(0), [on, setOn] = useState<number | null>(null);
  const go = (left: number, top: number, behavior: ScrollBehavior) => requestAnimationFrame(() => { const f = frame.current, s = sheet.current; if (f && s) f.scrollTo({ left: left * s.offsetWidth - f.clientWidth / 2, top: top * s.offsetHeight - f.clientHeight / 2, behavior }); });
  return {
    frame, sheet, zoom, on,
    press(e: MouseEvent) {
      if (zoom) return setZoom(0);
      const at = sheet.current?.getBoundingClientRect();
      setZoom(230);
      if (at) go((e.clientX - at.left) / at.width, (e.clientY - at.top) / at.height, 'instant');
    },
    point(n: number) {
      const [x, y, w, t] = marks[n].at;
      setOn(n);
      // As close as it can with the whole line in view.
      setZoom(Math.round(Math.max(1, Math.min(2.6, 0.94 / w)) * 100));
      go(x + w / 2, y + t / 2, 'smooth');
      frame.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    },
  };
}

/** One picture or one page, big, with what we know about it. */
export function Look({ list, i, turn, close, children }: { list: Picture[]; i: number; turn: (i: number) => void; close: () => void; children?: ReactNode }) {
  const p = list[i];
  return (
    <Dialog open onOpenChange={(open) => { if (!open) close(); }}>
      <DialogContent size="look" initialFocus="content" onKeyDown={(e) => { if (e.key === 'ArrowLeft' && list[i - 1]) turn(i - 1); if (e.key === 'ArrowRight' && list[i + 1]) turn(i + 1); }}>
        <LookAt key={`${i} ${p.title}`} p={p} arrows={list.length > 1 && (
          <div className="mb-2.5 flex min-h-[2.6rem] items-center gap-4 pr-12">
            {list[i - 1] && <Button variant="icon" size="sm" className="border border-ink" aria-label={T('Previous', 'Anterior', 'Предыдущий', 'Anterior', 'Zurück')} onClick={() => turn(i - 1)}>‹</Button>}
            <span className="text-[0.92rem] text-soft">{i + 1} / {list.length}</span>
            {list[i + 1] && <Button variant="icon" size="sm" className="border border-ink" aria-label={T('Next', 'Siguiente', 'Следующий', 'Próxima', 'Weiter')} onClick={() => turn(i + 1)}>›</Button>}
          </div>
        )}>{children}</LookAt>
      </DialogContent>
    </Dialog>
  );
}
function LookAt({ p, arrows, children }: { p: Picture; arrows: ReactNode; children?: ReactNode }) {
  const { family, see, place, title } = useTree(), marks = p.marks ?? [], page = usePage(marks), people = peopleOf(family, p), sources = (p.sources ?? []).map((id) => family.sources[id]).filter(Boolean);
  return (
    <>
      <div className={cn('grid min-w-0 place-items-center bg-ground p-7 phone:p-5', marks.length > 0 && 'phone:sticky phone:top-0 phone:z-1 phone:p-3.5')}>
        <div className={cn('mount print max-w-full p-2.5', p.paper && 'w-full')}>
          {p.paper ? (
            <div ref={page.frame} onClick={page.press} className={cn('max-h-[72dvh] overflow-auto bg-card', page.zoom ? 'cursor-zoom-out' : 'cursor-zoom-in', marks.length > 0 && 'phone:max-h-[44dvh]')}>
              <div ref={page.sheet} className="relative" style={{ width: page.zoom ? `${page.zoom}%` : '100%' }}>
                <Pic p={p} className="block min-h-32 w-full" />
                {marks.map((m, n) => (
                  <Button key={n} variant="bare" title={m.text} aria-label={m.text} style={boxOf(m)} onClick={(e) => { e.stopPropagation(); page.point(n); }} className={cn('absolute border-[1.5px] border-(--mark-edge) hover:border-[2.5px] hover:border-mark hover:bg-(--mark-wash)', page.on === n && 'z-1 border-[2.5px] border-mark bg-(--mark-wash)')}>
                    <i className="absolute -top-px -left-px min-w-[1.15rem] bg-mark px-1 text-center text-[0.72rem] leading-[1.15rem] text-white not-italic">{n + 1}</i>
                  </Button>
                ))}
              </div>
            </div>
          ) : <div className="relative overflow-hidden bg-empty"><Pic p={p} className="block max-h-[calc(100dvh-9rem)] min-h-32 min-w-[min(100%,16rem)] max-w-full object-contain phone:max-h-[52dvh]" /><Stamp p={p} /></div>}
        </div>
      </div>
      <div className="px-6 pt-5 pb-8 phone:px-4">
        {arrows}
        {p.paper && <Small className="pr-12">{word('bigger', lang)}</Small>}
        <DialogTitle className={cn('mt-2', !arrows && 'pr-12')}>{p.title}</DialogTitle>
        {marks.length > 0 && (
          <>
            <h3 className="mt-5 text-[1.3rem]">{T('Where it says it', 'Dónde lo dice', 'Где это написано', 'Onde está escrito', 'Wo es steht')}</h3>
            <Small className="mt-2">{T('Press a line to find it on the page.', 'Tocá un renglón para encontrarlo en la página.', 'Нажмите на строку, чтобы найти её на странице.', 'Toque em uma linha para achá-la na página.', 'Tippe eine Zeile an, um sie auf der Seite zu finden.')}</Small>
            <ol className="mt-2">{marks.map((m, n) => <li key={n} className="border-t"><Button variant="name" aria-current={page.on === n} onClick={() => page.point(n)} className="flex min-h-11 w-full items-baseline gap-3 py-2 aria-current:text-stamp"><i className="min-w-[1.35rem] flex-none bg-seal text-center text-[0.8rem] leading-[1.35rem] text-white not-italic">{n + 1}</i>{m.text}</Button></li>)}</ol>
          </>
        )}
        {(p.date || p.place) && <Small className="mt-3">{[when(p.date, lang), p.place].filter(Boolean).join(' · ')}</Small>}
        {p.text && <Lines className="mt-3">{p.text}</Lines>}
        {people.length > 0 && <p className="mt-3"><b className="font-semibold">{T('In the tree: ', 'En el árbol: ', 'В древе: ', 'Na árvore: ', 'Im Stammbaum: ')}</b><Names people={people} see={see} /></p>}
        {p.at && family.places?.[p.at] && place && <p className="mt-3"><Button variant="plain" onClick={() => place(p.at ?? '')}>{T('See it on the map', 'Verlo en el mapa', 'Показать на карте', 'Ver no mapa', 'Auf der Karte ansehen')}</Button></p>}
        {(p.credit || p.url) && <Small className="mt-3">{T('From: ', 'De: ', 'Источник: ', 'De: ', 'Aus: ')}{p.url ? <Web href={p.url}>{p.credit ?? T('the page it comes from', 'la página de donde sale', 'страница снимка', 'a página de onde vem', 'die Seite, von der es stammt')}</Web> : p.credit}</Small>}
        {sources.length > 0 && <From sources={p.sources} title={title} />}
        {children}
      </div>
    </>
  );
}

/** A page first as a strip, and then as big as it goes. */
export function PageShot({ p, small = false }: { p: Picture; small?: boolean }) {
  const { look } = useTree();
  return (
    <Button variant="bare" onClick={() => look([p], 0)} className={cn('group print block w-full cursor-zoom-in p-2', small && 'max-w-80')}>
      <Pic p={p} className={cn('block w-full object-cover object-top', small ? 'h-28' : 'h-44')} />
      <span className="block px-0.5 pt-1.5 text-[0.88rem] text-on-print group-hover:text-mark">{word('see', lang)}</span>
    </Button>
  );
}
