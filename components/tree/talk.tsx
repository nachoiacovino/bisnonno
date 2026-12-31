'use client';

// Conversations about the tree, the same for the family and for whoever keeps it.
import { type FormEvent, type ReactNode, useId, useState } from 'react';
import { cn } from 'cn';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { typed } from '@/lib/browser';
import { relation } from '@/lib/kin.js';
import { whoIs } from '@/lib/people';
import { day, lang, T } from '@/lib/say';
import { sameThing, type Thread, threads } from '@/lib/talk.js';
import type { Family, NewNote, Note, Person } from '@/lib/types';
import { Lines, Small } from '.';
import { useTree } from './context';

/** Who is writing here, and how what they write is sent. */
export interface Speaker {
  /** Themselves in the tree, once they said so. */
  me?: Person;
  /** The name they used last time. */
  name: string;
  /** Whoever keeps the tree settles conversations. */
  keeps: boolean;
  /** Opens "who are you?". */
  ask?: () => void;
  write: (n: NewNote) => Promise<unknown>;
  drop: (n: Note) => Promise<unknown>;
  mine: (n: Note) => boolean;
  say: (e: unknown) => string;
}

const quiet = 'text-[0.9rem] text-soft';
/** How somebody is related to whoever is reading. */
const kin = (family: Family, me: Person | undefined, p?: Person) => (me && p && p !== me ? (relation(family as never, me.id, p.id, lang) as string | null) : null);

function Words({ n, by, first }: { n: Note; by: Speaker; first?: Thread }) {
  const { family } = useTree(), [busy, setBusy] = useState(false), [error, setError] = useState(''), who = whoIs(family, n.who), how = kin(family, by.me, who);
  return (
    <div>
      <p><b className="font-semibold">{n.name}</b>{n.agent && <span className={quiet}> ({T('an AI helping with the tree', 'una IA que ayuda con el árbol', 'ИИ, который помогает с древом', 'uma IA que ajuda com a árvore', 'eine KI, die beim Stammbaum hilft')})</span>}{n.own && !n.agent && <span className={quiet}> ({T('keeps this tree', 'lleva este árbol', 'ведёт это древо', 'cuida desta árvore', 'pflegt diesen Stammbaum')})</span>} <span className={quiet}>{[how, day(n.at)].filter(Boolean).join(' · ')}</span>{first?.fix && <Badge variant="lead" className="ml-2">{T('Something is wrong', 'Hay algo mal', 'Здесь ошибка', 'Há algo errado', 'Etwas stimmt nicht')}</Badge>}{first?.done && <Badge variant="proven" className="ml-2">{T('Settled', 'Resuelto', 'Решено', 'Resolvido', 'Erledigt')}</Badge>}</p>
      <Lines className="my-1">{n.text}</Lines>
      {(by.keeps || by.mine(n)) && <Button variant="plain" size="sm" disabled={busy} onClick={() => { setBusy(true); void by.drop(n).catch((e: unknown) => { setError(by.say(e)); setBusy(false); }); }}>{T('Delete', 'Borrar', 'Удалить', 'Apagar', 'Löschen')}</Button>}
      {error && <span role="alert" className={cn(quiet, 'ml-2')}>{error}</span>}
    </div>
  );
}

/** What somebody writes, and as whom. fix: they can say that something is wrong. */
export function TalkForm({ by, about, on, to, label, hint, fix = false, onSent }: { by: Speaker; about?: string | null; on?: Note['on']; to?: string; label: string; hint?: string; fix?: boolean; onSent?: () => void }) {
  const id = useId(), known = by.me?.name ?? by.name, [other, setOther] = useState(!known), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const send = async (form: HTMLFormElement, settle: boolean) => {
    const text = typed(form, 'text'), name = other ? typed(form, 'name') : known;
    if (!name || (!text && !settle)) return;
    setBusy(true); setError('');
    const is = settle ? 'done' : fix && new FormData(form).get('fix') ? 'fix' : undefined;
    try { await by.write({ name, text, person: about ?? null, ...(on && { on }), ...(to && { to }), ...(is && { is }), ...(by.me && !other && { who: by.me.ref ?? by.me.id }) }); form.reset(); setOther(false); onSent?.(); } catch (e) { setError(by.say(e)); }
    setBusy(false);
  };
  return (
    <form onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); void send(e.currentTarget, false); }} className="mt-3 grid justify-items-start gap-2.5">
      <div className="w-full"><Label htmlFor={`${id}t`}>{label}</Label><Textarea id={`${id}t`} name="text" rows={3} maxLength={2000} required={!to || !by.keeps} autoFocus={!!to} placeholder={hint} /></div>
      {fix && <Label className="flex items-center gap-2.5 font-normal"><Checkbox name="fix" value="1" />{T('Something here is wrong', 'Acá hay algo mal', 'Здесь есть ошибка', 'Aqui há algo errado', 'Hier stimmt etwas nicht')}</Label>}
      {other ? <div className="w-full"><Label htmlFor={`${id}n`}>{T('Your name', 'Tu nombre', 'Ваше имя', 'Seu nome', 'Dein Name')}</Label><Input id={`${id}n`} name="name" maxLength={60} required defaultValue={by.name} /></div>
        : <p className={quiet}>{T('You write as ', 'Escribís como ', 'Вы пишете как ', 'Você escreve como ', 'Du schreibst als ')}<b className="font-semibold">{known}</b>. <Button variant="plain" size="sm" onClick={() => (by.ask ? by.ask() : setOther(true))}>{T('It isn\'t me', 'No soy yo', 'Это не я', 'Não sou eu', 'Das bin ich nicht')}</Button></p>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="submit" disabled={busy}>{T('Send', 'Enviar', 'Отправить', 'Enviar', 'Senden')}</Button>
        {to && by.keeps && <Button variant="line" disabled={busy} onClick={(e) => { const { form } = e.currentTarget as HTMLButtonElement; if (form) void send(form, true); }}>{T('Send and mark as settled', 'Enviar y dar por resuelto', 'Отправить и отметить решённым', 'Enviar e marcar como resolvido', 'Senden und als erledigt markieren')}</Button>}
      </div>
      <p role="alert" className={quiet}>{error}</p>
    </form>
  );
}

const THING = () => ({ picture: T('About the picture', 'Sobre la imagen', 'Об изображении', 'Sobre a imagem', 'Zum Bild'), place: T('About the place', 'Sobre el lugar', 'О месте', 'Sobre o lugar', 'Zum Ort'), story: T('About the story', 'Sobre la historia', 'Об истории', 'Sobre a história', 'Zur Geschichte'), question: T('Answer to', 'Respuesta a', 'Ответ на вопрос', 'Resposta a', 'Antwort auf') });
/** What it's called now, in the reader's language. Whoever wrote may have read it in another one. */
const called = (family: Family, on: NonNullable<Note['on']>) => (on.what === 'question' ? family.questions : on.what === 'story' ? family.stories : undefined)?.find((x) => x.id && x.id === on.id)?.title ?? on.title;
/** One conversation. named: says what it's about, where it isn't plain to see. */
export function Conversation({ t, by, named = false }: { t: Thread; by: Speaker; named?: boolean }) {
  const { family, see } = useTree(), [open, setOpen] = useState(false), [all, setAll] = useState(t.answers.length <= 6), p = whoIs(family, t.first.person), { on } = t.first;
  return (
    <article className="border-t py-3 [overflow-wrap:anywhere]">
      {named && p && <h3 className="mb-1 text-[1.3rem]"><Button variant="plain" onClick={() => see(p.id)}>{p.name}</Button></h3>}
      {named && on && <p className={cn(quiet, 'mb-1')}>{THING()[on.what]}: {called(family, on)}</p>}
      <Words n={t.first} by={by} first={t} />
      {t.answers.length > 0 && (all ? <div className="mt-2 grid gap-2.5 border-l-2 pl-3.5">{t.answers.map((n) => <Words key={n.id} n={n} by={by} />)}</div> : <p className="mt-1"><Button variant="plain" size="sm" onClick={() => setAll(true)}>{T(`See the answers (${t.answers.length})`, `Ver las respuestas (${t.answers.length})`, `Ответы (${t.answers.length})`, `Ver as respostas (${t.answers.length})`, `Antworten ansehen (${t.answers.length})`)}</Button></p>)}
      {open ? <TalkForm by={by} to={t.id} about={t.first.person} label={T('Your answer', 'Tu respuesta', 'Ваш ответ', 'Sua resposta', 'Deine Antwort')} onSent={() => { setOpen(false); setAll(true); }} /> : <p className="mt-2"><Button variant="line" size="sm" className="px-3 py-1.5" onClick={() => setOpen(true)}>{T('Answer', 'Responder', 'Ответить', 'Responder', 'Antworten')}</Button></p>}
    </article>
  );
}

/** What was said about somebody, or about a picture, a place or a story, and room to say more. */
export function TalkAbout({ notes, by, p, on, open = false }: { notes: Note[]; by: Speaker; p?: Person; on?: Note['on']; open?: boolean }) {
  const { family } = useTree(), [write, setWrite] = useState(open), asked = on?.what === 'question', list = threads(notes).filter((t) => (on ? sameThing(t.first.on, on) : p && !t.first.on && whoIs(family, t.first.person) === p));
  return (
    <>
      {list.map((t) => <Conversation key={t.id} t={t} by={by} />)}
      {write ? <TalkForm by={by} about={p ? p.ref ?? p.id : null} on={on} fix={!asked} label={p ? T('Do you know something about them?', '¿Sabés algo de esta persona?', 'Знаете что-нибудь об этом человеке?', 'Você sabe algo sobre esta pessoa?', 'Weißt du etwas über diese Person?') : T('What do you know about this?', '¿Qué sabés de esto?', 'Что вы об этом знаете?', 'O que você sabe sobre isto?', 'Was weißt du darüber?')} hint={asked ? T('Even a little helps: a name, a town, who told you…', 'Aunque sea poco, sirve: un nombre, un pueblo, quién te lo contó…', 'Пригодится даже мелочь: имя, город, кто рассказал…', 'Mesmo pouco ajuda: um nome, uma cidade, quem contou…', 'Auch wenig hilft: ein Name, ein Ort, wer es erzählt hat…') : T('A story, a date, a mistake…', 'Una historia, una fecha, un error…', 'История, дата, ошибка…', 'Uma história, uma data, um erro…', 'Eine Geschichte, ein Datum, ein Fehler…')} onSent={() => setWrite(open)} /> : <p className="mt-3">{asked && !by.keeps ? <Button variant="line" data-press="answer question" onClick={() => setWrite(true)}>{T('I know something', 'Yo sé algo', 'Я что-то знаю', 'Eu sei algo', 'Ich weiß etwas')}</Button> : <Button variant="line" size="sm" className="px-3 py-1.5" onClick={() => setWrite(true)}>{T('Comment', 'Comentar', 'Комментировать', 'Comentar', 'Kommentieren')}</Button>}</p>}
    </>
  );
}

/** All of them, the ones that wait first. empty: what to say when nobody has written. */
export function AllTalk({ notes, by, empty }: { notes: Note[]; by: Speaker; empty: ReactNode }) {
  const list = threads(notes), wait = list.filter((t) => !t.done), done = list.filter((t) => t.done);
  if (!list.length) return empty;
  return (
    <>
      {wait.length ? wait.map((t) => <Conversation key={t.id} t={t} by={by} named />) : <Small className="mb-3">{T('Nothing is waiting for an answer.', 'Nada espera respuesta.', 'Всё отвечено.', 'Nada espera resposta.', 'Nichts wartet auf eine Antwort.')}</Small>}
      {done.length > 0 && <Collapsible className="mt-4 border-t pt-2"><CollapsibleTrigger className="py-1">{T(`Settled (${done.length})`, `Resueltos (${done.length})`, `Решённые (${done.length})`, `Resolvidos (${done.length})`, `Erledigt (${done.length})`)}</CollapsibleTrigger><CollapsibleContent>{done.map((t) => <Conversation key={t.id} t={t} by={by} named />)}</CollapsibleContent></Collapsible>}
    </>
  );
}
