'use client';

import { type Ref, useEffectEvent, useImperativeHandle, useRef } from 'react';
import { useExternalSync } from '@/hooks/use-external-sync';
import { draw } from '@/lib/fan.js';
import type { Family, Link } from '@/lib/types';

export interface Zoomable { zoom: (k: number) => void; whole: () => void }
type Drawing = SVGSVGElement & Zoomable;

export type FanWords = Record<'tree' | 'proven' | 'family' | 'probable' | 'lead', string>;

/** The tree as a half circle. lib/fan.js draws it, and choosing somebody only changes that seat: a big tree has thousands. */
export function Fan({ family, picked, words, grade, onPick, ref, className }: { family: Family; picked: string | null; words: FanWords; grade?: (l: Link) => string; onPick: (id: string) => void; ref?: Ref<Zoomable>; className?: string }) {
  const box = useRef<HTMLDivElement>(null), svg = useRef<Drawing>(null);
  const pick = useEffectEvent((id: string) => onPick(id)), graded = useEffectEvent((l: Link) => (grade ? grade(l) : l.grade));
  useImperativeHandle(ref, () => ({ zoom: (k) => svg.current?.zoom(k), whole: () => svg.current?.whole() }), []);
  useExternalSync(() => {
    const at = draw(family as never, { words, onPick: (id: string) => pick(id), picked: undefined, grade: (l: Link) => graded(l) } as never) as unknown as Drawing;
    svg.current = at;
    box.current?.replaceChildren(at);
  }, [family, words], 'dom');
  useExternalSync(() => {
    const all = box.current?.querySelectorAll<SVGGElement>('.seat') ?? [];
    for (const seat of all) seat.classList.toggle('on', seat.dataset.id === picked);
    // oxlint-disable-next-line react/exhaustive-deps -- a new drawing has new seats, so the chosen one is marked again
  }, [family, words, picked], 'dom');
  return <div ref={box} className={className ?? 'fan min-h-0 min-w-0'} />;
}
