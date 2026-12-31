'use client';

import { type ComponentType, useRef } from 'react';
import { cn } from 'cn';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Close, Leads, Lines, NameButton, Small, Web } from '@/components/tree';
import { useTree } from '@/components/tree/context';
import { MergeWith } from '@/components/tree/doubles';
import { Born, Died, Doubts, imported, Life, Papers, Relatives } from '@/components/tree/person';
import { PageShot } from '@/components/tree/pictures';
import { PHOTOS } from '@/lib/browser';
import { word } from '@/lib/events.js';
import { relation } from '@/lib/kin.js';
import { notes as notesIn, reason } from '@/lib/plain.js';
import { inMemory, sureOf } from '@/lib/proof.js';
import { inApp as T, lang, upper } from '@/lib/say';
import { useStore } from '@/lib/store';
import type { Link, Person, Second, Source } from '@/lib/types';
import { api, app, asksAbout, asPicture, go, gradeName, host, joiner, reread, see, send, setPhoto, t } from './state';

/** The page itself, first as a picture and then as big as it goes. */
function Page({ s, small = false }: { s: Source; small?: boolean }) {
  if (!s.page) return null;
  if (s.page.endsWith('.pdf')) return <p><a href={host.at(`/pages/${s.page}`)} target="_blank" className="underline underline-offset-[0.2em] hover:text-stamp">{word('see', lang)}</a></p>;
  return <PageShot p={asPicture(s)} small={small} />;
}
/** Another AI read the page without knowing what we say it says. */
function SecondReading({ l, x }: { l: Link; x?: Second }) {
  const { family } = useTree(), live = useStore(app, (s) => !!s.live), mode = useStore(app, (s) => s.s?.account.mode), page = l.sources.some((id) => family.sources[id].kind === 'record' && family.sources[id].page);
  return (
    <>
      {x && <div className={cn('my-2.5 px-3 py-2.5', x.result === 'differs' ? 'bg-wash' : 'bg-ground')}><p><b className="font-semibold">{t.second[x.result]}</b></p>{x.notes?.map((n, i) => <Small key={i} className="mt-1">{t.saw(n as never)}{n.page && <> <a className="underline underline-offset-[0.2em]" href={host.at(`/pages/${n.page}`)} target="_blank">{t.open}</a></>}</Small>)}</div>}
      {page && (!x || x.result === 'unread') && mode && <Button variant="plain" disabled={live} onClick={() => reread(l)}>{t.reread}</Button>}
    </>
  );
}
/** One parent, for whoever is checking the tree: what it stands on, and the button that only a person can press. */
function Parent({ l }: { l: Link }) {
  const { family, title } = useTree(), doc = l.sources.some((x) => family.sources[x].kind === 'record'), stands = l.sources.map((x) => family.sources[x]).filter((x) => !imported(x)), why = reason(l.why, lang), says = asksAbout(l), sure = sureOf(l);
  const check = (ok: boolean, known = false) => go(api('/api/check', { child: l.child, parent: l.parent, ok, known }));
  return (
    <div className="border-t py-3">
      <p className="mb-2"><NameButton p={family.people[l.parent]} /><Badge variant={sure}>{gradeName(l)}</Badge></p>
      {why && <p className="mb-2">{why}</p>}
      {stands.length ? stands.map((x) => <div key={x.id} className="my-3"><Page s={x} small /><p className="mt-1.5">{x.url ? <Web href={x.url}>{title(x)}</Web> : <b className="font-semibold">{title(x)}</b>}{x.told_by && <span className="text-[0.9rem] text-soft"> {t.said}: {x.told_by}</span>}</p></div>) : <Small className="mb-2">{l.grade === 'proven' || sure === 'family' ? t.known : t.noPaper}</Small>}
      <SecondReading l={l} x={l.second} />
      {says && <div className="my-2.5 bg-ground px-3 py-2.5"><p><b className="font-semibold">{says[0]}</b></p><Lines className="mt-1 text-[0.9rem] text-soft">{says[1]}</Lines></div>}
      {l.grade === 'proven' ? <Small>{l.checked && (l.via ? T(`You told ${l.via.by} that you read the document. `, `Le dijiste a ${l.via.by} que leíste el documento. `, `Вы сказали агенту ${l.via.by}, что прочитали документ. `) : `${t.checked} `)}<Button variant="plain" size="sm" onClick={() => check(false)}>{l.checked ? t.uncheck : t.unprove}</Button></Small>
        : (l.grade === 'probable' || (doc && l.second?.result === 'differs')) && (doc || l.said === 'proven' ? <Button variant="line" onClick={() => check(true)}>{t.check}</Button> : sure !== 'family' && <Small>{t.needs}</Small>)}
      {sure === 'family' && <Small><Button variant="plain" size="sm" onClick={() => check(false)}>{T('It isn\'t certain', 'No es seguro', 'Это не точно')}</Button></Small>}
      {(sure === 'probable' || sure === 'lead' || (sure === 'family' && l.doubted)) && inMemory(family.people[l.parent]) && <p className="mt-1"><Button variant="plain" onClick={() => check(true, true)}>{T('My family knew them, and this is certain', 'Mi familia los conoció y es seguro', 'Моя семья знала их, это точно')}</Button></p>}
    </div>
  );
}

export function PersonPanel({ p, Comments }: { p: Person; Comments?: ComponentType<{ p: Person }> }) {
  const { family } = useTree(), live = useStore(app, (s) => !!s.live), mode = useStore(app, (s) => s.s?.account.mode), pick = useRef<HTMLInputElement>(null);
  const links = family.links.filter((l) => l.child === p.id), solid = links.filter((l) => l.grade !== 'lead'), leads = links.filter((l) => l.grade === 'lead'), who = upper(relation(family as never, family.root, p.id, lang, { bare: true }) as string | null);
  // The file it all came from isn't a paper about anybody.
  const papers = [...new Set([...(p.sources ?? []), ...links.flatMap((l) => l.sources)])].map((x) => family.sources[x]).filter((x) => x && !imported(x)), about = notesIn(p.notes, lang) as string | undefined;
  return (
    <>
      <Close onClick={() => see(null)} />
      {p.photo && <div className="mount print mt-2 mb-6 ml-1.5 w-fit p-2"><img src={host.at(`/pages/${p.photo}`)} alt="" className="block h-44 w-36 object-cover" /></div>}
      <h2 className="mb-2 pr-10 text-[1.9rem]">{p.name}</h2>
      {who && <p className="mb-2 font-heading text-[1.15rem] text-soft italic">{who}</p>}
      <Born p={p} /><Died p={p} /><Doubts p={p} />
      {about && <Lines className="mt-2">{about}</Lines>}
      <Relatives p={p} mark={(l) => <Badge variant={sureOf(l)}>{gradeName(l)}</Badge>} />
      {solid.length < 2 && !p.living && mode && <Button disabled={live} onClick={() => void send(t.lookMsg(p.name))}>{t.look(p.name)}</Button>}
      {leads.length > 0 && <Leads title={t.maybe}>{leads.map((l) => <Parent key={l.parent} l={l} />)}</Leads>}
      {Comments && <Comments p={p} />}
      <Life p={p} />
      <Papers list={papers} shot={(s) => <Page s={s} />} kind={(x) => (x.told_by || x.kind === 'web' || x.kind === 'memory') && <Small className="mb-1.5">{(t.kind as Record<string, string>)[x.kind]}{x.told_by && `. ${t.said}: ${x.told_by}`}</Small>} />
      {/* What only matters to whoever is checking the tree stays folded, so it doesn't get in the way of reading. */}
      {solid.length > 0 && <Collapsible key={String(solid.some((l) => asksAbout(l)))} id="checks" className="my-5 border-t pt-2.5" defaultOpen={solid.some((l) => asksAbout(l))}><CollapsibleTrigger data-press="sources and proof" className="py-1">{word('sure', lang)}</CollapsibleTrigger><CollapsibleContent>{solid.map((l) => <Parent key={l.parent} l={l} />)}</CollapsibleContent></Collapsible>}
      <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Input ref={pick} type="file" accept={PHOTOS} hidden onChange={(e) => { const f = e.currentTarget.files?.[0]; if (f) go(setPhoto(p.id, f)); e.currentTarget.value = ''; }} />
        <Button variant="plain" data-press="add photo" onClick={() => pick.current?.click()}>{p.photo ? t.photoNew : t.photo}</Button>
        {p.photo && <Button variant="plain" data-press="remove photo" onClick={() => go(setPhoto(p.id, null))}>{t.photoOff}</Button>}
        <span data-press="same person"><MergeWith p={p} how={joiner} /></span>
      </p>
      {p.id !== family.root && <p className="mt-3"><Button variant="plain" data-press="start from here" onClick={() => go(api('/api/root', { id: p.id }))}>{t.rootHere}</Button></p>}
    </>
  );
}
