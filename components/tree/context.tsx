'use client';

import { createContext, use } from 'react';
import type { Family, Picture, Source } from '@/lib/types';

/** What the screens of a tree need to know. The app and the shared tree each give their own. */
export interface TreeView {
  family: Family;
  /** Opens somebody. */
  see: (id: string) => void;
  /** Opens a place on the map. Without a map, places are only text. */
  place?: (at: string) => void;
  /** Where a picture is. In a shared tree it's locked, so it takes a moment. */
  open: (p: Picture) => string | Promise<string>;
  /** A picture, big. list is where it was opened from. */
  look: (list: Picture[], i: number) => void;
  /** A source's name, in the reader's language. */
  title: (s: Source) => string;
  says: (s: Source) => string | undefined;
}
const Context = createContext<TreeView | null>(null);
export const TreeProvider = Context;
export function useTree() {
  const v = use(Context);
  if (!v) throw new Error('This has to be inside a tree');
  return v;
}
