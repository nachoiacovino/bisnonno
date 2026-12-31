import type { Metadata } from 'next';
import { Colophon, indexed, Masthead } from '@/components/page';
import { siteCard } from '@/lib/cards';
import { NAME } from '@/lib/config';
import { paths, type Lang } from '@/lib/i18n';
import { TreePage } from './tree-page';

const pick = (lang: Lang) => (en: string, es: string) => ({ en, es })[lang];
const title = (l: Lang) => pick(l)('An example family tree to look around', 'Un árbol genealógico de ejemplo para recorrer');
const description = (l: Lang) => pick(l)('An invented family with its map, old photos, stories and comments. Look around, and then start your own tree. Free and open source.', 'Una familia inventada con su mapa, fotos antiguas, historias y comentarios. Recorrela, y después empezá tu propio árbol. Gratis y de código abierto.');

export const aboutDemo = (lang: Lang): Metadata => ({
  title: title(lang), description: description(lang), ...(indexed ? {} : { robots: 'noindex' }),
  alternates: { canonical: paths.demo[lang], languages: { en: paths.demo.en, es: paths.demo.es, 'x-default': paths.demo.en } },
  openGraph: { type: 'website', siteName: NAME, title: title(lang), description: description(lang), url: paths.demo[lang], images: siteCard(lang), locale: { en: 'en_US', es: 'es_AR' }[lang] },
  twitter: { card: 'summary_large_image' },
});

/** The invented family, open from the start. What's written here is for the moment before it opens. */
export function Demo({ lang }: { lang: Lang }) {
  const T = pick(lang);
  return (
    <TreePage
      demo lang={lang} header={<Masthead said={lang} alt={paths.demo} />} footer={<Colophon lang={lang} />}
      intro={
        <>
          <h1 className="max-w-3xl text-4xl sm:text-5xl">{title(lang)}</h1>
          <p className="mt-5 max-w-2xl text-[1.15rem] text-soft">{description(lang)}</p>
          <p className="mt-6 pb-24"><a className="underline underline-offset-[0.22em] hover:text-stamp" href="/app/">{T('Start your own tree', 'Empezá tu propio árbol')}</a></p>
        </>
      }
    />
  );
}
