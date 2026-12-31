'use client';

import dynamic from 'next/dynamic';
import { type ReactNode, useEffectEvent, useState } from 'react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useExternalSync } from '@/hooks/use-external-sync';
import { useCounting } from '@/hooks/use-counting';
import { countAs, TREES } from '@/lib/browser';
import { sayIn, T } from '@/lib/say';
import { useStore } from '@/lib/store';
import type { Lang } from '@/lib/types';
import { openWindow } from '@/lib/windows';
import { ready, soon } from './parts';
import * as tree from './state';

// The introduction is ready at once. The drawing comes when there's a tree to draw.
const Opening = ({ className }: { className?: string }) => <p role="status" className={cn('grid min-h-dvh place-items-center px-5 text-center font-heading text-2xl text-soft', className)}>{T('Opening the tree…', 'Abriendo el árbol…', 'Открываем древо…', 'Abrindo a árvore…', 'Stammbaum wird geöffnet…')}</p>;
const Viewer = dynamic(() => ready.viewer().then((m) => m.Viewer), { ssr: false, loading: () => <Opening /> });
const Found = dynamic(() => import('./found').then((m) => m.Found), { ssr: false });
const TakeOut = dynamic(() => import('./found').then((m) => m.TakeOutThis), { ssr: false });
const Problem = dynamic(() => import('./found').then((m) => m.Problem), { ssr: false });

/** The page where a tree is opened. Until there's one, what's inside: the header and what this is for. children: the rest of the introduction. */
/** then: what somebody came to do with their file, which opens as soon as it's read. */
/** demo: the page is the invented family, and nothing else can be opened. */
export function TreePage({ lang, header, intro, footer, then, demo = false, children }: { lang: Lang; header: ReactNode; intro: ReactNode; footer: ReactNode; then?: 'print' | 'sheet' | 'check'; demo?: boolean; children?: ReactNode }) {
  sayIn(lang);
  useCounting();
  const raw = useStore(tree.store, (s) => s.raw), root = useStore(tree.store, (s) => s.root), family = tree.familyOf({ raw, root }), [dropping, setDropping] = useState(false);
  const read = async (f: File) => {
    const had = !!family, r = await tree.load(f);
    if ('report' in r && then === 'check') tree.land('check');
    const next = () => { if (then && then !== 'check') openWindow((close) => <TakeOut first={then} close={close} />); };
    // A table has everybody, so it doesn't matter who the tree starts from.
    if ('report' in r) { if (then === 'sheet') next(); else openWindow((close) => <Found r={r.report} brief={then === 'check'} close={() => { close(); next(); }} />); }
    // With a tree open, the page where it says so is behind it.
    else if (had) openWindow((close) => <Problem text={r.problem} close={close} />);
  };
  const sample = async () => { await tree.tryIt(false, then === 'check'); if (then === 'check') tree.land('check'); }, sampled = useEffectEvent(() => { void sample(); });
  const wake = useEffectEvent(() => { countAs(demo ? 'demo' : 'file'); if (demo) void tree.tryIt(true); else void tree.wake(lang).then(async (x) => { if (x === 'apart') await (await import('./share')).shareApart(); }); }), dropped = useEffectEvent((f: File) => { void read(f); });
  useExternalSync(() => {
    const over = (e: DragEvent) => { e.preventDefault(); setDropping(true); }, out = (e: DragEvent) => { if (!e.relatedTarget) setDropping(false); };
    const drop = (e: DragEvent) => { e.preventDefault(); setDropping(false); const f = e.dataTransfer?.files[0]; if (f) dropped(f); };
    const opened = () => wake();
    // Changing the language keeps the tree open.
    const cross = (e: MouseEvent) => { const a = (e.target as Element).closest?.('a[hreflang]') as HTMLAnchorElement | null, s = tree.store.get().shared; if (a && s) a.hash = s.link('').slice(1); };
    wake();
    soon();
    // What somebody pressed or chose before the page was ready.
    const early = globalThis as { bisnonnoEarly?: boolean }, chosen = document.querySelector<HTMLInputElement>('#file')?.files?.[0];
    if (chosen) dropped(chosen); else if (early.bisnonnoEarly) sampled();
    early.bisnonnoEarly = false;
    addEventListener('dragover', over); addEventListener('dragleave', out); addEventListener('drop', drop); addEventListener('hashchange', opened); addEventListener('popstate', tree.back); addEventListener('click', cross); document.addEventListener('visibilitychange', tree.catchUp);
    return () => { removeEventListener('dragover', over); removeEventListener('dragleave', out); removeEventListener('drop', drop); removeEventListener('hashchange', opened); removeEventListener('popstate', tree.back); removeEventListener('click', cross); document.removeEventListener('visibilitychange', tree.catchUp); };
  }, [], 'dom');
  if (family) return <main id="main" className="h-dvh overflow-hidden"><Viewer family={family} suggest={!then} check={then === 'check'} /></main>;
  return (
    <>
    {/* data-opening is on the page while a family's link opens: see about.tsx and visit() in state.tsx. */}
    <Opening className="hidden in-data-opening:grid" />
    <div className="flex min-h-dvh flex-col in-data-opening:hidden">
      {header}
      <main id="main" className="flex-1">
        <section className="wrap pt-12">{intro}{!demo && <><Ways dropping={dropping} read={(f) => void read(f)} sample={() => void sample()} /><Mine /></>}</section>
        {children}
      </main>
      {footer}
    </div>
    </>
  );
}

function Ways({ dropping, read, sample }: { dropping: boolean; read: (f: File) => void; sample: () => void }) {
  const problem = useStore(tree.store, (s) => s.problem);
  return (
    <div className={cn('mount mt-12 max-w-2xl bg-card p-7 shadow-[0_1px_3px_var(--shade)] [--corner-out:-0.4rem] [--corner-size:2rem] sm:p-10', dropping && 'outline-2 outline-stamp')}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {/* A label opens the file window by itself, also before the page is ready. */}
        <Label variant="button" data-press="choose file">
          {T('Choose my file', 'Elegir mi archivo', 'Выбрать файл', 'Escolher meu arquivo', 'Meine Datei auswählen')}
          <Input id="file" type="file" accept={TREES} className="sr-only!" onChange={(e) => { const f = e.currentTarget.files?.[0]; if (f) read(f); e.currentTarget.value = ''; }} />
        </Label>
        <Button id="sample" data-press="invented family" variant="plain" onClick={sample}>{T('Look at an invented family', 'Mirar una familia inventada', 'Посмотреть вымышленную семью', 'Ver uma família inventada', 'Eine erfundene Familie ansehen')}</Button>
      </div>
      <p className="mt-3 text-soft">{T('A GEDCOM file, .ged or .zip. You can also drop it here.', 'Un archivo GEDCOM, .ged o .zip. También podés soltarlo acá.', 'Файл GEDCOM: .ged или .zip. Его можно и перетащить сюда.', 'Um arquivo GEDCOM, .ged ou .zip. Você também pode soltá-lo aqui.', 'Eine GEDCOM-Datei, .ged oder .zip. Du kannst sie auch hierher ziehen.')}</p>
      <p role="alert" className="mt-3 font-semibold text-stamp">{problem}</p>
    </div>
  );
}
/** The trees somebody has opened in this browser. */
function Mine() {
  const mine = useStore(tree.store, (s) => s.mine);
  return mine.length > 0 && (
    <div className="mt-8 max-w-2xl">
      <h2 className="text-xl">{T('Trees you\'ve opened here', 'Árboles que abriste acá', 'Древа, которые вы здесь открывали', 'Árvores que você abriu aqui', 'Stammbäume, die du hier geöffnet hast')}</h2>
      <ul className="mt-2">{mine.map((x) => <li key={x.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t py-3"><a className="font-semibold underline underline-offset-[0.22em] hover:text-stamp" href={`#${x.id}.${x.key}`}>{x.title}</a><span className="text-[0.92rem] text-soft">{x.owner ? T('yours', 'tuyo', 'ваше', 'sua', 'deiner') : T('shared with you', 'te lo compartieron', 'с вами поделились', 'compartilhada com você', 'mit dir geteilt')}</span><Button variant="plain" onClick={() => tree.forget(x.id)}>{T('Forget', 'Olvidar', 'Забыть', 'Esquecer', 'Vergessen')}</Button></li>)}</ul>
      <p className="text-[0.92rem] text-soft">{T('Forgetting only removes it from this list. If it\'s yours and you didn\'t save the owner link, you won\'t be able to change it.', 'Olvidar solo lo saca de esta lista. Si es tuyo y no guardaste el enlace de dueño, después no vas a poder cambiarlo.', 'Древо исчезнет только из этого списка. Если оно ваше и вы не сохранили ссылку хозяина, изменить его потом не получится.', 'Esquecer só a tira desta lista. Se for sua e você não guardou o link de dono, não vai mais poder mudá-la.', 'Vergessen entfernt ihn nur aus dieser Liste. Wenn es deiner ist und du den Besitzer-Link nicht gespeichert hast, kannst du ihn danach nicht mehr ändern.')}</p>
    </div>
  );
}
