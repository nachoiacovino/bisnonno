import type { Metadata } from 'next';
import { Colophon, indexed, Masthead } from '@/components/page';
import { treeCard } from '@/lib/cards';
import { paths } from '@/lib/i18n';
import { NAME, SITE } from '@/lib/config';
import { at } from '@/lib/langs.js';
import type { Said } from '@/lib/say';
import { PAGES } from '@/lib/shared-tree';
import type { Lang } from '@/lib/types';
import { TreePage } from './tree-page';

const pick = (lang: Lang) => (...all: Said) => all[at(lang)];
const title = (l: Lang) => pick(l)('Share your family tree with a private link, free', 'Compartí tu árbol genealógico con un enlace privado', 'Поделитесь семейным древом по личной ссылке', 'Compartilhe sua árvore genealógica com um link privado', 'Teile deinen Stammbaum mit einem privaten Link');
const description = (l: Lang) => pick(l)('Open your family tree and send your family a private link. They say who they are, look around and comment on anybody, without an account.', 'Abrí tu árbol genealógico y mandale a tu familia un enlace privado. Dicen quiénes son, lo recorren y comentan sobre cualquiera, sin cuenta.', 'Семейное древо открывается прямо в браузере, без регистрации. Отправьте родным личную ссылку: они посмотрят и напишут, что помнят.', 'Abra sua árvore genealógica e mande à sua família um link privado. Eles dizem quem são, olham e comentam sobre qualquer pessoa, sem conta.', 'Öffne deinen Stammbaum und schick deiner Familie einen privaten Link. Sie sagen, wer sie sind, sehen sich um und kommentieren, ohne Konto.');
const STEPS = {
  es: [['Exportá tu árbol', 'En Ancestry, MyHeritage, Geni, Gramps o tu programa, buscá "Exportar GEDCOM". Te da un archivo .ged o un .zip.'], ['Abrilo acá', 'Se lee en tu navegador. No sale de tu computadora hasta que decidas guardarlo o compartirlo.'], ['Mandale el enlace a tu familia', 'Lo creás con una cuenta gratis. Ellos ven el árbol y comentan en cada persona, sin cuenta. Vos ves todos los comentarios juntos.']],
  ru: [['Сохраните древо в файл', 'В Ancestry, MyHeritage, Geni, Gramps или вашей программе найдите «Экспорт GEDCOM». Получится файл .ged или .zip.'], ['Откройте его здесь', 'Он читается в вашем браузере и никуда не уходит, пока вы сами не решите сохранить его или поделиться им.'], ['Отправьте ссылку семье', 'Для неё нужен бесплатный аккаунт. Родные увидят древо и смогут писать о каждом человеке без регистрации. Все комментарии будут в одном месте.']],
  pt: [['Exporte sua árvore', 'No Ancestry, MyHeritage, Geni, Gramps ou no seu programa, procure "Exportar GEDCOM". Você recebe um arquivo .ged ou um .zip.'], ['Abra aqui', 'Ele é lido no seu navegador. Não sai do seu computador até você decidir salvar ou compartilhar.'], ['Mande o link para sua família', 'Você o cria com uma conta grátis. Eles veem a árvore e comentam em cada pessoa, sem conta. Você vê todos os comentários juntos.']],
  de: [['Exportiere deinen Stammbaum', 'Such in Ancestry, MyHeritage, Geni, Gramps oder deinem Programm nach „GEDCOM exportieren“. Du bekommst eine .ged-Datei oder eine .zip-Datei.'], ['Öffne ihn hier', 'Er wird in deinem Browser gelesen. Er verlässt deinen Computer erst, wenn du ihn speicherst oder teilst.'], ['Schick deiner Familie den Link', 'Du erstellst ihn mit einem kostenlosen Konto. Sie sehen den Stammbaum und kommentieren jede Person, ohne Konto. Du siehst alle Kommentare an einem Ort.']],
  en: [['Export your tree', 'In Ancestry, MyHeritage, Geni, Gramps or your own program, look for "Export GEDCOM". You get a .ged file or a .zip.'], ['Open it here', 'It\'s read in your browser. It doesn\'t leave your computer until you decide to save it or share it.'], ['Send your family the link', 'You make it with a free account. They see the tree and comment on each person, without one. You see all the comments in one place.']],
};
const path = (l: Lang) => PAGES[l];
/** The site itself is in English and Spanish. In the others there's only this page, for people who get a link. */
const onSite = (l: Lang) => l === 'en' || l === 'es';

export const aboutTree = (lang: Lang): Metadata => ({
  title: title(lang), description: description(lang),
  ...((!indexed || !onSite(lang)) && { robots: 'noindex' }),
  alternates: { canonical: path(lang), languages: { en: paths.tree.en, es: paths.tree.es, 'x-default': paths.tree.en } },
  openGraph: { type: 'website', siteName: NAME, ...treeCard(lang), url: path(lang), locale: { en: 'en_US', es: 'es_AR', ru: 'ru_RU', pt: 'pt_BR', de: 'de_DE' }[lang] },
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
            <p>{T('Only people with the link, and they don\'t need an account. You need a free one to make it. Your tree is kept there, so you can change it from any device and see what they write.', 'Solo quien tenga el enlace, y no necesita cuenta. Para crearlo, vos necesitás una gratis. Ahí queda tu árbol, así lo cambiás desde cualquier dispositivo y ves lo que escriben.', 'Только те, у кого есть ссылка, и аккаунт им не нужен. Чтобы создать её, вам понадобится бесплатный аккаунт. Древо хранится в нём: его можно менять с любого устройства и видеть, что пишут родные.', 'Só quem tem o link, e essas pessoas não precisam de conta. Para criá-lo, você precisa de uma, grátis. Sua árvore fica nela, e assim você pode mudá-la de qualquer aparelho e ver o que escrevem.', 'Nur wer den Link hat, und dafür braucht niemand ein Konto. Um ihn zu erstellen, brauchst du ein kostenloses. Dort liegt dein Stammbaum: Du kannst ihn von jedem Gerät aus ändern und siehst, was sie schreiben.')}</p>
            <p>{T('To open a file, look at it or print it you need no account, and it stays in your browser. What you put in your account, we can read. No AI gets it unless you connect yours or ask us to search for you, and you can delete it all whenever you like.', 'Para abrir un archivo, mirarlo o imprimirlo no hace falta cuenta, y queda en tu navegador. Lo que ponés en tu cuenta lo podemos leer. Ninguna IA lo recibe si no conectás la tuya o nos pedís que busquemos por vos, y podés borrar todo cuando quieras.', 'Чтобы открыть файл, посмотреть его или распечатать, аккаунт не нужен, и файл остаётся в вашем браузере. То, что вы сохраняете в аккаунте, мы можем прочитать. Ни один ИИ этого не получит, если вы не подключите свой или не попросите нас поискать за вас, и всё можно удалить в любой момент.', 'Para abrir um arquivo, olhar ou imprimir não é preciso ter conta, e ele fica no seu navegador. O que você põe na sua conta, nós podemos ler. Nenhuma IA o recebe se você não conectar a sua ou nos pedir que procuremos por você, e você pode apagar tudo quando quiser.', 'Um eine Datei zu öffnen, anzusehen oder zu drucken, brauchst du kein Konto, und sie bleibt in deinem Browser. Was du in dein Konto legst, können wir lesen. Keine KI bekommt es, außer du verbindest deine eigene oder bittest uns, für dich zu suchen, und du kannst jederzeit alles löschen.')}</p>
            <p>{T('Anybody who gets the link can pass it on, so send it to people you trust.', 'Quien recibe el enlace lo puede reenviar, así que mandáselo a gente de confianza.', 'Тот, кто получил ссылку, может переслать её дальше, поэтому отправляйте её тем, кому доверяете.', 'Quem recebe o link pode passá-lo adiante, então mande a pessoas de confiança.', 'Wer den Link bekommt, kann ihn weitergeben, also schick ihn nur Menschen, denen du vertraust.')}</p>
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
