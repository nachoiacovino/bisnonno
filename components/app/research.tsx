'use client';

// Whether Bisnonno research, which is us, may add to their tree. A choice in Settings, and a window the next time they open the app after we turned it on.
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Small } from '@/components/tree';
import { used } from '@/lib/browser';
import { day, inApp as T, moment } from '@/lib/say';
import { useStore } from '@/lib/store';
import { openWindow } from '@/lib/windows';
import { Changes, Tick } from './agents';
import { Section } from './section';
import { api, app, kept, type Research as How, t } from './state';

const OFF: How = { on: false };
const keep = (research: How) => app.set({ s: { ...kept(), account: { ...kept().account, research } } });
/** Counted once it's kept, like the rest of Settings. */
async function choose(on: boolean) {
  const { research } = await api<{ research: How }>('/api/research', { on });
  keep(research);
  used('setting_changed', { what: 'research', to: on ? 'on' : 'off' });
}
/** The usual reason goes in their language. Another one, as we wrote it. */
const reason = (why = '') => (why === 'email' ? T('you asked us for a search by email.', 'nos pediste una búsqueda por email.', 'вы попросили нас по почте о поиске.') : why);
const history = () => openWindow((close) => <Changes close={close} />);

/** Since when it's on or off, who did that, and when we last went in. */
function since({ on, ours, why, at, last }: How) {
  if (!at) return T('Off.', 'Apagado.', 'Выключено.');
  const d = day(at), said = on ? (ours ? `${T(`On since ${d}. We turned it on:`, `Encendido desde el ${d}. Lo encendimos nosotros:`, `Включено с ${d}. Включили мы:`)} ${reason(why)}` : T(`On since ${d}. You turned it on.`, `Encendido desde el ${d}. Lo encendiste vos.`, `Включено с ${d}. Включили вы.`))
    : ours ? T(`Off since ${d}. We turned it off.`, `Apagado desde el ${d}. Lo apagamos nosotros.`, `Выключено с ${d}. Выключили мы.`) : T(`Off since ${d}. You turned it off, so only you can turn it on again.`, `Apagado desde el ${d}. Lo apagaste vos, así que solo vos podés volver a encenderlo.`, `Выключено с ${d}. Выключили вы, поэтому снова включить можете только вы.`);
  return last ? `${said} ${T('We last went in:', 'La última vez que entramos:', 'Последний раз мы заходили:')} ${moment(last)}.` : said;
}

export function Research() {
  const how = useStore(app, (x) => x.s?.account.research) ?? OFF;
  return (
    <Section name="Bisnonno research">
      <Small>{T('That\'s us, when you ask us to search for you. With this on, the AI we search with can read your tree and its scans, and add or correct things. Of people marked as living it only gets the name, sex and place in the family. It can\'t mark a parent as proven, read what your family writes or change your settings.', 'Somos nosotros, cuando nos pedís que busquemos por vos. Con esto encendido, la IA con la que buscamos puede leer tu árbol y sus documentos, y agregar o corregir cosas. De la gente marcada como viva solo recibe el nombre, el sexo y su lugar en la familia. No puede dar a un padre o madre por probado, leer lo que escribe tu familia ni cambiar tus ajustes.', 'Это мы, когда вы просите нас поискать за вас. Если это включено, ИИ, с которым мы ищем, может читать ваше древо и его документы, дополнять и исправлять. О людях, отмеченных как живые, он получает только имя, пол и место в семье. Он не может подтвердить родителя, читать, что пишет семья, или менять ваши настройки.')}</Small>
      <Tick key={String(how.on)} on={how.on} work={choose} about={since(how)}>{T('Bisnonno research can add to my tree', 'Bisnonno research puede agregar cosas a mi árbol', 'Bisnonno research может дополнять моё древо')}</Tick>
      <Small className="mt-3">{T('What we change has our name in your history, and you can undo it.', 'Lo que cambiamos lleva nuestro nombre en tu historial, y lo podés deshacer.', 'Всё, что мы изменили, отмечено в истории нашим именем, и это можно отменить.')} <Button variant="plain" size="sm" data-press="what changed" onClick={history}>{T('See what changed', 'Ver qué cambió', 'Посмотреть изменения')}</Button></Small>
    </Section>
  );
}

/** We turned it on, and this is how they find out. It comes back until they answer. */
export function ResearchNews() {
  const how = useStore(app, (x) => x.s?.account.research), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  if (!how?.news) return null;
  const { news, ...rest } = how, d = day(news.at);
  const done = async (work: () => Promise<unknown>) => { setBusy(true); setProblem(''); try { await work(); } catch (e) { setProblem((e as Error).message); } setBusy(false); };
  const seen = () => done(async () => { await api('/api/research-told', {}); keep(rest); });
  return (
    <Dialog open onOpenChange={(open) => { if (!open) void seen(); }}>
      <DialogContent initialFocus="content">
        <Small>Bisnonno research</Small>
        <DialogTitle>{how.on ? T('We can add to your tree', 'Podemos agregar cosas a tu árbol', 'Мы можем дополнять ваше древо') : T('We could add to your tree', 'Pudimos agregar cosas a tu árbol', 'Мы могли дополнять ваше древо')}</DialogTitle>
        <p className="mt-3">{T(`On ${d} we turned this on:`, `El ${d} lo encendimos nosotros:`, `${d} мы включили это:`)} {reason(news.why)}{!how.on && ` ${T('It\'s off now.', 'Ahora está apagado.', 'Сейчас это выключено.')}`}</p>
        <p className="mt-3">{T('What we find goes into your tree with our name in your history, and you can undo it.', 'Lo que encontramos va a tu árbol, con nuestro nombre en tu historial, y lo podés deshacer.', 'Находки попадают в ваше древо, в истории они отмечены нашим именем, и их можно отменить.')} {how.on && T('You can turn this off now, or in Settings at any moment.', 'Podés apagarlo ahora, o en Ajustes cuando quieras.', 'Выключить это можно сейчас или в любой момент в настройках.')}</p>
        <p className="mt-2"><Button variant="plain" data-press="what changed" onClick={history}>{T('See what changed', 'Ver qué cambió', 'Посмотреть изменения')}</Button></p>
        <p role="alert" className="text-[0.9rem] font-semibold text-stamp">{problem}</p>
        <DialogFooter>{how.on && <Button variant="plain" disabled={busy} onClick={() => void done(() => choose(false))}>{T('Turn it off', 'Apagarlo', 'Выключить')}</Button>}<Button disabled={busy} onClick={() => void seen()}>{t.got}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
