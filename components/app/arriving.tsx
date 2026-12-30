'use client';

// A tree that was open on the tree's own page comes into the account of whoever just signed in (lib/waiting.ts). An account that has a tree already isn't touched until they say so.
import { useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Small } from '@/components/tree/bits';
import { Sure } from '@/components/windows';
import { counted } from '@/lib/browser';
import { count, inApp as T, some } from '@/lib/say';
import { createStore, useStore } from '@/lib/store';
import type { Report } from '@/lib/types';
import { taken, waiting, type Waiting } from '@/lib/waiting';
import { DoorPage } from './door';
import { api, app, type Code, host, kept, load } from './state';

/** full: the account has another tree, so they choose. */
const arriving = createStore<{ w: Waiting | null; step: 'busy' | 'full' | 'failed'; said: string }>({ w: null, step: 'busy', said: '' });
const { get, set } = arriving;
/** The page where the file is still open, for whoever didn't finish signing in. */
export const useBack = () => useStore(arriving, (x) => x.w?.from);
export const useArriving = () => useStore(arriving, (x) => !!x.w);
/** Before the app starts, so nobody is asked for a tree they've already chosen. */
export const expect = async () => { set({ w: await waiting() }); };

const people = () => Object.keys(kept().family.people).length;
async function bring(replace: boolean, then: (w: Waiting) => void) {
  const { w } = get();
  if (!w || !host.pack) return;
  set({ step: 'busy', said: '' });
  try {
    await api<Report>('/api/import', { ...(await host.pack(new File([w.file], w.name), (said) => set({ said }))), name: w.name, replace, root: w.root, did: w.did });
    await taken();
    counted('tree_to_account', { why: w.why, step: 'arrived' });
    app.set({ tab: 'tree', picked: null });
    await load();
    set({ w: null });
    then(w);
  } catch (e) { console.error(e); set({ step: 'failed', said: (e as Code).message }); }
}
/** then: what they came for, once the tree is here. */
export async function arrive(then: (w: Waiting) => void) {
  const { w } = get();
  // Nobody came in, so it goes on waiting behind the door.
  if (!w || !app.get().s) return;
  if (people()) { counted('tree_to_account', { why: w.why, step: 'full' }); set({ step: 'full' }); return; }
  await bring(false, then);
}

const stay = () => { void taken(); set({ w: null }); };
export function Arriving({ then }: { then: (w: Waiting) => void }) {
  const { w, step, said } = useStore(arriving, (x) => x), s = useStore(app, (x) => x.s), [busy, setBusy] = useState(false), h1 = 'text-[2.6rem] phone:text-[2.2rem]';
  if (!w) return null;
  const n = Object.keys(s?.family.people ?? {}).length, separate = T('Make a separate link for this file', 'Crear un enlace aparte para este archivo', 'Создать отдельную ссылку для этого файла'), apart = <a href={`${w.from}#apart`} className={buttonVariants({ size: 'big', className: 'w-full' })}>{separate}</a>;
  if (step === 'busy') return <DoorPage><h1 className={h1}>{T('Saving your tree…', 'Guardando tu árbol…', 'Сохраняем древо…')}</h1><p role="status" className="mt-3 text-soft">{said ? `${T('Pictures', 'Fotos', 'Снимки')}: ${said}` : T('Leave this page open for a moment.', 'Dejá esta página abierta un momento.', 'Не закрывайте страницу ещё немного.')}</p></DoorPage>;
  if (step === 'failed') return (
    <DoorPage>
      <h1 className={h1}>{T('Your tree isn\'t in your account yet', 'Tu árbol todavía no está en tu cuenta', 'Древо ещё не в аккаунте')}</h1>
      <p role="alert" className="mt-3 bg-wash px-3.5 py-3">{said}</p>
      <div className="mt-5 grid gap-3">
        <Button size="big" onClick={() => void bring(n > 0, then)}>{T('Try again', 'Probar de nuevo', 'Попробовать ещё раз')}</Button>
        {w.why === 'link' && <a href={`${w.from}#apart`} className={buttonVariants({ variant: 'line', size: 'big', className: 'w-full' })}>{separate}</a>}
        <p><a href={w.from} className="underline underline-offset-[0.2em] hover:text-stamp">{T('Go back to the file', 'Volver al archivo', 'Вернуться к файлу')}</a></p>
      </div>
    </DoorPage>
  );
  return (
    <DoorPage>
      <h1 className={h1}>{T('Your account already has a tree', 'Tu cuenta ya tiene un árbol', 'В аккаунте уже есть древо')}</h1>
      <p className="mt-3">{T(`It has ${count(n)} people, and an account holds one tree. Nothing has changed there.`, `Tiene ${count(n)} personas, y en una cuenta entra un solo árbol. Ahí no cambió nada.`, `В нём ${count(n)} ${some(n, 'человек', 'человека', 'человек')}, а в аккаунте помещается одно древо. Там ничего не изменилось.`)}</p>
      <p className="mt-3">{T('What do you want to do with the file you just opened?', '¿Qué querés hacer con el archivo que acabás de abrir?', 'Что сделать с файлом, который вы только что открыли?')} <b className="font-semibold [overflow-wrap:anywhere]">{w.name}</b></p>
      <div className="mt-6 grid gap-3">
        {w.why === 'link' && apart}
        <Button variant={w.why === 'link' ? 'line' : 'default'} size="big" onClick={stay}>{T('Leave it, and open my account\'s tree', 'Dejarlo, y abrir el árbol de mi cuenta', 'Оставить его и открыть древо из аккаунта')}</Button>
      </div>
      <div className="mt-8 border-t pt-4">
        <Small>{T('Or the new file can take its place. We keep a copy of the old tree. They can\'t be merged yet.', 'O el archivo nuevo puede ocupar su lugar. Guardamos una copia del árbol anterior. Todavía no se pueden unir.', 'Или новый файл может занять его место. Копию старого древа мы сохраним. Объединить их пока нельзя.')}{s?.share && ` ${T('Your family\'s link would show the new one.', 'El enlace de tu familia mostraría el nuevo.', 'По ссылке семья увидит новое.')}`}</Small>
        <p className="mt-1.5"><Sure ask={T(`Replace the tree with ${count(n)} people? Press again`, `¿Reemplazar el árbol de ${count(n)} personas? Tocá de nuevo`, `Заменить древо (${count(n)})? Нажмите ещё раз`)} work={async () => { if (busy) return; setBusy(true); await bring(true, then); setBusy(false); }}>{T('Put it in the place of my account\'s tree', 'Ponerlo en lugar del árbol de mi cuenta', 'Поставить его на место древа из аккаунта')}</Sure></p>
      </div>
    </DoorPage>
  );
}
