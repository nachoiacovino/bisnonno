'use client';

// An agent asks to come in. The person sees who it says it is and where it goes back to, and chooses what it may do.
import { type FormEvent, type ReactNode, useRef, useState } from 'react';
import { DoorPage, GoogleButton, OtherLanguages } from '@/components/app/door';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Small } from '@/components/tree/bits';
import { useExternalSync } from '@/hooks/use-external-sync';
import { useCounting } from '@/hooks/use-counting';
import { counted, countAs } from '@/lib/browser';
import { agentOf } from '@/lib/counting.js';
import { inApp as T, sayIn } from '@/lib/say';
import type { Lang } from '@/lib/types';
import { lang as chosen } from '@/lib/words.js';

interface Asked { id: string; name: string; host?: string; known?: string; wants: string[] }
interface Question { asked?: Asked; email?: string; shared?: boolean }
async function ask<V>(body?: unknown): Promise<V> {
  const r = await fetch('/api/app/ask/', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined), j = (await r.json().catch(() => ({}))) as V & { message?: string };
  if (!r.ok) throw new Error(j.message ?? 'failed');
  return j;
}
type Step = 'asking' | 'question' | 'old' | 'yes' | 'no' | 'broken';
const h1 = 'mb-4 text-[2.6rem]', B = ({ children }: { children: ReactNode }) => <b className="font-semibold">{children}</b>;
const ToTree = () => <p className="mt-3"><a className="underline underline-offset-[0.2em] hover:text-stamp" href="/app/">{T('Go to my tree', 'Ir a mi árbol', 'К моему древу')}</a></p>;

export default function Connect() {
  const [q, setQ] = useState<Question>({}), [step, setStep] = useState<Step>('asking');
  useExternalSync(() => {
    sayIn(chosen as Lang);
    document.documentElement.lang = chosen;
    void ask<Question>().then((x) => { setQ(x); setStep(x.asked ? 'question' : 'old'); }, (e: unknown) => { console.error(e); setStep('broken'); });
  }, [], 'servidor');
  useCounting();
  // Whoever starts from their agent and stops here is somebody who wanted to connect it.
  useExternalSync(() => {
    if (step === 'asking') return;
    countAs('connect', !!q.email);
    if (step !== 'no') counted('agent_question', { step: step === 'question' ? (q.email ? 'asked' : 'sign in first') : ({ old: 'expired', broken: 'failed', yes: 'done' } as const)[step], agent: agentOf(q.asked?.name) });
  }, [step, q], 'servidor');
  if (step === 'asking') return <DoorPage>{null}</DoorPage>;
  if (step === 'question' && q.asked) return <DoorPage><Asks asked={q.asked} email={q.email} shared={q.shared} done={setStep} /></DoorPage>;
  if (step === 'broken') return <DoorPage><h1 className={h1}>{T('It didn\'t work', 'No funcionó', 'Не получилось')}</h1><p>{T('Try again in a minute.', 'Probá en un minuto.', 'Попробуйте через минуту.')}</p><ToTree /></DoorPage>;
  if (step === 'old') return <DoorPage><h1 className={h1}>{T('Start again from your agent', 'Empezá de nuevo desde tu agente', 'Начните заново из вашего агента')}</h1><p>{T('This question has expired, or it was already answered. Nothing was connected.', 'Esta pregunta venció, o ya la contestaste. No se conectó nada.', 'Этот запрос устарел или на него уже ответили. Ничего не подключено.')}</p><ToTree /></DoorPage>;
  if (step === 'yes') return <DoorPage><h1 className={h1}>{T('Connected', 'Conectado', 'Подключено')}</h1><p>{T('Go back to your agent and tell it:', 'Volvé a tu agente y decile:', 'Вернитесь к агенту и напишите ему:')}</p><p className="my-3 bg-sheet px-3 py-2.5">{T('"Open my tree in Bisnonno and tell me what we can do."', '"Abrí mi árbol en Bisnonno y decime qué podemos hacer."', '«Открой моё древо в Bisnonno и скажи, что мы можем сделать».')}</p><p>{T('If your tree is empty, it asks you for the one you already have, or who you remember.', 'Si tu árbol está vacío, te pide el que ya tenés, o te pregunta a quién recordás.', 'Если древо пустое, он попросит готовое или спросит, кого вы помните.')}</p><ToTree /></DoorPage>;
  return <DoorPage><h1 className={h1}>{T('Not connected', 'No se conectó', 'Не подключено')}</h1><p>{T('You can close this page and go back to your agent.', 'Podés cerrar esta página y volver a tu agente.', 'Можно закрыть эту страницу и вернуться к агенту.')}</p><ToTree /></DoorPage>;
}

const Choice = ({ box, title, children }: { box: ReactNode; title: string; children: ReactNode }) => <Label className="mb-3 flex cursor-pointer items-start gap-3 font-normal">{box}<span><B>{title}</B><br /><span className="text-[0.9rem] text-soft">{children}</span></span></Label>;
function Asks({ asked, email, shared, done }: { asked: Asked; email?: string; shared?: boolean; done: (s: Step) => void }) {
  const form = useRef<HTMLFormElement>(null), [busy, setBusy] = useState(false), writes = asked.wants.includes('write');
  const decide = async (ok: boolean) => {
    if (!form.current) return;
    const f = new FormData(form.current), can = [f.get('do') === 'write' && 'write', f.get('prove') && 'prove', f.get('family') && 'family'].filter(Boolean);
    setBusy(true);
    try { const { to } = await ask<{ to: string }>({ id: asked.id, ok, can }); location.href = to; if (!to.startsWith('http') || ok) setTimeout(() => done(ok ? 'yes' : 'no'), 1500); } catch (e) { console.error(e); done('old'); }
  };
  const trust = (
    <div className="mb-4 bg-sheet px-3 py-2.5">
      <p>{T('It calls itself ', 'Dice llamarse ', 'Называет себя ')}<B>{asked.name}</B>{asked.known && <>{T(', and that comes from ', ', y eso lo dice ', ', источник: ')}<B>{asked.known}</B></>}. {T('When you accept, you go back to ', 'Si aceptás, volvés a ', 'После согласия вы вернётесь: ')}<B>{asked.host ?? T('a program on this computer', 'un programa de esta computadora', 'программе на этом компьютере')}</B>.</p>
      <Small className="mt-1.5">{T('Did you start this just now from your agent? If you didn\'t, say no: somebody may be trying to get in.', '¿Lo empezaste vos recién desde tu agente? Si no, decí que no: alguien puede estar tratando de entrar.', 'Вы сами только что начали это из своего агента? Если нет, откажитесь: возможно, кто-то пытается войти.')}</Small>
    </div>
  );
  const others = <Small className="mt-4"><OtherLanguages /></Small>;
  if (!email) return <><h1 className={h1}>{T(`Connect ${asked.name} to your tree`, `Conectar ${asked.name} con tu árbol`, `Подключить ${asked.name} к вашему древу`)}</h1>{trust}<p>{T('First come in, so it knows which tree is yours.', 'Primero entrá, así sabe cuál es tu árbol.', 'Сначала войдите, чтобы было ясно, какое древо ваше.')}</p><GoogleButton />{others}</>;
  return (
    <>
      <h1 className={h1}>{T(`Connect ${asked.name} to your tree?`, `¿Conectar ${asked.name} con tu árbol?`, `Подключить ${asked.name} к вашему древу?`)}</h1>
      {trust}
      <form ref={form} onSubmit={(e: FormEvent) => { e.preventDefault(); void decide(true); }}>
        <RadioGroup name="do" defaultValue={writes ? 'write' : 'read'} aria-label={T('What it can do', 'Qué puede hacer', 'Что ему можно')} className="gap-0">
          {writes && <Choice box={<RadioGroupItem value="write" className="mt-0.5" />} title={T('Read and change', 'Leer y cambiar', 'Читать и изменять')}>{T('It can add people, sources, places, photos and stories, and correct them. Every change is written down and you can undo it. On its own it never marks a parent as proven.', 'Puede agregar personas, fuentes, lugares, fotos e historias, y corregirlas. Cada cambio queda anotado y lo podés deshacer. Por su cuenta nunca da a un padre o madre por probado.', 'Может добавлять и исправлять людей, источники, места, фото и истории. Каждое изменение записывается, и его можно отменить. Сам он никогда не отмечает родителя как подтверждённого.')}</Choice>}
          <Choice box={<RadioGroupItem value="read" className="mt-0.5" />} title={T('Only read', 'Solo leer', 'Только читать')}>{T('It sees the tree and the scans, and changes nothing.', 'Ve el árbol y los documentos, y no cambia nada.', 'Видит древо и документы и ничего не меняет.')}</Choice>
        </RadioGroup>
        {writes && <Choice box={<Checkbox name="prove" value="1" className="mt-0.5" />} title={T('Also mark a parent as proven when I say so', 'También dar a un padre o madre por probado cuando yo lo diga', 'Ещё и отмечать родителя как подтверждённого с моих слов')}>{T('Only after you tell it that you read the document. It can also take that back when you say it is wrong. Without this, you do both yourself on the page.', 'Solo después de que le digas que leíste el documento. También puede dejar de darlo por probado cuando le digas que está mal. Sin esto, hacés las dos cosas vos en la página.', 'Только после того, как вы скажете, что прочитали документ. Он может и снять подтверждение, если вы скажете, что это ошибка. Без этого вы делаете и то и другое сами на странице.')}</Choice>}
        {asked.wants.includes('family') && <Choice box={<Checkbox name="family" value="1" className="mt-0.5" />} title={T('Also the page you share with your family', 'También la página que compartís con tu familia', 'Ещё и страница, которой вы делитесь с семьёй')}>{T('It can read the comments, answer them and update what they see. That page is encrypted: our server opens it with the key your account keeps. It can\'t delete it. Without this, the page still follows your tree, but the agent doesn\'t see the comments.', 'Puede leer los comentarios, responderlos y actualizar lo que ven. Esa página está cifrada: nuestro servidor la abre con la llave que guarda tu cuenta. No la puede borrar. Sin esto, la página igual sigue a tu árbol, pero el agente no ve los comentarios.', 'Может читать комментарии, отвечать на них и обновлять то, что видит семья. Эта страница зашифрована: наш сервер открывает её ключом, который хранится в вашем аккаунте. Удалить её агент не может. Без этого страница всё равно обновляется вместе с древом, но комментариев агент не видит.')}{!shared && T(' You haven\'t shared one yet.', ' Todavía no compartiste ninguna.', ' Пока вы ничем не поделились.')}</Choice>}
        <Small className="mb-3">{T('What it reads goes to the company that makes it. Of living people it only sees the name, the sex and their place in the family.', 'Lo que lea le llega a la empresa que lo hace. De la gente viva solo ve el nombre, el sexo y su lugar en la familia.', 'То, что он читает, получает компания, которая его делает. О живых людях он видит только имя, пол и место в семье.')}</Small>
        <div className="flex items-center gap-4"><Button type="submit" disabled={busy}>{T('Connect', 'Conectar', 'Подключить')}</Button><Button variant="plain" disabled={busy} onClick={() => void decide(false)}>{T('No', 'No', 'Нет')}</Button></div>
      </form>
      <Small className="mt-6">{T('You are ', 'Sos ', 'Вы вошли как ')}{email}. {T('You can disconnect it whenever you want in Settings.', 'Lo podés desconectar cuando quieras en Ajustes.', 'Отключить его можно в любой момент в настройках.')}</Small>{others}
    </>
  );
}
