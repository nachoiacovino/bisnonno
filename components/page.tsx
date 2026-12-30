import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Today } from '@/components/today';
import { paths, provincePath, type Text } from '@/lib/i18n';
import { EMAIL, LIVE, NAME, SITE } from '@/lib/config';
import { DAY, NIGHT, lookScript } from '@/lib/look';
import type { Lang } from '@/lib/types';

export const viewport: Viewport = {
  width: 'device-width', initialScale: 1, interactiveWidget: 'resizes-content',
  // Light, and a browser shouldn't darken it by itself. Whoever chose dark gets it from lookScript.
  colorScheme: 'only light',
  themeColor: DAY,
};
export const metadata: Metadata = { metadataBase: new URL(SITE), title: NAME, icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' }, apple: '/apple-touch-icon.png' } };
/** The app, and where an agent asks to come in: nobody finds them by searching. */
export const hidden: Metadata = { title: NAME, robots: 'noindex', referrer: 'no-referrer' };

/** The look somebody chose is put on before anything is drawn. pass is for a page that only runs the scripts that carry it. */
/** quiet: nothing on it is counted, not even that it was opened. */
export const Html = ({ lang, pass, quiet = !!pass, children }: { lang: Lang; pass?: string; quiet?: boolean; children: ReactNode }) => (
  <html lang={lang} suppressHydrationWarning>
    <head><script nonce={pass} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: lookScript(NIGHT) }} />{!quiet && <script src="/usage.js" async />}</head>
    <body className="antialiased">{children}</body>
  </html>
);

const link = 'underline underline-offset-[0.22em] hover:text-stamp';
/** The masthead. */
export function Masthead({ said, alt }: { said: Lang; alt: Text }) {
  const lang = said === 'es' ? 'es' : 'en', here = said === lang, others = here ? ([said === 'es' ? 'en' : 'es'] as const) : (['en', 'es'] as const);
  const nav = !here ? [] : [[paths.tree[lang], lang === 'es' ? 'Compartir un árbol' : 'Share a tree'], [paths.guides[lang], lang === 'es' ? 'Guías' : 'Guides'], [paths.towns[lang], lang === 'es' ? 'Italia' : 'Italy'], ['/app/', lang === 'es' ? 'Entrar' : 'Sign in']];
  return (
    <header className="wrap pt-3">
      <div className="flex items-baseline justify-between text-[0.92rem] text-soft"><Today lang={said} /><p className="flex gap-x-4">{others.map((l) => <a key={l} href={alt[l]} hrefLang={l} lang={l} className={`${link} py-1`}>{l === 'es' ? 'Español' : 'English'}</a>)}</p></div>
      <a href={paths.home[lang]} className="mx-auto block w-fit pb-3 font-heading text-5xl leading-none tracking-[-0.03em] sm:text-6xl">{NAME}</a>
      <div className="rule" />
      {nav.length > 0 && <nav aria-label={lang === 'es' ? 'Principal' : 'Main'} className="flex justify-center gap-x-4 border-b border-ink whitespace-nowrap min-[400px]:gap-x-7 sm:gap-x-12">{nav.map(([href, label]) => <a key={href} href={href} className="py-2 hover:text-stamp">{label}</a>)}</nav>}
    </header>
  );
}
/** The end of the page. */
export function Colophon({ lang }: { lang: 'en' | 'es' }) {
  const some = [['cosenza', 'Cosenza'], ['salerno', 'Salerno'], ['napoli', 'Napoli'], ['potenza', 'Potenza'], ['palermo', 'Palermo'], ['messina', 'Messina']], es = lang === 'es';
  const rest = [[paths.guides[lang], es ? 'Guías' : 'Guides'], [paths.viewer[lang], es ? 'Visor de GEDCOM' : 'GEDCOM viewer'], [paths.towns[lang], es ? 'Pueblos italianos' : 'Italian towns'], [paths.provinces[lang], es ? 'Provincias italianas' : 'Italian provinces'], [paths.words[lang], es ? 'Palabras de las actas' : 'Words on the records'], [paths.privacy[lang], es ? 'Privacidad' : 'Privacy'], [`mailto:${EMAIL}`, EMAIL]];
  const list = (all: string[][]) => <ul className="space-y-1.5">{all.map(([href, label]) => <li key={href}><a className="hover:underline" href={href}>{label}</a></li>)}</ul>;
  return (
    <footer className="wrap mt-24 pb-14">
      <div className="rule" />
      <div className="grid gap-8 pt-8 sm:grid-cols-3">
        <div><p className="font-heading text-3xl">{NAME}</p><p className="mt-1 font-heading text-lg text-soft italic">{es ? 'Es "bisabuelo" en italiano.' : 'It\'s Italian for great-grandfather.'}</p></div>
        {list(some.map(([id, name]) => [provincePath(id)[lang], name]))}{list(rest)}
      </div>
    </footer>
  );
}
export const indexed = LIVE;
