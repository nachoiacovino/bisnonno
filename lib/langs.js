// The languages a family can read its tree in. The app itself speaks the first three.
export const LANGS = /** @type {const} */ ({ en: 'English', es: 'Español', ru: 'Русский', pt: 'Português', de: 'Deutsch' });
/** @type {(keyof typeof LANGS)[]} In the order every list of words here follows. */
export const ORDER = ['en', 'es', 'ru', 'pt', 'de'];
/** What each one is called in English, for agents. */
export const CALLED = { en: 'English', es: 'Spanish', ru: 'Russian', pt: 'Portuguese', de: 'German' };
export const LOCALE = { en: 'en', es: 'es-AR', ru: 'ru', pt: 'pt-BR', de: 'de' };
/** Its place in those lists. Anything else reads English. @param {string} lang */
export const at = (lang) => Math.max(0, ORDER.indexOf(/** @type {keyof typeof LANGS} */ (lang)));
/** @param {unknown} lang @returns {lang is keyof typeof LANGS} */
export const isLang = (lang) => typeof lang === 'string' && Object.hasOwn(LANGS, lang);
