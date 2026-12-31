// What the page says, in the languages of lib/langs.js. A page speaks one language from start to end: changing it opens the page again.
import { at, LOCALE } from './langs.js';
import type { AppLang, Lang } from './types';

export { LANGS } from './langs.js';
export { fold } from './shared.js';

export let lang: Lang = 'en';
export const sayIn = (l: Lang) => { lang = l; };
/** What the app can be read in. */
export const APP_LANGS: Record<AppLang, string> = { en: 'English', es: 'Español', ru: 'Русский' };
export type Said = readonly [string, string, string, string, string];
export type AppSaid = readonly [string, string, string];

export const tongue = () => at(lang);
/** For whatever the family can see. */
export const T = (...all: Said) => all[tongue()];
/** For what only the app says. */
export const inApp = (...all: AppSaid) => all[tongue()] ?? all[0];
/** What the ancestors of a generation are called, while it has a name. */
export const ancestors = (g: number): string | undefined => [T('Where the tree starts', 'Donde empieza el árbol', 'Начало древа', 'Onde a árvore começa', 'Wo der Stammbaum beginnt'), T('Parents', 'Padres', 'Родители', 'Pais', 'Eltern'), T('Grandparents', 'Abuelos', 'Бабушки и дедушки', 'Avós', 'Großeltern'), T('Great-grandparents', 'Bisabuelos', 'Прабабушки и прадедушки', 'Bisavós', 'Urgroßeltern'), T('Great-great-grandparents', 'Tatarabuelos', 'Прапрабабушки и прапрадедушки', 'Trisavós', 'Ururgroßeltern')][g];
const locale = () => LOCALE[lang];
export const count = (n: number) => new Intl.NumberFormat(locale()).format(n);
/** Russian changes the word with the number. */
export const some = (n: number, one: string, few: string, many: string) => ({ one, few } as Record<string, string>)[new Intl.PluralRules('ru').select(n)] ?? many;
export const day = (d: string, how?: Intl.DateTimeFormatOptions) => new Date(d).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric', ...how }).replace(/ г\.$/, '');
export const moment = (d: string) => new Date(d).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const upper = (x?: string | null) => (x ? x[0].toUpperCase() + x.slice(1) : '');
/** Text from outside becomes a link only when it really is an address. */
export const isWeb = (url?: string | null): url is string => /^https?:\/\//.test(url ?? '');
