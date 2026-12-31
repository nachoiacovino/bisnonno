'use client';

// The windows for sharing a tree that was opened from a file, and for keeping it. A new link needs an account: lib/trees.ts checks it too.
import { type FormEvent, type ReactNode, useRef, useState } from 'react';
import { cn } from 'cn';
import { Google } from '@/components/google';
import { Small } from '@/components/tree/bits';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Input, NativeSelect } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Copy, Sure } from '@/components/windows';
import { useExternalSync } from '@/hooks/use-external-sync';
import { counted, mem, TREES } from '@/lib/browser';
import { paths } from '@/lib/i18n';
import { count, LANGS, lang, some, T } from '@/lib/say';
import { PAGES } from '@/lib/shared-tree';
import { useStore } from '@/lib/store';
import type { Lang } from '@/lib/types';
import type { Why } from '@/lib/waiting';
import { openWindow } from '@/lib/windows';
import * as tree from './state';

const link = 'underline underline-offset-[0.2em] hover:text-stamp';
/** "Share with my family", pressed. What comes next depends on whether they have an account, and on what is in it. */
export async function shareNow() {
  const who = await tree.askWho();
  counted('link_asked', { account: who.email ? 'yes' : 'no' });
  openWindow((close) => (who.people ? <Apart close={close} /> : <Join why="link" close={close} />));
}
/** They already have a tree in their account and want a link only for this one. */
export const shareApart = async () => { if ((await tree.askWho()).email) openWindow((close) => <Apart close={close} />); else await shareNow(); };

/** Before Google: what the account is for, and what it changes for a file that hadn't left this browser. */
function Join({ why, close }: { why: Why; close: () => void }) {
  const who = useStore(tree.store, (s) => s.who), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const go = () => { if (busy) return; setBusy(true); setFailed(false); tree.toAccount(why).catch((e: unknown) => { console.error(e); setBusy(false); setFailed(true); }); };
  return (
    <>
      <DialogTitle>{why === 'link' ? T('Share with your family', 'Compartir con tu familia', 'Поделиться с семьёй', 'Compartilhar com sua família', 'Mit deiner Familie teilen') : T('Save your tree', 'Guardar tu árbol', 'Сохранить древо', 'Salvar sua árvore', 'Deinen Stammbaum speichern')}</DialogTitle>
      <p className="mt-3">{why === 'link'
        ? T('To make the link you need a free account. It keeps the tree and the link, so you don\'t lose them, and shows you what your family writes. They don\'t need an account.', 'Para crear el enlace necesitás una cuenta gratis. Guarda el árbol y el enlace, así no los perdés, y te muestra lo que escribe tu familia. Ellos no necesitan cuenta.', 'Чтобы создать ссылку, нужен бесплатный аккаунт. В нём хранятся древо и ссылка, поэтому они не потеряются, и видно, что пишет семья. Родным аккаунт не нужен.', 'Para criar o link você precisa de uma conta grátis. Ela guarda a árvore e o link, para você não os perder, e mostra o que sua família escreve. Eles não precisam de conta.', 'Für den Link brauchst du ein kostenloses Konto. Es bewahrt den Stammbaum und den Link auf, damit nichts verloren geht, und zeigt dir, was deine Familie schreibt. Sie braucht kein Konto.')
        : T('In a free account it opens on any of your devices, your AI can work on it, and your family can see it and comment.', 'En una cuenta gratis lo abrís en cualquiera de tus dispositivos, tu IA puede trabajar en él, y tu familia puede verlo y comentar.', 'В бесплатном аккаунте древо открывается на любом вашем устройстве, с ним может работать ваш ИИ, а семья может его смотреть и комментировать.', 'Em uma conta grátis ela abre em qualquer aparelho seu, sua IA pode trabalhar nela, e sua família pode vê-la e comentar.', 'In einem kostenlosen Konto öffnet er sich auf jedem deiner Geräte, deine KI kann daran arbeiten, und deine Familie kann ihn sehen und kommentieren.')}</p>
      <div className="mt-4 bg-ground px-3.5 py-3">
        <p><b className="font-semibold">{T('We can read what is in an account.', 'Lo que hay en una cuenta lo podemos leer.', 'То, что хранится в аккаунте, мы можем прочитать.', 'O que está em uma conta, nós podemos ler.', 'Was in einem Konto liegt, können wir lesen.')}</b> {T('So far this file hasn\'t left your browser. In the account we store all of it, also what it says about living people. No AI gets it unless you connect yours or ask us to search for you, and you can delete it whenever you like.', 'Hasta ahora este archivo no salió de tu navegador. En la cuenta lo guardamos entero, también lo que dice de la gente viva. Ninguna IA lo recibe si no conectás la tuya o nos pedís que busquemos por vos, y lo podés borrar cuando quieras.', 'Пока этот файл не покидал ваш браузер. В аккаунте мы храним его целиком, вместе с данными о живых. Ни один ИИ его не получит, если вы не подключите свой или не попросите нас поискать за вас, и всё можно удалить в любой момент.', 'Até agora este arquivo não saiu do seu navegador. Na conta nós o guardamos inteiro, também o que diz sobre pessoas vivas. Nenhuma IA o recebe se você não conectar a sua ou nos pedir que procuremos por você, e você pode apagar tudo quando quiser.', 'Bisher hat diese Datei deinen Browser nicht verlassen. Im Konto speichern wir sie ganz, auch was sie über lebende Personen sagt. Keine KI bekommt sie, außer du verbindest deine eigene oder bittest uns, für dich zu suchen, und du kannst jederzeit alles löschen.')} <a className={link} href={paths.privacy[lang === 'es' ? 'es' : 'en']} target="_blank">{T('What we keep', 'Qué guardamos', 'Что мы храним (на английском)', 'O que guardamos (em inglês)', 'Was wir speichern (auf Englisch)')}</a></p>
      </div>
      {(lang === 'pt' || lang === 'de') && <Small className="mt-3">{T('', '', '', 'A conta ainda não fala português: está em inglês, espanhol e russo. O link da sua família, sim.', 'Das Konto gibt es noch nicht auf Deutsch, nur auf Englisch, Spanisch und Russisch. Der Link für deine Familie ist auf Deutsch.')}</Small>}
      <div className="mt-5">
        {who?.email ? <><p className="mb-3">{T('You\'re signed in as', 'Entraste como', 'Вы вошли как', 'Você entrou como', 'Du bist angemeldet als')} <b className="font-semibold">{who.email}</b>.</p><Button size="big" disabled={busy} onClick={go}>{T('Save it in my account', 'Guardarlo en mi cuenta', 'Сохранить в аккаунте', 'Salvar na minha conta', 'In meinem Konto speichern')}</Button></>
          : <Google go={go}>{T('Continue with Google', 'Continuar con Google', 'Продолжить с Google', 'Continuar com o Google', 'Weiter mit Google')}</Google>}
      </div>
      <Small role="alert" className="mt-2">{failed && <>{T('This browser can\'t keep the tree while you sign in.', 'Este navegador no puede guardar el árbol mientras entrás.', 'Этот браузер не может сохранить древо, пока вы входите.', 'Este navegador não consegue guardar a árvore enquanto você entra.', 'Dieser Browser kann den Stammbaum während der Anmeldung nicht aufbewahren.')} <a className={link} href="/app/">{T('Sign in first, and choose the file there', 'Entrá primero, y elegí el archivo ahí', 'Сначала войдите и выберите файл там', 'Entre primeiro e escolha o arquivo lá', 'Melde dich zuerst an und wähle die Datei dort')}</a></>}</Small>
      <DialogFooter><Button variant="plain" onClick={close}>{T('Not now', 'Ahora no', 'Не сейчас', 'Agora não', 'Nicht jetzt')}</Button></DialogFooter>
    </>
  );
}

/** An account holds one tree and theirs has one, so this one gets a link of its own. The account doesn't notice. */
function Apart({ close }: { close: () => void }) {
  const { raw, title } = tree.store.get(), who = useStore(tree.store, (s) => s.who), living = Object.values(raw?.people ?? {}).filter((p) => p.living).length, n = who?.people ?? 0, [name, setName] = useState(title), [hide, setHide] = useState(true), [said, setSaid] = useState<ReactNode>(''), [busy, setBusy] = useState(false);
  const make = async () => { setBusy(true); setSaid(T('Locking it…', 'Cifrando…', 'Шифруем…', 'Criptografando…', 'Wird verschlüsselt…')); try { await tree.share(name, hide, setSaid); close(); openWindow((shut) => <Sharing close={shut} />); } catch (e) { setBusy(false); setSaid(tree.say(e)); } };
  return (
    <>
      <DialogTitle>{T('A separate link for this tree', 'Un enlace aparte para este árbol', 'Отдельная ссылка для этого древа', 'Um link separado para esta árvore', 'Ein eigener Link für diesen Stammbaum')}</DialogTitle>
      {n > 0 && <p className="mt-3">{T(`Your account already has a tree, with ${count(n)} people, and it holds only one. That one stays as it is.`, `Tu cuenta ya tiene un árbol, con ${count(n)} personas, y entra uno solo. Ese queda como está.`, `В вашем аккаунте уже есть древо (${count(n)} ${some(n, 'человек', 'человека', 'человек')}), а помещается только одно. Оно останется как есть.`, `Sua conta já tem uma árvore, com ${count(n)} pessoas, e só cabe uma. Essa fica como está.`, `In deinem Konto ist schon ein Stammbaum mit ${count(n)} Personen, und es fasst nur einen. Der bleibt, wie er ist.`)}</p>}
      <p className="mt-3">{T('Whoever has this link can see the tree and comment, without an account. It\'s encrypted in your browser, so we can\'t read it, and we can\'t recover the link if you lose it.', 'Quien tenga este enlace puede ver el árbol y comentar, sin cuenta. Se cifra en tu navegador: no podemos leerlo, ni recuperar el enlace si lo perdés.', 'Все, у кого есть эта ссылка, могут смотреть древо и писать комментарии без регистрации. Древо шифруется в вашем браузере: мы не можем ни прочитать его, ни восстановить потерянную ссылку.', 'Quem tiver este link pode ver a árvore e comentar, sem conta. Ela é criptografada no seu navegador: não conseguimos ler, nem recuperar o link se você o perder.', 'Wer diesen Link hat, kann den Stammbaum ohne Konto sehen und kommentieren. Er wird in deinem Browser verschlüsselt: Wir können ihn nicht lesen und einen verlorenen Link nicht wiederherstellen.')}</p>
      <p className="mt-3"><Label htmlFor="sh-t">{T('Name of the tree', 'Nombre del árbol', 'Название древа', 'Nome da árvore', 'Name des Stammbaums')}</Label><Input id="sh-t" maxLength={80} value={name} onInput={(e: FormEvent<HTMLInputElement>) => setName(e.currentTarget.value)} /></p>
      {living > 0 && <Label className="mt-4 flex gap-2.5 font-normal"><Checkbox checked={hide} onCheckedChange={(to) => setHide(to === true)} className="mt-1" /><span>{T(`Only show the names of ${count(living)} people who may be alive, without dates, places, notes or pictures.`, `Mostrar solo el nombre de ${count(living)} personas que pueden estar vivas, sin fechas, lugares, notas ni fotos.`, `Показывать только имена живых (${count(living)} ${some(living, 'человек', 'человека', 'человек')}): без дат, мест, заметок и снимков.`, `Mostrar só o nome de ${count(living)} pessoas que podem estar vivas, sem datas, lugares, notas nem fotos.`, `Von ${count(living)} Personen, die noch leben könnten, nur den Namen zeigen, ohne Daten, Orte, Notizen oder Bilder.`)}</span></Label>}
      <Small role="alert" className="mt-2">{said}</Small>
      <DialogFooter><Button variant="plain" onClick={close}>{T('Not now', 'Ahora no', 'Не сейчас', 'Agora não', 'Nicht jetzt')}</Button><Button disabled={busy} onClick={() => void make()}>{T('Create the link', 'Crear el enlace', 'Создать ссылку', 'Criar o link', 'Link erstellen')}</Button></DialogFooter>
    </>
  );
}
/** The link is made: the family's, and the one only for whoever made it. */
export function Sharing({ close }: { close: () => void }) {
  const shared = useStore(tree.store, (s) => s.shared), [speaks, setSpeaks] = useState<Lang>(lang), [said, setSaid] = useState(''), pick = useRef<HTMLInputElement>(null);
  const replace = async (f: File) => { setSaid(T('Reading…', 'Leyendo…', 'Читаем…', 'Lendo…', 'Wird gelesen…')); try { await tree.replaceWith(f, setSaid); close(); } catch (e) { setSaid((e as { status?: number }).status === undefined ? T('That is not a GEDCOM file.', 'Ese no es un archivo GEDCOM.', 'Это не файл GEDCOM.', 'Esse não é um arquivo GEDCOM.', 'Das ist keine GEDCOM-Datei.') : tree.say(e)); } };
  if (!shared) return null;
  return (
    <>
      <DialogTitle>{T('Your tree is shared', 'Tu árbol está compartido', 'Древо открыто для семьи', 'Sua árvore está compartilhada', 'Dein Stammbaum ist geteilt')}</DialogTitle>
      <p className="mt-3 font-semibold">{T('For your family', 'Para tu familia', 'Для семьи', 'Para sua família', 'Für deine Familie')}</p>
      {/* The link opens in the language of whoever gets it. */}
      <Copy key={speaks} value={shared.link(location.origin + PAGES[speaks])} />
      <p className="mt-2 flex items-center gap-3"><Label htmlFor="sh-l" className="flex-none">{T('They read it in', 'Lo leen en', 'На каком языке', 'Eles leem em', 'Sie lesen ihn auf')}</Label><NativeSelect id="sh-l" value={speaks} onChange={(e) => setSpeaks(e.currentTarget.value as Lang)}>{Object.entries(LANGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</NativeSelect></p>
      <p className="mt-5"><b className="font-semibold">{T('Only for you', 'Solo para vos', 'Только для вас', 'Só para você', 'Nur für dich')}</b><br /><span className="text-[0.92rem] text-soft">{T('Opens it on another device as the owner, so you can update or delete it. Keep it somewhere safe: we can\'t recover it.', 'Lo abre en otro dispositivo como dueño, para actualizarlo o borrarlo. Guardalo bien: no podemos recuperarlo.', 'Открывает древо как хозяину: можно обновить или удалить. Сохраните её, восстановить мы не сможем.', 'Abre a árvore em outro aparelho como dono, para atualizar ou apagar. Guarde bem: não conseguimos recuperar.', 'Öffnet ihn auf einem anderen Gerät als Besitzer, zum Aktualisieren oder Löschen. Bewahre ihn sicher auf: Wir können ihn nicht wiederherstellen.')}</span></p>
      <Copy value={shared.link(tree.base(), { owner: true })} />
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
        <Input ref={pick} type="file" accept={TREES} hidden onChange={(e) => { const f = e.currentTarget.files?.[0]; if (f) void replace(f); e.currentTarget.value = ''; }} />
        <Button variant="plain" onClick={() => pick.current?.click()}>{T('Replace with a newer file', 'Reemplazar por un archivo más nuevo', 'Заменить новым файлом', 'Substituir por um arquivo mais novo', 'Durch eine neuere Datei ersetzen')}</Button>
        <Sure ask={T('Delete the tree and every comment? Press again', '¿Borrar el árbol y todos los comentarios? Tocá de nuevo', 'Удалить древо и все комментарии? Нажмите ещё раз', 'Apagar a árvore e todos os comentários? Toque de novo', 'Stammbaum und alle Kommentare löschen? Noch einmal tippen')} work={() => tree.remove().then(close, (e) => tree.say(e))}>{T('Delete it', 'Borrarlo', 'Удалить', 'Apagar', 'Löschen')}</Sure>
      </div>
      <Small role="alert" className="mt-2">{said}</Small>
      <DialogFooter><Button onClick={close}>{T('Done', 'Listo', 'Готово', 'Pronto', 'Fertig')}</Button></DialogFooter>
    </>
  );
}

let shown = false;
/** Under a tree that came from a file. It has its own row, so it never covers anything, and closing it is for good. */
export function Suggest({ className }: { className?: string }) {
  const fresh = useStore(tree.store, (s) => !s.shared && !!s.file && !!s.who && !s.who.people), [closed, setClosed] = useState(() => mem.get('account-closed', false)), here = fresh && !closed;
  useExternalSync(() => { if (here && !shown) { shown = true; counted('account_suggested', { how: 'shown' }); } }, [here], 'servidor');
  if (!here) return null;
  const save = () => { counted('account_suggested', { how: 'used' }); openWindow((close) => <Join why="save" close={close} />); }, shut = () => { counted('account_suggested', { how: 'closed' }); mem.set('account-closed', true); setClosed(true); };
  return (
    <aside data-suggest aria-label={T('Save your tree', 'Guardar tu árbol', 'Сохранить древо', 'Salvar sua árvore', 'Deinen Stammbaum speichern')} className={cn('flex items-center gap-x-5 border-t border-ink bg-sheet py-2 phone:py-1.5 pr-2 pl-[1.15rem] phone:gap-x-2.5 phone:pr-1 phone:pl-4', className)}>
      <p className="flex-1 phone:hidden"><b className="font-semibold">{T('Nothing is saved yet.', 'Todavía no está guardado.', 'Древо пока не сохранено.', 'Ainda não está salva.', 'Noch ist nichts gespeichert.')}</b> {T('With a free account it opens on any device, your AI can work on it, and your family can comment.', 'Con una cuenta gratis lo abrís en cualquier dispositivo, tu IA puede trabajar en él y tu familia puede comentar.', 'С бесплатным аккаунтом оно откроется на любом устройстве, с ним сможет работать ваш ИИ, а семья сможет комментировать.', 'Com uma conta grátis ela abre em qualquer aparelho, sua IA pode trabalhar nela e sua família pode comentar.', 'Mit einem kostenlosen Konto öffnet er sich auf jedem Gerät, deine KI kann daran arbeiten und deine Familie kommentieren.')}</p>
      <p className="hidden flex-1 text-[0.92rem] leading-snug phone:block">{T('Save it for any device, your AI and your family.', 'Guardalo para tus dispositivos, tu IA y tu familia.', 'Сохраните для всех устройств, ИИ и семьи.', 'Salve para seus aparelhos, sua IA e sua família.', 'Für alle Geräte, deine KI und deine Familie.')}</p>
      <Button className="phone:px-3" onClick={save}><span className="phone:hidden">{T('Save my tree', 'Guardar mi árbol', 'Сохранить древо', 'Salvar minha árvore', 'Stammbaum speichern')}</span><span className="hidden phone:inline">{T('Save', 'Guardar', 'Сохранить', 'Salvar', 'Speichern')}</span></Button>
      <Button variant="icon" size="sm" aria-label={T('Close', 'Cerrar', 'Закрыть', 'Fechar', 'Schließen')} onClick={shut}>×</Button>
    </aside>
  );
}
