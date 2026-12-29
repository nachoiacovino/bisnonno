import type { Family, Lang, NewNote, Note } from './types';

export const PAGES: Record<Lang, string> = { en: '/tree/', es: '/es/arbol/', ru: '/ru/drevo/', pt: '/pt/arvore/', de: '/de/stammbaum/' };

/** A shared tree, opened. lib/vault.js does the locking. */
export interface Shared {
  id: string; key: string; owner?: string;
  link(base: string, more?: { owner?: boolean }): string;
  open(): Promise<{ value: { title: string; data: Family; kept?: boolean; account?: boolean }; notes: Note[] }>;
  notes(): Promise<Note[]>;
  note(n: NewNote, writer: string): Promise<{ id: string }>;
  unnote(id: string, writer: string): Promise<unknown>;
  replace(value: { title: string; data: Family; kept?: boolean; account?: boolean }): Promise<unknown>;
  addPicture(url: string): Promise<string>;
  picture(name: string): Promise<string>;
  remove(): Promise<unknown>;
}
