'use client';

// What the family may know, and what they answered. The app and the family's link show the same one.
import type { ComponentType } from 'react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { T } from '@/lib/say';
import type { Note, Told } from '@/lib/types';
import { Lines, Paragraphs } from './bits';
import { useTree } from './context';

export type Answers = ComponentType<{ on: NonNullable<Note['on']> }>;

/** The first paragraph says what somebody could remember. The rest is for whoever wants to know more. */
function parts(text = '') {
  const [ask, ...rest] = text.split(/\n{2,}/);
  return ask.length > 400 ? { known: text } : { ask, known: rest.join('\n\n') };
}
function Question({ q, Answers }: { q: Told; Answers?: Answers }) {
  const { ask, known } = parts(q.text);
  return (
    <article className="border-t py-5">
      <h3 className="text-[1.3rem] leading-snug">{q.title}</h3>
      {ask && <Lines className="mt-1.5">{ask}</Lines>}
      {known && <Collapsible className="mt-2"><CollapsibleTrigger data-press="about a question" className="py-1 text-soft">{T('What we know so far', 'Lo que sabemos hasta ahora', 'Что мы уже знаем', 'O que sabemos até agora', 'Was wir bisher wissen')}</CollapsibleTrigger><CollapsibleContent><Paragraphs text={known} /></CollapsibleContent></Collapsible>}
      {Answers && <div className="mt-3"><Answers on={{ what: 'question', id: q.id, title: q.title }} /></div>}
    </article>
  );
}
/** Answers: the conversation under each one, where there is somebody to talk to. */
export const Questions = ({ Answers }: { Answers?: Answers }) => useTree().family.questions?.map((q) => <Question key={q.id ?? q.title} q={q} Answers={Answers} />);
