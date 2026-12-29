// What the page says, in English, Spanish and Russian. A page speaks one language from start to end: changing it opens the page again.
import type { Lang } from './types';

export let lang: Lang = 'en';
export const sayIn = (l: Lang) => { lang = l; };
export const LANGS = { en: 'English', es: 'Español', ru: 'Русский' } as const;
export type Said = readonly [string, string, string];

export const tongue = () => (lang === 'es' ? 1 : lang === 'ru' ? 2 : 0);
export const T = (en: string, es: string, ru: string) => (lang === 'es' ? es : lang === 'ru' ? ru : en);
const locale = () => (lang === 'es' ? 'es-AR' : lang);
export const count = (n: number) => new Intl.NumberFormat(locale()).format(n);
/** Russian changes the word with the number. */
export const some = (n: number, one: string, few: string, many: string) => ({ one, few } as Record<string, string>)[new Intl.PluralRules('ru').select(n)] ?? many;
export const day = (d: string, how?: Intl.DateTimeFormatOptions) => new Date(d).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric', ...how }).replace(/ г\.$/, '');
export const moment = (d: string) => new Date(d).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const upper = (x?: string | null) => (x ? x[0].toUpperCase() + x.slice(1) : '');
export const fold = (x: string) => x.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
/** Text from outside becomes a link only when it really is an address. */
export const isWeb = (url?: string | null): url is string => /^https?:\/\//.test(url ?? '');
