// The picture and the words that show when somebody sends a link in a chat.
import { at } from './langs.js';
import type { Said } from './say';
import type { Lang } from './types';

const SIZE = { width: 1200, height: 630 }, pick = (lang: Lang) => (...all: Said) => all[at(lang)];
/** The website's picture. Chats keep a picture for weeks, so after drawing it again the number has to change. */
export const siteCard = (lang: 'en' | 'es') => ({ url: `/og-${lang}.png?v=2`, ...SIZE, alt: { en: 'Bisnonno. Find the people you come from. A family tree drawn as a fan.', es: 'Bisnonno. Encontrá a la gente de la que venís. Un árbol familiar en forma de abanico.' }[lang] });

/**
 * A family's link is the address of /tree/ with the key after the #, which never reaches us. So whoever gets one in a chat sees the card of that page,
 * the same for every family. It speaks to them, and it's also true for somebody who comes with a file.
 */
export const treeCard = (lang: Lang) => {
  const T = pick(lang);
  return {
    title: T('Come and see your family tree', 'Vení a ver tu árbol familiar', 'Посмотрите своё семейное древо', 'Venha ver sua árvore genealógica', 'Schau dir deinen Stammbaum an'),
    description: T('Look around, and write what you remember about anybody in it. It opens right here, without an account.', 'Recorrelo y escribí lo que recuerdes de cualquiera. Se abre acá mismo, sin cuenta.', 'Посмотрите, кто в нём есть, и напишите, что помните о любом из них. Открывается сразу, без регистрации.', 'Dê uma olhada e escreva o que lembra de qualquer pessoa. Abre aqui mesmo, sem conta.', 'Sieh dich um und schreib auf, was du über jemanden weißt. Er öffnet sich gleich hier, ohne Konto.'),
    images: { url: `/og-tree-${lang}.png`, ...SIZE, alt: T('A family tree drawn as a fan, with a colour for each grandparent.', 'Un árbol familiar en forma de abanico, con un color para cada abuelo.', 'Семейное древо в виде веера: у каждого из бабушек и дедушек свой цвет.', 'Uma árvore genealógica em forma de leque, com uma cor para cada avô e avó.', 'Ein Stammbaum als Fächer, mit einer Farbe für jeden Großelternteil.') },
  };
};
