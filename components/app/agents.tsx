'use client';

// The agents somebody connected, how to connect one, and everything that changed, with a way back. In its own tab, and in Settings.
import { type ReactNode, useState } from 'react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Small } from '@/components/tree';
import { useExternalSync } from '@/hooks/use-external-sync';
import { used } from '@/lib/browser';
import { type AppSaid, inApp as T, moment } from '@/lib/say';
import { useStore } from '@/lib/store';
import { openWindow } from '@/lib/windows';
import { Searches } from './app';
import { Said as Message } from './chat';
import { Section } from './section';
import { Start } from './start';
import { Steps } from './steps';
import { api, app, kept, t } from './state';

/** What each tool did, for people. */
const DID: Record<string, AppSaid> = {
  add_source: ['added a source', 'agregó una fuente', 'добавил источник'], save_source: ['corrected a source', 'corrigió una fuente', 'исправил источник'], open_page: ['kept a page', 'guardó una página', 'сохранил страницу'], add_page: ['added a page', 'agregó una página', 'добавил страницу'], upload: ['added a file', 'agregó un archivo', 'добавил файл'],
  save_person: ['saved a person', 'guardó a una persona', 'записал человека'], save_parent: ['saved a parent', 'guardó un padre o madre', 'записал родителя'], remove_parent: ['took away a parent', 'sacó un padre o madre', 'убрал родителя'], propose_proven: ['proposed a proof', 'propuso una prueba', 'предложил подтвердить'], set_photo: ['chose a photo', 'eligió una foto', 'выбрал фото'], set_start: ['chose who the tree starts from', 'eligió desde quién empieza', 'выбрал начало древа'],
  save_many: ['made many changes', 'hizo muchos cambios', 'внёс много изменений'], drop_source: ['took a source off', 'sacó una fuente', 'убрал источник'], move_source: ['moved claims to another source', 'pasó datos a otra fuente', 'перенёс данные на другой источник'], merge_people: ['joined two entries for one person', 'unió dos fichas de una persona', 'объединил две записи об одном человеке'], confirm_proven: ['marked a parent as proven, because you said so', 'dio a un padre o madre por probado, porque se lo dijiste', 'отметил родителя как подтверждённого с ваших слов'], take_back_proven: ['took back a proven parent, because you said so', 'dejó de dar por probado a un padre o madre, porque se lo dijiste', 'снял подтверждение с родителя с ваших слов'], doubt_proven: ['cast doubt on a proven parent', 'puso en duda un padre probado', 'усомнился в подтверждённом родителе'],
  save_event: ['saved an event', 'guardó un hecho', 'записал событие'], save_place: ['put a place on the map', 'puso un lugar en el mapa', 'отметил место на карте'], save_photo: ['saved a photo', 'guardó una foto', 'сохранил фото'], save_text: ['wrote a story or a question', 'escribió una historia o pregunta', 'написал историю или вопрос'], translate: ['translated', 'tradujo', 'перевёл'], log_search: ['wrote down a search', 'anotó una búsqueda', 'записал поиск'], save_task: ['changed the to-do list', 'cambió los pendientes', 'изменил список дел'], remove: ['took something away', 'sacó algo', 'убрал'], undo: ['undid a change', 'deshizo un cambio', 'отменил изменение'], import_tree: ['brought a tree', 'trajo un árbol', 'загрузил древо'],
  merge: ['joined two entries for one person', 'uniste dos fichas de una persona', 'объединение двух записей'], apart: ['said two people are two', 'dijiste que son dos personas', 'это разные люди'], not_duplicates: ['said two people are two', 'dijo que son dos personas', 'отметил разных людей'],
  import: ['brought a tree', 'trajiste un árbol', 'загрузка древа'], begin: ['started the tree', 'empezaste el árbol', 'начало древа'], gather: ['brought in what the link had', 'trajiste lo que tenía el enlace', 'перенос из ссылки'], check: ['checked a parent', 'revisaste un padre o madre', 'проверка родителя'], task: ['changed the to-do list', 'cambiaste los pendientes', 'список дел'], root: ['chose who the tree starts from', 'elegiste desde quién empieza', 'начало древа'], photo: ['chose a photo', 'elegiste una foto', 'фото'], page: ['changed the tree', 'cambiaste el árbol', 'изменение древа'], chat: ['worked on the tree', 'trabajó en el árbol', 'работал с древом'],
};

interface Agent { id: string; name: string; host: string; can: string[]; used?: string }
interface Change { id: number; by: string; what: string; at: string; about?: string; undone?: boolean; can?: boolean }
/** Asks the server for a list, and again after something changes. */
function useList<V>(ask: () => Promise<V[]>) {
  const [list, setList] = useState<V[] | string | null>(null), again = () => ask().then(setList, (e: unknown) => setList((e as Error).message));
  // oxlint-disable-next-line react/exhaustive-deps -- once, when the window opens; after that, whoever changes something asks again
  useExternalSync(() => { void again(); }, [], 'servidor');
  return [list, again] as const;
}

/** Something they choose, for their account or for one agent. If it can't be kept, it goes back to how it was and says so. */
export function Tick({ on, work, about, children }: { on: boolean; work: (on: boolean) => Promise<unknown>; about: string; children: ReactNode }) {
  const [now, setNow] = useState(on), [problem, setProblem] = useState('');
  const choose = (to: boolean) => { setNow(to); setProblem(''); void work(to).catch((e: unknown) => { setNow(!to); setProblem((e as Error).message); }); };
  return (
    <div className="mt-4">
      <Label className="flex items-start gap-2.5 font-normal"><Checkbox className="mt-1" checked={now} onCheckedChange={(to) => choose(to === true)} /><span>{children}<br /><span className="text-[0.9rem] text-soft">{about}</span></span></Label>
      {/* It's always here, so a screen reader hears it when it fills up. */}
      <p role="alert" className="ml-7 text-[0.9rem] font-semibold text-stamp">{problem && `${T('This wasn\'t saved.', 'Esto no se guardó.', 'Это не сохранилось.')} ${problem}`}</p>
    </div>
  );
}

export function Agents({ inTab = false }: { inTab?: boolean }) {
  const [list, again] = useList(async () => { const { agents } = await api<{ agents: Agent[] }>('/api/agents'); app.set({ s: { ...kept(), agents: agents.length } }); return agents; }), [busy, setBusy] = useState<string>(), name = T('Your AI', 'Tu IA', 'Ваш ИИ');
  const all = (
    <>
      <Small className={cn(inTab && 'mt-1.5')}>{T('Claude, ChatGPT, Codex, Cursor and others can research for you and keep this tree up to date, by the same rules.', 'Claude, ChatGPT, Codex, Cursor y otros pueden investigar por vos y mantener este árbol al día, con las mismas reglas.', 'Claude, ChatGPT, Codex, Cursor и другие могут искать за вас и обновлять это древо по тем же правилам.')}</Small>
      {!list && <Small className="mt-2">…</Small>}
      {Array.isArray(list) && !list.length && <Small className="mt-2">{T('None yet.', 'Todavía ninguno.', 'Пока ни одного.')}</Small>}
      {Array.isArray(list) && list.map((a) => (
        <div key={a.id} className="border-t py-3 first-of-type:mt-2">
          <p><b className="font-semibold">{a.name}</b> <span className="text-[0.9rem] text-soft">({a.host === 'this computer' ? T('on a computer', 'en una computadora', 'на компьютере') : a.host})</span></p>
          <Small className="mt-1">{a.can.includes('write') ? T('Reads and changes', 'Lee y cambia', 'Читает и изменяет') : T('Only reads', 'Solo lee', 'Только читает')}{a.can.includes('family') && T(', also the family\'s page', ', también la página de la familia', ', а также страницу для семьи')}. {a.used ? `${T('Last used', 'Último uso', 'Последний раз')}: ${moment(a.used)}` : T('Not used yet', 'Todavía no se usó', 'Ещё не использовался')}</Small>
          {a.can.includes('write') && <Tick on={a.can.includes('prove')} work={(prove) => { used('setting_changed', { what: 'agent can prove', to: prove ? 'on' : 'off' }); return api('/api/allow', { id: a.id, prove }); }} about={T('Only when you tell it that you read the document. It can also take that back when you tell it that it is wrong. You can undo both.', 'Solo cuando le decís que leíste el documento. También puede dejar de darlo por probado cuando le decís que está mal. Podés deshacer las dos cosas.', 'Только когда вы скажете ему, что прочитали документ. Он может и снять подтверждение, если вы скажете, что это ошибка. И то и другое можно отменить.')}>{T('It can mark a parent as proven for me', 'Puede dar a un padre o madre por probado por mí', 'Может отмечать родителя как подтверждённого за меня')}</Tick>}
          <Button variant="plain" data-press="disconnect" className="mt-2" disabled={busy === a.id} onClick={() => { setBusy(a.id); void api('/api/disconnect', { id: a.id }).catch(() => {}).then(again).then(() => setBusy(undefined)); }}>{T('Disconnect', 'Desconectar', 'Отключить')}</Button>
        </div>
      ))}
      {!inTab && <p className="mt-1.5"><Button variant="plain" data-press="how to connect" onClick={() => openWindow((close) => <AgentGuide close={close} />)}>{T('How to connect one', 'Cómo conectar uno', 'Как подключить')}</Button></p>}
      <p className="mt-2"><Button variant="plain" data-press="what changed" onClick={() => openWindow((close) => <Changes close={close} />)}>{T('See what changed, and undo it', 'Ver qué cambió, y deshacerlo', 'Посмотреть и отменить изменения')}</Button></p>
    </>
  );
  return inTab ? <div><h2 className="text-[1.9rem]">{name}</h2>{all}</div> : <Section name={name}>{all}</Section>;
}

function AgentGuide({ close }: { close: () => void }) {
  return <><DialogTitle>{T('Connect your AI', 'Conectar tu IA', 'Подключить ИИ')}</DialogTitle><Steps /><DialogFooter><Button onClick={close}>{t.close}</Button></DialogFooter></>;
}
/** Where the chat is on a computer. Here the person works with their own agent, so this says how to connect it, and who already is. */
export function AgentTab() {
  const n = useStore(app, (x) => x.s?.agents ?? 0), chat = useStore(app, (x) => x.s?.chat), empty = useStore(app, (x) => !Object.keys(x.s?.family.people ?? {}).length);
  if (empty) return <Start />;
  return (
    <>
      {n > 0 && <Agents key={n} inTab />}
      <h2 className={cn('text-[1.9rem]', n > 0 && 'mt-10')}>{n > 0 ? T('Connect another one', 'Conectar otro', 'Подключить ещё одного') : T('Connect your AI', 'Conectá tu IA', 'Подключите ИИ')}</h2>
      {!n && <p className="mt-2 text-soft">{T('Connect Claude (works on the free plan), Cursor, Codex or ChatGPT. It checks unverified dates, researches missing parents with real sources, translates your tree for relatives, and every change can be undone.', 'Conectá Claude (anda con el plan gratis), Cursor, Codex o ChatGPT. Revisa fechas sin fuente, busca padres que faltan con documentos reales, traduce el árbol para tu familia, y cada cambio se puede deshacer.', 'Подключите Claude (работает бесплатно), Cursor, Codex или ChatGPT. Он проверит неподтверждённые даты, поищет неизвестных родителей по документам, переведёт древо для родных, а любое изменение можно отменить.')}</p>}
      <Steps />
      <Searches />
      {!!chat?.length && <Collapsible className="mt-10"><CollapsibleTrigger className="py-1">{T('Your conversation from before', 'Tu conversación de antes', 'Ваш прежний разговор')}</CollapsibleTrigger><CollapsibleContent><div className="mt-3">{chat.map((m, i) => <Message key={i} m={m} />)}</div></CollapsibleContent></Collapsible>}
    </>
  );
}

export function Changes({ close }: { close: () => void }) {
  const [list, again] = useList(async () => (await api<{ changes: Change[] }>('/api/changes')).changes);
  return (
    <>
      <DialogTitle>{T('What changed', 'Qué cambió', 'Что изменилось')}</DialogTitle>
      <Small className="mt-2 mb-3">{T('Everything that changed and who did it, newest first.', 'Todo lo que cambió y quién lo hizo, lo más nuevo primero.', 'Всё, что изменилось, и кто это сделал, сначала новое.')}</Small>
      {typeof list === 'string' && <p>{list}</p>}{!list && '…'}
      {Array.isArray(list) && (list.length ? list.map((c) => <ChangeRow key={c.id} c={c} again={again} />) : <p>{T('Nothing yet.', 'Todavía nada.', 'Пока ничего.')}</p>)}
      <DialogFooter><Button onClick={close}>{t.close}</Button></DialogFooter>
    </>
  );
}
function ChangeRow({ c, again }: { c: Change; again: () => Promise<void> }) {
  const [busy, setBusy] = useState(false), [said, setSaid] = useState(''), did = DID[c.what];
  const undo = () => { setBusy(true); void api('/api/undo', { id: c.id }).then(again, (e: unknown) => { setSaid((e as Error).message); setBusy(false); }); };
  return (
    <div className={cn('border-t py-3', c.undone && 'opacity-60')}>
      <p><b className="font-semibold">{c.by === 'the person' ? T('You', 'Vos', 'Вы') : c.by}</b>: {did ? T(...did) : c.what} <span className="text-[0.9rem] text-soft">{moment(c.at)}</span></p>
      {c.about && <Small className="mt-1">{c.about}</Small>}
      {c.undone ? <Small className="mt-1">{T('Undone', 'Deshecho', 'Отменено')}</Small> : c.can && <p className="mt-1"><Button variant="plain" data-press="undo" size="sm" disabled={busy} onClick={undo}>{T('Undo', 'Deshacer', 'Отменить')}</Button> <span role="alert" className="text-[0.9rem] text-soft">{said}</span></p>}
    </div>
  );
}
