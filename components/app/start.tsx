'use client';

// The first minutes on the website: bring the tree you have, start with yourself and your parents, or let your own AI start one with you. And then what comes next.
import { type FormEvent, type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input, NativeSelect } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Small, Web } from '@/components/tree';
import { counted, mem, used } from '@/lib/browser';
import { paths, programPath } from '@/lib/i18n';
import { inApp as T, lang } from '@/lib/say';
import { useStore } from '@/lib/store';
import { Bring } from './chat';
import { homePage } from './door';
import { api, app, load, t, turn } from './state';
import { Code, OnComputer, Steps } from './steps';

const h1 = 'text-[2.6rem] phone:text-[2.2rem]', card = 'block w-full bg-sheet px-4 py-4';
/** How to get the file out of each program, from their own help pages (read on 29 Dec 2026). */
const FROM = (): { name: string; id: string; help: string; how: string }[] => [
  { name: 'Ancestry', id: 'ancestry', help: 'https://support.ancestry.com/articles/en_US/Support_Site/Uploading-and-Downloading-Trees', how: T('Open your tree and its settings (Tree Settings). Under Manage your tree press Export tree, and then Download your GEDCOM file. Only the owner of the tree can. On a computer it\'s easier.', 'Abrí tu árbol y su configuración (Tree Settings). En Manage your tree tocá Export tree, y después Download your GEDCOM file. Solo puede hacerlo quien es dueño del árbol. En una computadora es más fácil.', 'Откройте древо и его настройки (Tree Settings). В разделе Manage your tree нажмите Export tree, затем Download your GEDCOM file. Это может сделать только владелец древа. На компьютере это проще.') },
  { name: 'MyHeritage', id: 'myheritage', help: 'https://www.myheritage.com/help/en/articles/12851866-how-do-i-download-export-a-gedcom-file-of-my-family-tree-from-my-family-site', how: T('In the Family tree menu choose Manage trees. Next to your tree press Export to GEDCOM, and then Begin the export. They may send you the file by email.', 'En el menú Árbol familiar elegí Administrar árboles (Manage trees). Al lado de tu árbol tocá Export to GEDCOM, y después Begin the export. Puede que te manden el archivo por email.', 'В меню Family tree выберите Manage trees. Рядом с древом нажмите Export to GEDCOM, затем Begin the export. Файл могут прислать по почте.') },
  { name: 'Geni', id: 'geni', help: 'https://help.geni.com/hc/en-us/articles/229705167-How-can-I-export-my-GEDCOM', how: T('In the Family menu choose Share Your Tree, and then Export. They send you a link by email when it\'s ready.', 'En el menú Family elegí Share Your Tree, y después Export. Te mandan un enlace por email cuando está listo.', 'В меню Family выберите Share Your Tree, затем Export. Когда файл будет готов, придёт ссылка по почте.') },
  { name: 'FamilySearch', id: 'familysearch', help: 'https://www.familysearch.org/en/help/helpcenter/article/how-do-i-create-a-gedcom-file', how: T('It has no button for this. RootsMagic Essentials, a free program for Windows and Mac, can download your part of the tree and save it as a GEDCOM file.', 'No tiene un botón para esto. RootsMagic Essentials, un programa gratis para Windows y Mac, puede bajar tu parte del árbol y guardarla en un archivo GEDCOM.', 'Такой кнопки там нет. Бесплатная программа RootsMagic Essentials для Windows и Mac может загрузить вашу часть древа и сохранить её в файл GEDCOM.') },
];

const Back = ({ to }: { to: () => void }) => <p className="mb-4"><Button variant="plain" onClick={to}>← {T('Back', 'Volver', 'Назад')}</Button></p>;
const Way = ({ title, children, onClick }: { title: string; children: ReactNode; onClick: () => void }) => <Button variant="card" className={card} onClick={onClick}><b className="font-heading text-[1.45rem] font-normal">{title}</b><span className="mt-1 block text-soft">{children}</span></Button>;

function WithFile({ back }: { back: () => void }) {
  return (
    <>
      <Back to={back} />
      <h1 className={h1}>{T('Bring your tree', 'Traé tu árbol', 'Загрузите древо')}</h1>
      <p className="mt-3">{T('Most programs can save a tree as a GEDCOM file. It ends in .ged, or comes inside a .zip.', 'Casi todos los programas guardan el árbol en un archivo GEDCOM. Termina en .ged, o viene en un .zip.', 'Почти любая программа может сохранить древо в файл GEDCOM. Он заканчивается на .ged или лежит внутри .zip.')}</p>
      <p className="mt-5" data-press="choose file"><Bring variant="default" size="big">{T('Choose the file', 'Elegir el archivo', 'Выбрать файл')}</Bring></p>
      <OnComputer about={T('If your file is on a computer, open this link there with the same Google account:', 'Si tu archivo está en una computadora, abrí este enlace ahí con la misma cuenta de Google:', 'Если ваш файл на компьютере, откройте там эту ссылку под тем же аккаунтом Google:')} />
      <h2 className="mt-9 text-[1.5rem]">{T('Where do I get the file?', '¿De dónde saco el archivo?', 'Где взять файл?')}</h2>
      {FROM().map((x) => <Collapsible key={x.name} className="mt-2"><CollapsibleTrigger data-press="where is my file" className="py-1"><b className="font-semibold">{x.name}</b></CollapsibleTrigger><CollapsibleContent><p>{x.how}</p><p className="mt-1.5"><Web href={x.help}>{T('Their own instructions', 'Sus instrucciones', 'Их инструкция')}</Web> · <Web href={programPath(x.id)[lang === 'es' ? 'es' : 'en']}>{T('Step by step', 'Paso a paso', 'Пошагово (на английском)')}</Web></p></CollapsibleContent></Collapsible>)}
      <Collapsible className="mt-2"><CollapsibleTrigger className="py-1"><b className="font-semibold">{T('Another program', 'Otro programa', 'Другая программа')}</b></CollapsibleTrigger><CollapsibleContent><p>{T('Look for "Export" or "GEDCOM" in its menus.', 'Buscá "Exportar" o "GEDCOM" en sus menús.', 'Поищите в меню «Экспорт» или «GEDCOM».')}</p></CollapsibleContent></Collapsible>
    </>
  );
}
function WithSelf({ back }: { back: () => void }) {
  const [me, setMe] = useState(''), [sex, setSex] = useState(''), [mother, setMother] = useState(''), [father, setFather] = useState(''), [motherDead, setMotherDead] = useState(false), [fatherDead, setFatherDead] = useState(false), [busy, setBusy] = useState(false), [said, setSaid] = useState('');
  const go = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!me.trim()) { setSaid(T('Write your name first.', 'Escribí tu nombre primero.', 'Сначала напишите своё имя.')); e.currentTarget.querySelector<HTMLInputElement>('#start-me')?.focus(); return; }
    setBusy(true); setSaid('');
    try {
      await api('/api/begin', { me: me.trim(), ...(sex && { sex }), ...(mother.trim() && { mother: mother.trim(), motherLiving: !motherDead }), ...(father.trim() && { father: father.trim(), fatherLiving: !fatherDead }) });
      await load();
    } catch (err) {
      const { code, message } = err as { code?: string; message?: string };
      used('problem_shown', { what: code === 'lost' ? 'lost' : code === 'busy' ? 'busy' : 'failed', where: 'begin' });
      setSaid(message || T('It didn\'t work. Try again in a minute.', 'No funcionó. Probá en un minuto.', 'Не получилось. Попробуйте через минуту.'));
      setBusy(false);
    }
  };
  return (
    <>
      <Back to={back} />
      <h1 className={h1}>{T('Start your tree', 'Empezá tu árbol', 'Начните своё древо')}</h1>
      <p className="mt-3 text-soft">{T('Enter your name, and your parents if you want. Then connect your AI to research further, or share a link with your family.', 'Escribí tu nombre y el de tus padres si querés. Después conectá tu IA para seguir buscando, o compartí un enlace con tu familia.', 'Введите своё имя и, если хотите, имена родителей. Затем подключите ИИ для поиска или поделитесь ссылкой с семьёй.')}</p>
      <form className="mt-5 grid max-w-[28rem] gap-4" onSubmit={(e) => void go(e)} noValidate>
        <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
          <div>
            <Label htmlFor="start-me" className="mb-1 block">{T('Your name', 'Tu nombre', 'Ваше имя')}</Label>
            <Input id="start-me" maxLength={200} autoComplete="name" placeholder={T('e.g. Ana Rossi', 'Ej.: Ana Rossi', 'Напр.: Анна Иванова')} value={me} onInput={(e: FormEvent<HTMLInputElement>) => setMe(e.currentTarget.value)} />
          </div>
          <div>
            <Label htmlFor="start-sex" className="mb-1 block">{T('Sex', 'Sexo', 'Пол')}</Label>
            <NativeSelect id="start-sex" value={sex} onChange={(e) => setSex(e.currentTarget.value)} options={{ '': '—', F: T('Female', 'Mujer', 'Женский'), M: T('Male', 'Hombre', 'Мужской') }} />
          </div>
        </div>
        <div>
          <Label htmlFor="start-mother" className="mb-1 block">{T('Mother\'s name', 'Nombre de tu madre', 'Имя матери')}</Label>
          <Input id="start-mother" maxLength={200} placeholder={T('Optional', 'Opcional', 'Необязательно')} value={mother} onInput={(e: FormEvent<HTMLInputElement>) => setMother(e.currentTarget.value)} />
          <Label className="mt-1.5 flex items-center gap-2 text-[0.92rem] font-normal text-soft"><Checkbox checked={motherDead} onCheckedChange={(v) => setMotherDead(v === true)} /><span>{T('Passed away', 'Falleció', 'Умерла')}</span></Label>
        </div>
        <div>
          <Label htmlFor="start-father" className="mb-1 block">{T('Father\'s name', 'Nombre de tu padre', 'Имя отца')}</Label>
          <Input id="start-father" maxLength={200} placeholder={T('Optional', 'Opcional', 'Необязательно')} value={father} onInput={(e: FormEvent<HTMLInputElement>) => setFather(e.currentTarget.value)} />
          <Label className="mt-1.5 flex items-center gap-2 text-[0.92rem] font-normal text-soft"><Checkbox checked={fatherDead} onCheckedChange={(v) => setFatherDead(v === true)} /><span>{T('Passed away', 'Falleció', 'Умер')}</span></Label>
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button type="submit" size="big" disabled={busy}>{busy ? T('Starting…', 'Creando…', 'Создаём…') : T('Start my tree', 'Empezar mi árbol', 'Начать древо')}</Button>
          <span role="alert" className="text-[0.92rem] font-semibold text-stamp">{said}</span>
        </p>
      </form>
    </>
  );
}
function WithAgent({ back, onFile, onSelf }: { back: () => void; onFile: () => void; onSelf: () => void }) {
  const here = useStore(app, (x) => (x.s?.agents ?? 0) > 0);
  return (
    <>
      <Back to={back} />
      {here ? (
        <div role="status">
          <h1 className={h1}>{T('Your AI is connected', 'Tu IA está conectada', 'Ваш ИИ подключён')}</h1>
          <p className="mt-3">{T('Go to it and say:', 'Andá y decile:', 'Напишите ему:')}</p>
          <Code text={T('Let\'s start my family tree in Bisnonno. Ask me who I remember.', 'Empecemos mi árbol en Bisnonno. Preguntame a quién recuerdo.', 'Давай начнём моё древо в Bisnonno. Спроси, кого я помню.')} />
          <p className="mt-4 text-soft">{T('Leave this page open: people show up here as it writes them down.', 'Dejá esta página abierta: la gente va apareciendo acá a medida que la anota.', 'Не закрывайте страницу: люди появятся здесь, как только он их запишет.')}</p>
        </div>
      ) : (
        <>
          <h1 className={h1}>{T('Connect your AI', 'Conectá tu IA', 'Подключите ИИ')}</h1>
          <p className="mt-3 text-soft">{T('Choose the one you use. This page notices when it\'s connected.', 'Elegí la que usás. Esta página se da cuenta cuando se conecta.', 'Выберите тот, которым пользуетесь. Эта страница сама заметит подключение.')}</p>
          <Steps />
          <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-4 text-[0.95rem] text-soft">
            <Button variant="plain" size="sm" onClick={onSelf}>{T('Start with your name and parents', 'Empezar con tu nombre y padres', 'Начать с себя и родителей')}</Button>
            <Button variant="plain" size="sm" onClick={onFile}>{T('Upload a GEDCOM file instead', 'Subir un archivo GEDCOM', 'Загрузить файл GEDCOM')}</Button>
            <a className="underline underline-offset-[0.2em] hover:text-stamp" href={`${homePage()}#ask`}>{T('Or let us search for you', 'O dejanos buscar por vos', 'Или поручите поиск нам')}</a>
          </p>
        </>
      )}
    </>
  );
}

export function Start() {
  const agents = useStore(app, (x) => x.s?.agents ?? 0), [way, setWay] = useState<'file' | 'agent' | 'self' | 'ask' | null>(null), at = way ?? (agents ? 'agent' : 'ask');
  const pick = (how: 'file' | 'agent' | 'self') => { setWay(how); counted('start_chosen', { how }); };
  if (at === 'file') return <WithFile back={() => setWay('ask')} />;
  if (at === 'self') return <WithSelf back={() => setWay('ask')} />;
  if (at === 'agent') return <WithAgent back={() => setWay('ask')} onFile={() => pick('file')} onSelf={() => pick('self')} />;
  return (
    <>
      <h1 className={h1}>{t.hi}</h1>
      <p className="mt-3 text-[1.15rem]">{T('Do you already have a family tree?', '¿Ya tenés un árbol familiar?', 'У вас уже есть семейное древо?')}</p>
      <div className="mt-5 grid gap-3">
        <Way title={T('Yes, on Ancestry, MyHeritage or another program', 'Sí, en Ancestry, MyHeritage u otro programa', 'Да, в Ancestry, MyHeritage или другой программе')} onClick={() => pick('file')}>{T('Bring it as a file. You see it right away, and what in it doesn\'t add up.', 'Traelo en un archivo. Lo ves enseguida, con lo que no cierra.', 'Загрузите его файлом. Вы сразу увидите древо и то, что в нём не сходится.')}</Way>
        <Way title={T('No, start right now with my name and parents', 'No, empezar ahora con mi nombre y mis padres', 'Нет, начать сейчас с себя и родителей')} onClick={() => pick('self')}>{T('Type your name and your parents\' names to see your tree in seconds. Connect an AI or invite family whenever you\'re ready.', 'Escribí tu nombre y el de tus padres para ver tu árbol en segundos. Conectá una IA o invitá a tu familia cuando quieras.', 'Введите своё имя и имена родителей, чтобы сразу увидеть древо. Подключить ИИ или пригласить родных можно позже.')}</Way>
        <Way title={T('Connect my AI to start from scratch', 'Conectar mi IA para empezar de cero', 'Подключить ИИ и начать с нуля')} onClick={() => pick('agent')}>{T('Connect Claude (free plan works), Cursor, Codex or ChatGPT. It asks who you remember, searches, and writes everything here.', 'Conectá Claude (anda con el plan gratis), Cursor, Codex o ChatGPT. Te pregunta a quién recordás, busca, y anota todo acá.', 'Подключите Claude (работает бесплатно), Cursor, Codex или ChatGPT. Он спросит, кого вы помните, поищет и всё запишет здесь.')}</Way>
      </div>
      <Small className="mt-5">{T('You can do both, in any order.', 'Podés hacer las dos cosas, en cualquier orden.', 'Можно сделать и то и другое, в любом порядке.')}</Small>
      <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[0.95rem] text-soft">
        <a data-press="invented family" className="underline underline-offset-[0.2em] hover:text-stamp" href={paths.demo[lang === 'es' ? 'es' : 'en']}>{T('Look at an example tree', 'Mirar un árbol de ejemplo', 'Посмотреть пример древа')}</a>
        <a className="underline underline-offset-[0.2em] hover:text-stamp" href={`${homePage()}#ask`}>{T('Or let us search for you', 'O dejanos buscar por vos', 'Или поручите поиск нам')}</a>
      </p>
    </>
  );
}

/** What comes after the first tree. It goes away when both are done, or when they close it. */
export function Next() {
  const agents = useStore(app, (x) => x.s?.agents ?? 0), shared = useStore(app, (x) => !!x.s?.share), [closed, setClosed] = useState(() => mem.get('next-closed', false));
  // Empty, and still there: the tree goes in the second row.
  if (closed || (agents > 0 && shared)) return <div />;
  return (
    <aside aria-label={T('What comes next', 'Qué sigue', 'Что дальше')} className="flex flex-wrap items-center gap-x-1 gap-y-0 border-b bg-sheet px-[1.15rem] py-1 text-[0.95rem] phone:px-2">
      <b className="px-2 font-semibold">{T('Next:', 'Ahora:', 'Дальше:')}</b>
      {!agents && <Button variant="plain" className="px-2 py-2" data-press="next connect" onClick={() => app.set({ tab: 'chat' })}>{T('Connect your AI', 'Conectá tu IA', 'Подключите ИИ')}<span className="font-normal text-soft phone:hidden"> {T('(find missing parents & check dates)', '(buscar padres y revisar fechas)', '(поиск предков и проверка дат)')}</span></Button>}
      {!shared && <Button variant="plain" className="px-2 py-2" data-press="family" onClick={() => turn('family')}>{t.share}</Button>}
      <Button variant="icon" size="sm" aria-label={t.close} data-press="next close" className="ml-auto" onClick={() => { mem.set('next-closed', true); setClosed(true); }}>×</Button>
    </aside>
  );
}
