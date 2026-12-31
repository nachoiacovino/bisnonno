'use client';

import { type Ref, useEffectEvent, useImperativeHandle, useRef } from 'react';
import { useExternalSync } from '@/hooks/use-external-sync';
import { drawMap } from '@/lib/map.js';
import { T, tongue } from '@/lib/say';
import type { Family } from '@/lib/types';
import type { Zoomable } from './fan';

/** Where the family lived. lib/map.js draws it from our own outlines, so no map company learns which places are asked for. */
/** among: a map of only some of them. */
export function Chart({ family, picked, onPick, among, ref }: { family: Family; picked: string | null; onPick: (id: string) => void; among?: { people: Set<string>; places: Set<string> }; ref?: Ref<Zoomable> }) {
  const box = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement & Zoomable>(null), pick = useEffectEvent((id: string) => onPick(id));
  useImperativeHandle(ref, () => ({ zoom: (k) => svg.current?.zoom(k), whole: () => svg.current?.whole() }), []);
  useExternalSync(() => {
    const at = drawMap(family as never, { words: { map: T('Map', 'Mapa', 'Карта', 'Mapa', 'Karte') }, tongue: tongue(), picked, among, onPick: (id: string) => pick(id) } as never) as unknown as SVGSVGElement & Zoomable;
    svg.current = at;
    box.current?.replaceChildren(at);
  }, [family, picked, among], 'dom');
  return <div ref={box} className="chart absolute inset-0 min-h-0 overflow-hidden" />;
}
