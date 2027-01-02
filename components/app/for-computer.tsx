'use client';

// At the door, for whoever came from X on their phone and is still inside its browser: the link by email, to come in on their computer, where the file with their tree and their AI mostly are.
// The website's home page has the same. lib/server/start.js sends the email.
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { counted, typed } from '@/lib/browser';
import { SITE } from '@/lib/config';
import { inApp as T, lang } from '@/lib/say';

const LINK = `${SITE}/app/`, used = (how: string) => counted('link_for_computer', { how });
const wrong = (error: string) => ({
  email: T('That email address isn\'t complete.', 'A ese email le falta algo.', 'Адрес почты неполный.'),
  busy: T('We can\'t send more emails right now. Use the link below, or try again later.', 'Ahora no podemos mandar más emails. Usá el enlace de abajo, o probá más tarde.', 'Сейчас мы не можем отправить больше писем. Воспользуйтесь ссылкой ниже или попробуйте позже.'),
} as Record<string, string>)[error] ?? T('It didn\'t go through. Try again, or use the link below.', 'No se pudo enviar. Probá de nuevo, o usá el enlace de abajo.', 'Не отправилось. Попробуйте ещё раз или воспользуйтесь ссылкой ниже.');

/** The same one each time, or every redraw would take them back to the box. */
const write = (x: HTMLInputElement | null) => x?.focus();

export function ForComputer() {
  const [step, setStep] = useState<'closed' | 'open' | 'busy' | 'done'>('closed'), [said, setSaid] = useState(''), [shares, setShares] = useState(false);
  function open() { setShares(typeof navigator.share === 'function'); setStep('open'); used('asked'); }
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = typed(e.currentTarget, 'email');
    if (!email || !e.currentTarget.checkValidity()) { setSaid(wrong('email')); write(e.currentTarget.querySelector('input')); return; }
    setStep('busy'); setSaid('');
    let error = 'send';
    try {
      const r = await fetch('/api/start/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, lang }) });
      if (r.ok) { used('email'); setStep('done'); return setSaid(T('Done. Open your email on your computer: the link is there. If you can\'t see it, look in spam.', 'Listo. Abrí tu email en la computadora: ahí está el enlace. Si no lo ves, mirá en spam.', 'Готово. Откройте почту на компьютере: ссылка там. Если её не видно, загляните в спам.')); }
      error = ((await r.json()) as { error: string }).error;
    } catch { /* offline: the same as one that didn't go */ }
    setStep('open'); setSaid(wrong(error));
  }
  async function share() {
    try { await navigator.share({ url: LINK }); used('shared'); }
    // They closed it, or this browser says it can and it can't.
    catch (e) { if ((e as Error).name !== 'AbortError') setShares(false); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(LINK); setSaid(T('Copied. Paste it somewhere you can open on your computer.', 'Copiado. Pegalo donde lo puedas abrir en la computadora.', 'Скопировано. Вставьте туда, откуда откроете на компьютере.')); used('copied'); }
    // It isn't allowed here, so the link itself goes on the page, to copy by hand.
    catch { setSaid(LINK); }
  }
  const asking = step === 'open' || step === 'busy';
  return (
    <div className="mb-4 hidden max-w-[22rem] handheld:block">
      {step === 'closed' && <Button variant="line" size="big" className="w-full px-3" onClick={open}>{T('Send me the link for my computer', 'Mandame el enlace para la compu', 'Прислать ссылку для компьютера')}</Button>}
      {asking && (
        <form onSubmit={(e) => void send(e)} noValidate>
          <Label htmlFor="later-email" className="mb-1.5 block">{T('Your email', 'Tu email', 'Ваша почта')}</Label>
          <div className="flex gap-2">
            {/* They just pressed a button to write here. */}
            <Input ref={write} id="later-email" name="email" type="email" inputMode="email" required maxLength={200} autoComplete="email" autoCapitalize="none" enterKeyHint="send" className="flex-1" />
            <Button type="submit" disabled={step === 'busy'} className="min-h-12">{step === 'busy' ? T('Sending…', 'Enviando…', 'Отправляем…') : T('Send', 'Enviar', 'Отправить')}</Button>
          </div>
          <p className="mt-2 text-[0.95rem] text-soft">{T('One email, with the link.', 'Un solo email, con el enlace.', 'Одно письмо со ссылкой.')}</p>
        </form>
      )}
      <p role="status" className="mt-2 empty:hidden">{said}</p>
      {asking && <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1">{shares && <Button variant="plain" onClick={() => void share()}>{T('Or share to Notes, WhatsApp…', 'O compartilo por WhatsApp, Notas…', 'Или отправить в заметки, мессенджер…')}</Button>}<Button variant="plain" onClick={() => void copy()}>{shares ? T('Copy link', 'Copiar enlace', 'Скопировать ссылку') : T('Or copy the link', 'O copiá el enlace', 'Или скопируйте ссылку')}</Button></p>}
    </div>
  );
}
