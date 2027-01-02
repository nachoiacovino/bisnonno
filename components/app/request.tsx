'use client';

// Something for the person to do. A letter or a message comes already written: they send it from their own email, copy it, or let their agent do it.
import { Fragment, type ReactNode } from 'react';
import { cn } from 'cn';
import { Button, buttonVariants } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Lines, Small, Web } from '@/components/tree';
import { CopyButton } from '@/components/windows';
import { gmail, mailto, whatsapp } from '@/lib/letter';
import { when } from '@/lib/plain.js';
import { inApp as T, lang } from '@/lib/say';
import type { Task } from '@/lib/types';
import { Rich } from './chat';
import { api, go, host, t } from './state';
import { Code } from './steps';

const set = (x: Task, now: { done?: boolean; sent?: boolean }) => go(api('/api/task', { id: x.id, ...now }));
/** What only they know stands out, so nobody sends it empty. */
const Blanks = ({ text }: { text: string }) => text.split(/(\[[^\][\n]{2,80}\])/).map((part, i) => <Fragment key={i}>{i % 2 ? <mark className="bg-wash px-0.5 text-ink">{part}</mark> : part}</Fragment>);
const blank = (x: Task) => /\[[^\][\n]{2,80}\]/.test(`${x.subject ?? ''} ${x.message ?? ''}`);
const Row = ({ name, copy, children }: { name: string; copy: string; children: ReactNode }) => <div className="flex items-baseline gap-3 border-b px-3.5 py-2"><dt className="w-16 flex-none text-[0.9rem] text-soft">{name}</dt><dd className="min-w-0 flex-1">{children}</dd><CopyButton value={copy} /></div>;

function Sheet({ x }: { x: Task }) {
  if (x.kind !== 'letter') return <blockquote className="mb-3 bg-sheet px-3.5 py-3 whitespace-pre-line"><Blanks text={x.message ?? ''} /></blockquote>;
  return (
    <div className="mb-3 border bg-card">
      <dl>
        <Row name={T('To', 'Para', 'Кому')} copy={x.to ?? x.to_name ?? ''}>{x.to_name}{x.to && <span className="block text-[0.9rem] text-soft">{x.to}</span>}</Row>
        <Row name={T('Subject', 'Asunto', 'Тема')} copy={x.subject ?? ''}><Blanks text={x.subject ?? ''} /></Row>
      </dl>
      <p className="px-3.5 py-3 whitespace-pre-line"><Blanks text={x.message ?? ''} /></p>
    </div>
  );
}

/** Send it, copy it, and say how it went. */
function Buttons({ x, ready }: { x: Task; ready: boolean }) {
  const letter = x.kind === 'letter', mail = ready && (!letter || !!x.to), g = letter && mail ? gmail(x) : null, finish = x.done ? t.undone : x.sent ? T('They answered', 'Contestaron', 'Ответ пришёл') : t.done;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {mail && <a data-press="email it" href={mailto(x)} className={buttonVariants({ variant: letter ? 'default' : 'line' })}>{T('Open in my email', 'Abrir en mi email', 'Открыть в моей почте')}</a>}
      {ready && !letter && <span data-press="email it"><Web href={whatsapp(x)}>WhatsApp</Web></span>}
      {g && <span data-press="email it"><Web href={g}>Gmail</Web></span>}
      {x.url && !x.sent && <span data-press="open site"><Web href={x.url}>{t.openSite}</Web></span>}
      {ready && <span data-press="copy letter"><CopyButton value={x.message ?? ''}>{letter ? T('Copy the text', 'Copiar el texto', 'Скопировать текст') : undefined}</CopyButton></span>}
      {ready && <Button variant="plain" data-press="i sent it" onClick={() => set(x, { sent: true })}>{T('I sent it', 'Ya lo envié', 'Отправлено')}</Button>}
      {(!ready || !letter) && <Button variant="plain" data-press="task done" onClick={() => set(x, { done: !x.done })}>{finish}</Button>}
      {x.sent && !x.done && <Button variant="plain" onClick={() => set(x, { sent: false })}>{x.message ? T('I didn\'t send it', 'No lo envié', 'Я не отправлял') : T('Back to list', 'Volver a pendientes', 'Вернуть в список')}</Button>}
    </div>
  );
}

/** What to do goes first. When there is a lot more to know, it stays folded. */
function Details({ text }: { text: string }) {
  const [what, ...more] = text.split(/\n{2,}/), rest = more.map((p, i) => <p key={i} className="mb-3 whitespace-pre-line"><Rich text={p} /></p>);
  return <><p className="mb-3 whitespace-pre-line"><Rich text={what} /></p>{more.join('').length > 300 ? <Collapsible className="mb-3"><CollapsibleTrigger data-press="about a task" className="py-1 text-soft">{T('Where to look, and what we know', 'Dónde mirar, y qué sabemos', 'Где искать и что уже известно')}</CollapsibleTrigger><CollapsibleContent><div className="mt-2">{rest}</div></CollapsibleContent></Collapsible> : rest}</>;
}
export function Request({ x }: { x: Task }) {
  const letter = x.kind === 'letter', ready = !!x.message && !x.sent && !x.done;
  return (
    <article className={cn('border-t py-[1.1rem] [overflow-wrap:anywhere]', x.done && 'opacity-60')}>
      <h3 className="mb-1.5 text-[1.3rem]">{x.title}</h3>
      {x.sent && !x.done && <Small className="mb-2">{T(`Sent on ${when(x.sent, lang)}. When they answer, give it to your AI: it can read it and add what it says.`, `Enviado el ${when(x.sent, lang)}. Cuando contesten, dáselo a tu IA: puede leerlo y sumar lo que dice.`, `Отправлено ${when(x.sent, lang)}. Когда придёт ответ, передайте его своему ИИ: он прочитает и добавит то, что там сказано.`)}</Small>}
      {x.details && <Details text={x.details} />}
      {x.message && (x.sent || x.done ? <Collapsible className="mb-2"><CollapsibleTrigger className="py-1">{T('What you sent', 'Lo que enviaste', 'Что вы отправили')}</CollapsibleTrigger><CollapsibleContent><Sheet x={x} /></CollapsibleContent></Collapsible> : <Sheet x={x} />)}
      {ready && blank(x) && <p className="mb-2">{T('Fill in what\'s in [brackets] before you send it.', 'Completá lo que está entre [corchetes] antes de enviarlo.', 'Перед отправкой заполните то, что в [скобках].')}</p>}
      {x.translation && <Collapsible className="mb-2"><CollapsibleTrigger className="py-1">{t.show}</CollapsibleTrigger><CollapsibleContent><Lines>{x.translation}</Lines></CollapsibleContent></Collapsible>}
      {letter && x.to && x.found && <Small className="mb-3">{T('Where the address comes from', 'De dónde sale la dirección', 'Откуда адрес')}: <Rich text={x.found} /></Small>}
      {!x.done && !x.sent && x.kind === 'open' && <Small className="mb-2">{t.back}</Small>}
      <Buttons x={x} ready={ready} />
      {ready && letter && host.online && (
        <Collapsible className="mt-2"><CollapsibleTrigger data-press="let ai send it" className="py-1">{T('Let your AI send it', 'Que lo envíe tu IA', 'Пусть отправит ваш ИИ')}</CollapsibleTrigger><CollapsibleContent>
          <p>{T('If your email is connected to it, tell it:', 'Si tiene conectado tu email, decile:', 'Если к нему подключена ваша почта, напишите ему:')}</p>
          <Code text={T(`Send the letter ${x.id} from my Bisnonno list with my email. Show me the final text first.`, `Enviá la carta ${x.id} de mi lista de Bisnonno con mi email. Primero mostrame el texto final.`, `Отправь письмо ${x.id} из моего списка в Bisnonno с моей почты. Сначала покажи мне готовый текст.`)} />
        </CollapsibleContent></Collapsible>
      )}
    </article>
  );
}
