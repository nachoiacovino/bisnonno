import type { Metadata } from 'next';
import { Colophon, indexed, Masthead } from '@/components/page';
import { paths } from '@/lib/i18n';
import { NAME, SITE } from '@/lib/config';
import { at } from '@/lib/langs.js';
import type { Said } from '@/lib/say';
import { PAGES } from '@/lib/shared-tree';
import type { Lang } from '@/lib/types';
import { TreePage } from './tree-page';

const pick = (lang: Lang) => (...all: Said) => all[at(lang)];
const title = (l: Lang) => pick(l)('Share your family tree with a private link, free', 'Compartí tu árbol genealógico con un enlace privado', 'Открыть файл GEDCOM и показать его семье', 'Compartilhe sua árvore genealógica com um link privado', 'Teile deinen Stammbaum mit einem privaten Link');
const description = (l: Lang) => pick(l)('Open your family tree and send your family a private link. They say who they are, look around and comment on anybody, without an account.', 'Abrí tu árbol genealógico y mandale a tu familia un enlace privado. Dicen quiénes son, lo recorren y comentan sobre cualquiera, sin cuenta.', 'Семейное древо открывается прямо в браузере, без регистрации. Отправьте родным личную ссылку: они посмотрят и напишут, что помнят.', 'Abra sua árvore genealógica e mande à sua família um link privado. Eles dizem quem são, olham e comentam sobre qualquer pessoa, sem conta.', 'Öffne deinen Stammbaum und schick deiner Familie einen privaten Link. Sie sagen, wer sie sind, sehen sich um und kommentieren, ohne Konto.');
const STEPS = {
  es: [['Exportá tu árbol', 'En Ancestry, MyHeritage, Geni, Gramps o tu programa, buscá "Exportar GEDCOM". Te da un archivo .ged o un .zip.'], ['Abrilo acá', 'Se lee en tu navegador. No sale de tu computadora hasta que decidas compartirlo.'], ['Mandale el enlace a tu familia', 'Ven el árbol y comentan en cada persona. No necesitan cuenta. Vos ves todos los comentarios juntos.']],
  ru: [['Сохраните древо в файл', 'В Ancestry, MyHeritage, Geni, Gramps или вашей программе найдите «Экспорт GEDCOM». Получится файл .ged или .zip.'], ['Откройте его здесь', 'Он читается в вашем браузере и никуда не уходит, пока вы сами не решите им поделиться.'], ['Отправьте ссылку семье', 'Они увидят древо и смогут писать о каждом человеке без регистрации. Все комментарии будут в одном месте.']],
  pt: [['Exporte sua árvore', 'No Ancestry, MyHeritage, Geni, Gramps ou no seu programa, procure "Exportar GEDCOM". Você recebe um arquivo .ged ou um .zip.'], ['Abra aqui', 'Ele é lido no seu navegador. Não sai do seu computador até você decidir compartilhar.'], ['Mande o link para sua família', 'Eles veem a árvore e comentam em cada pessoa. Não precisam de conta. Você vê todos os comentários juntos.']],
  de: [['Exportiere deinen Stammbaum', 'Such in Ancestry, MyHeritage, Geni, Gramps oder deinem Programm nach „GEDCOM exportieren“. Du bekommst eine .ged-Datei oder eine .zip-Datei.'], ['Öffne ihn hier', 'Er wird in deinem Browser gelesen. Er verlässt deinen Computer erst, wenn du ihn teilst.'], ['Schick deiner Familie den Link', 'Sie sehen den Stammbaum und kommentieren jede Person. Sie brauchen kein Konto. Du siehst alle Kommentare an einem Ort.']],
  en: [['Export your tree', 'In Ancestry, MyHeritage, Geni, Gramps or your own program, look for "Export GEDCOM". You get a .ged file or a .zip.'], ['Open it here', 'It\'s read in your browser. It doesn\'t leave your computer until you decide to share it.'], ['Send your family the link', 'They see the tree and comment on each person. They don\'t need an account. You see all the comments in one place.']],
};
const path = (l: Lang) => PAGES[l];
/** The site itself is in English and Spanish. In the others there's only this page, for people who get a link. */
const onSite = (l: Lang) => l === 'en' || l === 'es';

export const aboutTree = (lang: Lang): Metadata => ({
  title: title(lang), description: description(lang),
  ...((!indexed || !onSite(lang)) && { robots: 'noindex' }),
  alternates: { canonical: path(lang), languages: { en: paths.tree.en, es: paths.tree.es, 'x-default': paths.tree.en } },
  openGraph: { type: 'website', siteName: NAME, title: title(lang), description: description(lang), url: path(lang), images: `/og-${lang === 'es' ? 'es' : 'en'}.png`, locale: { en: 'en_US', es: 'es_AR', ru: 'ru_RU', pt: 'pt_BR', de: 'de_DE' }[lang] },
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
      {/* Whoever comes with a family's link gets the tree. This knows it before anything is drawn, so they never see what's below. */}
      <script dangerouslySetInnerHTML={{ __html: "if(/^#[\\w-]{16}\\.[\\w-]{43}(\\.[\\w-]{43})?$/.test(location.hash))document.documentElement.dataset.opening=''" }} />
      <TreePage
        lang={lang} header={<Masthead said={lang} alt={paths.tree} />} footer={onSite(lang) && <Colophon lang={home} />}
        intro={
          <>
            <h1 className="max-w-3xl text-4xl sm:text-5xl">{T('Your tree, for your family to see', 'Tu árbol, para que lo vea tu familia', 'Ваше древо, чтобы его увидела семья', 'Sua árvore, para sua família ver', 'Dein Stammbaum, damit ihn deine Familie sieht')}</h1>
            <p className="mt-5 max-w-2xl text-[1.15rem] text-soft">{T('Open the tree you already have, from any program. Send them a private link, and let them tell you what they know.', 'Abrí el árbol que ya tenés, de cualquier programa. Mandales un enlace privado y que cuenten lo que saben.', 'Откройте древо из любой программы. Отправьте родным личную ссылку, и пусть они расскажут, что знают.', 'Abra a árvore que você já tem, de qualquer programa. Mande um link privado e deixe que contem o que sabem.', 'Öffne den Stammbaum, den du schon hast, aus jedem Programm. Schick ihnen einen privaten Link und lass sie erzählen, was sie wissen.')}</p>
          </>
        }
      >
        <section className="wrap pt-16"><ol className="grid gap-x-10 gap-y-8 md:grid-cols-3">{STEPS[lang].map(([h, p]) => <li key={h}><h2 className="text-xl">{h}</h2><p className="mt-2 text-soft">{p}</p></li>)}</ol>{onSite(lang) && <p className="mt-6"><a className="underline underline-offset-[0.22em] hover:text-stamp" href={paths.gedcom[home]}>{T('How to export it from each program', 'Cómo exportarlo de cada programa', '', '', '')}</a></p>}</section>
        <section className="wrap pt-16">
          <h2 className={h2}>{T('Who can see it', 'Quién puede verlo', 'Кто это видит', 'Quem pode ver', 'Wer ihn sehen kann')}</h2>
          <div className="mt-4 max-w-[41rem] space-y-[1.1rem]">
            <p>{T('Only people with the link. The tree and the comments are encrypted in your browser before they leave, and the key is in the link. What we store, we can\'t read.', 'Solo quien tenga el enlace. El árbol y los comentarios se cifran en tu navegador antes de salir, y la llave va en el enlace. Nosotros guardamos algo que no podemos leer.', 'Только те, у кого есть ссылка. Древо и комментарии шифруются у вас в браузере, а ключ находится в самой ссылке. То, что хранится у нас, мы прочитать не можем.', 'Só quem tem o link. A árvore e os comentários são criptografados no seu navegador antes de sair, e a chave está no link. O que guardamos, não conseguimos ler.', 'Nur wer den Link hat. Der Stammbaum und die Kommentare werden in deinem Browser verschlüsselt, bevor sie ihn verlassen, und der Schlüssel steckt im Link. Was wir speichern, können wir nicht lesen.')}</p>
            <p>{T('That also means we can\'t recover a lost link. And anybody who gets it can pass it on, so send it to people you trust. You can delete everything whenever you like.', 'Por eso, si perdés el enlace no podemos recuperarlo. Y quien lo recibe lo puede reenviar, así que mandáselo a gente de confianza. Podés borrar todo cuando quieras.', 'Поэтому потерянную ссылку мы не восстановим. И тот, кто её получил, может переслать её дальше, так что отправляйте её тем, кому доверяете. Всё можно удалить в любой момент.', 'Por isso, não conseguimos recuperar um link perdido. E quem o recebe pode passá-lo adiante, então mande a pessoas de confiança. Você pode apagar tudo quando quiser.', 'Deshalb können wir einen verlorenen Link nicht wiederherstellen. Und wer ihn bekommt, kann ihn weitergeben, also schick ihn nur Menschen, denen du vertraust. Du kannst jederzeit alles löschen.')}</p>
          </div>
        </section>
        <section className="wrap pt-16 pb-24">
          <h2 className={h2}>{T('Does it stop somewhere?', '¿Se corta en algún lado?', 'Где-то обрывается?', 'Para em algum lugar?', 'Geht es irgendwo nicht weiter?')}</h2>
          <p className="mt-4 max-w-2xl text-soft">{T('We can keep looking for you.', 'Podemos seguir buscando por vos.', 'Мы можем продолжить поиски за вас.', 'Podemos continuar procurando por você.', 'Wir können für dich weitersuchen.')} <a className="underline underline-offset-[0.22em] hover:text-stamp" href={`${paths.home[home]}#ask`}>{T('Tell us where it gets stuck', 'Contanos dónde se traba', 'Расскажите, где вы застряли (на английском)', 'Conte onde você parou (em inglês)', 'Erzähl uns, wo du feststeckst (auf Englisch)')}</a></p>
        </section>
      </TreePage>
    </div>
  );
}
