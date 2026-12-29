import type { Metadata } from 'next';
import { Colophon, indexed, Masthead } from '@/components/page';
import { paths } from '@/lib/i18n';
import { NAME, SITE } from '@/lib/config';
import type { Lang } from '@/lib/types';
import { TreePage } from './tree-page';

const pick = (lang: Lang) => (en: string, es: string, ru: string) => ({ en, es, ru })[lang];
const title = (l: Lang) => pick(l)('Share your family tree with a private link, free', 'Compartí tu árbol genealógico con un enlace privado', 'Открыть файл GEDCOM и показать его семье');
const description = (l: Lang) => pick(l)('Open your family tree and send your family a private link. They say who they are, look around and comment on anybody, without an account.', 'Abrí tu árbol genealógico y mandale a tu familia un enlace privado. Dicen quiénes son, lo recorren y comentan sobre cualquiera, sin cuenta.', 'Семейное древо открывается прямо в браузере, без регистрации. Отправьте родным личную ссылку: они посмотрят и напишут, что помнят.');
const STEPS = {
  es: [['Exportá tu árbol', 'En Ancestry, MyHeritage, Geni, Gramps o tu programa, buscá "Exportar GEDCOM". Te da un archivo .ged o un .zip.'], ['Abrilo acá', 'Se lee en tu navegador. No sale de tu computadora hasta que decidas compartirlo.'], ['Mandale el enlace a tu familia', 'Ven el árbol y comentan en cada persona. No necesitan cuenta. Vos ves todos los comentarios juntos.']],
  ru: [['Сохраните древо в файл', 'В Ancestry, MyHeritage, Geni, Gramps или вашей программе найдите «Экспорт GEDCOM». Получится файл .ged или .zip.'], ['Откройте его здесь', 'Он читается в вашем браузере и никуда не уходит, пока вы сами не решите им поделиться.'], ['Отправьте ссылку семье', 'Они увидят древо и смогут писать о каждом человеке без регистрации. Все комментарии будут в одном месте.']],
  en: [['Export your tree', 'In Ancestry, MyHeritage, Geni, Gramps or your own program, look for "Export GEDCOM". You get a .ged file or a .zip.'], ['Open it here', 'It\'s read in your browser. It doesn\'t leave your computer until you decide to share it.'], ['Send your family the link', 'They see the tree and comment on each person. They don\'t need an account. You see all the comments in one place.']],
};
const path = (l: Lang) => (l === 'ru' ? '/ru/drevo/' : paths.tree[l]);

export const aboutTree = (lang: Lang): Metadata => ({
  title: title(lang), description: description(lang),
  // The Russian page is only for people who get a link.
  ...((!indexed || lang === 'ru') && { robots: 'noindex' }),
  alternates: { canonical: path(lang), languages: { en: paths.tree.en, es: paths.tree.es, 'x-default': paths.tree.en } },
  openGraph: { type: 'website', siteName: NAME, title: title(lang), description: description(lang), url: path(lang), images: `/og-${lang === 'es' ? 'es' : 'en'}.png`, locale: { en: 'en_US', es: 'es_AR', ru: 'ru_RU' }[lang] },
  twitter: { card: 'summary_large_image' },
});

export function AboutTree({ lang }: { lang: Lang }) {
  const T = pick(lang), home = lang === 'es' ? 'es' : 'en', h2 = 'text-2xl sm:text-3xl';
  const schema = { '@context': 'https://schema.org', '@graph': [{ '@type': 'WebApplication', name: title(lang), url: SITE + path(lang), applicationCategory: 'LifestyleApplication', operatingSystem: 'Web', inLanguage: lang, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } }] };
  return (
    <div className="text-[1.0625rem] leading-[1.6]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replaceAll('<', '\\u003c') }} />
      {/* The buttons are on screen before the page can answer. Whoever is quicker isn't ignored: this remembers it, and TreePage does it as soon as it can. */}
      <script dangerouslySetInnerHTML={{ __html: "addEventListener('click',(e)=>{if(e.target.closest?.('#sample'))window.bisnonnoEarly??=true},true)" }} />
      <TreePage
        lang={lang} header={<Masthead said={lang} alt={paths.tree} />} footer={lang !== 'ru' && <Colophon lang={home} />}
        intro={
          <>
            <h1 className="max-w-3xl text-4xl sm:text-5xl">{T('Your tree, for your family to see', 'Tu árbol, para que lo vea tu familia', 'Ваше древо, чтобы его увидела семья')}</h1>
            <p className="mt-5 max-w-2xl text-[1.15rem] text-soft">{T('Open the tree you already have, from any program. Send them a private link, and let them tell you what they know.', 'Abrí el árbol que ya tenés, de cualquier programa. Mandales un enlace privado y que cuenten lo que saben.', 'Откройте древо из любой программы. Отправьте родным личную ссылку, и пусть они расскажут, что знают.')}</p>
          </>
        }
      >
        <section className="wrap pt-16"><ol className="grid gap-x-10 gap-y-8 md:grid-cols-3">{STEPS[lang].map(([h, p]) => <li key={h}><h2 className="text-xl">{h}</h2><p className="mt-2 text-soft">{p}</p></li>)}</ol>{lang !== 'ru' && <p className="mt-6"><a className="underline underline-offset-[0.22em] hover:text-stamp" href={paths.gedcom[home]}>{T('How to export it from each program', 'Cómo exportarlo de cada programa', '')}</a></p>}</section>
        <section className="wrap pt-16">
          <h2 className={h2}>{T('Who can see it', 'Quién puede verlo', 'Кто это видит')}</h2>
          <div className="mt-4 max-w-[41rem] space-y-[1.1rem]">
            <p>{T('Only people with the link. The tree and the comments are encrypted in your browser before they leave, and the key is in the link. What we store, we can\'t read.', 'Solo quien tenga el enlace. El árbol y los comentarios se cifran en tu navegador antes de salir, y la llave va en el enlace. Nosotros guardamos algo que no podemos leer.', 'Только те, у кого есть ссылка. Древо и комментарии шифруются у вас в браузере, а ключ находится в самой ссылке. То, что хранится у нас, мы прочитать не можем.')}</p>
            <p>{T('That also means we can\'t recover a lost link. And anybody who gets it can pass it on, so send it to people you trust. You can delete everything whenever you like.', 'Por eso, si perdés el enlace no podemos recuperarlo. Y quien lo recibe lo puede reenviar, así que mandáselo a gente de confianza. Podés borrar todo cuando quieras.', 'Поэтому потерянную ссылку мы не восстановим. И тот, кто её получил, может переслать её дальше, так что отправляйте её тем, кому доверяете. Всё можно удалить в любой момент.')}</p>
          </div>
        </section>
        <section className="wrap pt-16 pb-24">
          <h2 className={h2}>{T('Does it stop somewhere?', '¿Se corta en algún lado?', 'Где-то обрывается?')}</h2>
          <p className="mt-4 max-w-2xl text-soft">{T('We can keep looking for you.', 'Podemos seguir buscando por vos.', 'Мы можем продолжить поиски за вас.')} <a className="underline underline-offset-[0.22em] hover:text-stamp" href={`${paths.home[home]}#ask`}>{T('Tell us where it gets stuck', 'Contanos dónde se traba', 'Расскажите, где вы застряли (на английском)')}</a></p>
        </section>
      </TreePage>
    </div>
  );
}
