'use client';

import { type ComponentProps, type FormEvent, Fragment, memo, type ReactNode, useRef, useState } from 'react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Small, Web } from '@/components/tree';
import { useExternalSync } from '@/hooks/use-external-sync';
import { TREES, typed } from '@/lib/browser';
import { useStore } from '@/lib/store';
import { api, app, bringTree, go, host, login, type Message, send, stop, t, take } from './state';

export const USAGE = 'https://chatgpt.com/settings/usage';

/** Bold and addresses. Everything else stays as text, because names and pages come from outside. */
export const Rich = ({ text }: { text: string }) => text.split(/(\*\*[^*\n]+\*\*|https?:\/\/[^\s)<>"]+)/).map((x, i) => (x.startsWith('**') && x.length > 4 ? <strong key={i} className="font-semibold">{x.slice(2, -2)}</strong> : /^https?:/.test(x) && URL.canParse(x) ? <Web key={i} href={x}>{new URL(x).hostname}</Web> : <Fragment key={i}>{x}</Fragment>));
const Words = ({ text }: { text: string }) => text.split(/\n{2,}/).filter((x) => x.trim()).map((x, i) => <p key={i} className="mb-3 whitespace-pre-line last:mb-0"><Rich text={x} /></p>);
const Pdf = () => <span className="grid h-20 w-16 place-items-center border bg-clean font-semibold">PDF</span>;
const thumb = 'block h-20 max-w-40 border object-cover';

/** One message. It never changes once it's there, so a long conversation doesn't slow down what's being written. */
export const Said = memo(function Said({ m }: { m: Message }) {
  return (
    <div className={cn('mb-[1.15rem]', m.role === 'user' && 'ml-10 bg-ground px-3.5 py-2.5 phone:ml-7 fold:ml-auto fold:w-fit fold:max-w-120')}>
      {!!m.pages?.length && <div className="mb-2 flex flex-wrap gap-2">{m.pages.map((id) => <a key={id} href={host.at(`/pages/${id}`)} target="_blank">{id.endsWith('.pdf') ? <Pdf /> : <img src={host.at(`/pages/${id}`)} alt="" loading="lazy" className={thumb} />}</a>)}</div>}
      <Words text={m.text} />
    </div>
  );
});

/** Brings a tree from another program. */
export function Bring({ children = t.bring, ...look }: { children?: ReactNode } & Pick<ComponentProps<typeof Button>, 'variant' | 'size' | 'className'>) {
  const pick = useRef<HTMLInputElement>(null);
  return <><Input ref={pick} type="file" accept={TREES} hidden onChange={(e) => { const f = e.currentTarget.files?.[0]; if (f) void bringTree(f); e.currentTarget.value = ''; }} /><Button variant="plain" {...look} onClick={() => pick.current?.click()}>{children}</Button></>;
}

export function Chat() {
  const s = useStore(app, (x) => x.s), live = useStore(app, (x) => x.live), note = useStore(app, (x) => x.note), log = useRef<HTMLDivElement>(null), low = useRef(true);
  // New words keep the end in sight, unless somebody went up to read.
  // oxlint-disable-next-line react/exhaustive-deps -- each of these makes the conversation longer
  useExternalSync(() => { const e = log.current; if (e && (low.current || live?.text === '')) e.scrollTop = e.scrollHeight; }, [s?.chat, live, note], 'dom');
  if (!s) return null;
  const { account, family, chat } = s, starter = 'bg-ground px-3.5 py-3', brought = Object.values(family.sources).some((x) => x.kind === 'file');
  return (
    <section aria-label="Chat" className="flex min-h-0 flex-col border-r bg-sheet phone:border-r-0">
      <div ref={log} aria-live="polite" onScroll={(e) => { const x = e.currentTarget; low.current = x.scrollHeight - x.scrollTop - x.clientHeight < 80; }} className="flex-1 overflow-y-auto px-[1.15rem] pt-6 pb-2.5 [overflow-wrap:anywhere] phone:px-4 phone:pt-5">
        {!chat.length && !live && (
          <div className="pt-[6vh] phone:pt-4">
            <h1 className="text-[2.6rem] phone:text-[2.2rem]">{t.hi}</h1>
            <p className="mt-3.5 text-soft">{t.hiText}</p>
            <div className="mt-6 grid gap-2">{account.mode && (brought ? [t.audit] : (t.first as string[])).map((x) => <Button key={x} variant="card" className={starter} onClick={() => void send(x)}>{x}</Button>)}{!family.root && <Bring variant="card" className={starter} />}</div>
            {!family.root && <Small className="mt-3">{t.bringText}</Small>}
          </div>
        )}
        {chat.map((m, i) => <Said key={i} m={m} />)}
        {live && <div className="mb-[1.15rem]"><Words text={live.text} /><p className={cn('text-[0.95rem] text-soft', live.text && 'mt-2.5')}>{live.doing || `${t.thinking}…`}</p></div>}
        {note && <p role="alert" className="mb-3 bg-wash px-3.5 py-3">{note}</p>}
      </div>
      {account.mode ? <Composer /> : <SignIn />}
    </section>
  );
}

const foot = 'border-t px-[1.15rem] pt-3 pb-4 phone:px-4 phone:pt-2.5 phone:pb-[max(0.7rem,env(safe-area-inset-bottom))]';
function Composer() {
  const { draft, files, live, ready } = useStore(app, (x) => x), mode = useStore(app, (x) => x.s?.account.mode), box = useRef<HTMLTextAreaElement>(null), pick = useRef<HTMLInputElement>(null);
  useExternalSync(() => { if (ready) box.current?.focus(); }, [ready], 'dom');
  return (
    <form className={foot} onSubmit={(e) => { e.preventDefault(); if (live) stop(); else void send(draft); }}>
      {files.length > 0 && <div className="mb-2 flex flex-wrap gap-2">{files.map((f, i) => <span key={f.url.slice(-40)} className="relative">{f.type === 'application/pdf' ? <Pdf /> : <img src={f.url} alt="" className={thumb} />}<Button variant="icon" size="sm" aria-label={t.close} className="absolute -top-1.5 -right-1.5 size-[1.6rem] rounded-full bg-album text-base text-white hover:text-white" onClick={() => app.set({ files: files.filter((_, j) => j !== i) })}>×</Button></span>)}</div>}
      <Textarea ref={box} rows={2} value={draft} placeholder={t.place} aria-label={t.place} className="mb-2 max-h-[40vh] min-h-16 resize-y phone:min-h-14 phone:resize-none" onChange={(e) => app.set({ draft: e.currentTarget.value })} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!live) void send(draft); } }} />
      <Input ref={pick} type="file" accept="image/png,image/jpeg,image/webp,image/gif,application/pdf" multiple hidden onChange={(e) => { const all = [...(e.currentTarget.files ?? [])]; e.currentTarget.value = ''; void take(all); }} />
      <div className="flex items-center gap-4">
        <Button variant="plain" onClick={() => pick.current?.click()}>{t.add}</Button>
        <span className="flex-1 text-right text-[0.85rem] text-soft phone:invisible">{mode === 'plan' ? <>{t.plan} · <Web href={USAGE} className="whitespace-nowrap">{t.usage}</Web></> : t.key}</span>
        <Button type="submit" variant={live ? 'line' : 'default'}>{live ? t.stop : t.send}</Button>
      </div>
    </form>
  );
}
function SignIn() {
  const { waiting } = useStore(app, (x) => x), refused = useStore(app, (x) => x.s?.account.planRefused), [ask, setAsk] = useState(false);
  const save = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); app.set({ note: null }); go(api('/api/key', { key: typed(e.currentTarget, 'key') })); };
  return (
    <div className={foot}>
      {refused && <p className="mb-3 bg-wash px-3.5 py-3">{t.refused}</p>}
      <Button variant="bare" onClick={() => void login()} className="min-h-12 w-full bg-(--gpt) text-center font-semibold text-(--gpt-ink) hover:bg-(--gpt-hover)">{t.login}</Button><Small className="my-2.5">{waiting ? t.loginWait : t.loginText}</Small>
      {ask ? <form onSubmit={save}><Label htmlFor="key">{t.keyLabel}</Label><div className="flex gap-3"><Input id="key" name="key" type="password" autoComplete="off" required autoFocus /><Button type="submit">{t.save}</Button></div><Small className="mt-2.5">{t.keyText}</Small></form>
        : <Button variant="plain" onClick={() => setAsk(true)}>{t.keyAsk}</Button>}
    </div>
  );
}
