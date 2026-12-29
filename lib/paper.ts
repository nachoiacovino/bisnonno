// The tree on paper: the drawing on the first page, as big as the paper lets it, and then everybody, by generation. The browser prints it, or saves it as a PDF.
import { happened } from './events.js';
import { draw, place } from './fan.js';
import { when } from './plain.js';
import { day, lang, T } from './say';
import type { Family, Happening, Link, Person } from './types';

/** Millimetres, lying down. */
export const PAPERS = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594], Letter: [279.4, 215.9], Tabloid: [431.8, 279.4] } as const;
export type Size = keyof typeof PAPERS;
const EDGE = 10, REST = 26, PX = 96 / 25.4;
/** Printed letters can be smaller than the ones on a screen, so it's laid out bigger than the paper and shrinks. */
const FINE = 1.3;

/** How many generations back the tree goes. */
export const deep = (family: Family) => (place(family as never) as { id: string | null; g: number }[]).reduce((n, s) => (s.id ? Math.max(n, s.g) : n), 0);
const node = (tag: string, props: Record<string, string> = {}, ...kids: (Node | string)[]) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); e.append(...kids); return e; };
const NAMES = () => [T('Where the tree starts', 'Donde empieza el árbol', 'Начало древа'), T('Parents', 'Padres', 'Родители'), T('Grandparents', 'Abuelos', 'Бабушки и дедушки'), T('Great-grandparents', 'Bisabuelos', 'Прабабушки и прадедушки'), T('Great-great-grandparents', 'Tatarabuelos', 'Прапрабабушки и прапрадедушки')];

/** What is known about somebody, in a line. Of somebody who may be alive, only the name, as in the drawing. */
function line(p: Person) {
  const say = (e: Happening | undefined, word: string) => (e?.date || e?.place ? `${e.what ? happened(e as never, lang) : word} ${[when(e.date, lang), e.place].filter(Boolean).join(', ')}` : '');
  const text = p.living ? '' : [say(p.birth, T('Born', 'Nació', 'Рождение:')), say(p.death, T('Died', 'Murió', 'Смерть:'))].filter(Boolean).join('. ');
  return node('li', {}, node('b', {}, p.name), ...(text ? [node('br'), text] : []));
}
function everybody(family: Family, rings: number) {
  const groups: Person[][] = [], seen = new Set<string>();
  for (const s of place(family as never) as { id: string | null; g: number }[]) if (s.id && s.g <= rings && !seen.has(s.id)) { seen.add(s.id); (groups[s.g] ??= []).push(family.people[s.id]); }
  const rest = Object.values(family.people).filter((p) => !seen.has(p.id)).sort((a, b) => a.name.localeCompare(b.name, lang)), names = NAMES();
  const part = (title: string, list: Person[]) => [node('h2', {}, title), node('ul', {}, ...list.map(line))];
  return node('section', { class: 'everybody' }, ...groups.flatMap((g, i) => part(names[i] ?? T(`Generation ${i}`, `Generación ${i}`, `${i}-е поколение`), g)), ...(rest.length ? part(T('Everybody else', 'Los demás', 'Остальные'), rest) : []));
}

/** Puts the pages in the document, where only the printer sees them. unread: how many people have no room for their name. */
export function lay(family: Family, { title, size, rings, all }: { title: string; size: Size; rings: number; all: boolean }) {
  const [w, h] = PAPERS[size], wide = w - EDGE * 2, high = h - EDGE * 2 - REST, told = family.links.some((l) => l.said || l.checked || l.grade === 'proven');
  // Stripes tell what is sure from what isn't. When nobody has said, everything would be striped, so it goes in plain colours and the foot says it.
  const svg = draw(family as never, { still: true, rings, words: { tree: title }, grade: (l: Link) => (told ? l.said ?? l.grade : 'proven') } as never) as unknown as SVGSVGElement & { write: () => number };
  const note = told ? T('Striped: probable. Dotted: nobody yet.', 'Rayado: probable. Punteado: todavía nadie.', 'Полоски: вероятно. Точки: пока никого.') : T('From the file. Nobody has checked it here. Dotted: nobody yet.', 'Del archivo. Acá nadie lo revisó. Punteado: todavía nadie.', 'Из файла, здесь не проверено. Точки: пока никого.');
  const paper = node('div', { id: 'on-paper', 'aria-hidden': 'true', style: `width:${wide * PX * FINE}px` },
    node('style', {}, `@page{size:${w}mm ${h}mm;margin:${EDGE}mm}#on-paper .fan{height:${high * PX * FINE}px}@media print{#on-paper .fan{height:${high}mm}}`),
    node('h1', {}, title), node('div', { class: 'fan' }, svg), node('p', { class: 'foot' }, node('span', {}, note), node('span', {}, `${day(new Date().toISOString())} · bisnonno.com`)),
    ...(all ? [everybody(family, rings)] : []));
  document.querySelector('#on-paper')?.remove();
  document.body.prepend(paper);
  return { unread: svg.write(), away: () => paper.remove() };
}
