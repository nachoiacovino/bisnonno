import type { ReactNode } from 'react';
import { cn } from 'cn';
import { Small } from '@/components/tree/bits';
import { Badge } from '@/components/ui/badge';
import { Research, type ResearchState } from './research';
import { Send } from './send';
import { Table, TableBody, TableCell, TableHead, TableRow } from '@/components/ui/table';

interface Agent { name: string; can: string[]; made: Date; used: Date | null }
interface Did { changes: number; searches: number; last?: Date | null }
/** relatives: how many browsers said who they are or wrote. null when there's no way to know. behind: the tree changed and the link hasn't gone out since. */
interface FamilyLink { gone: boolean; made: string | null; relatives: number | null; notes: number | null; last: string | null; behind: boolean }
interface Account {
  id: string; email: string; google: boolean; made: Date; ours: boolean; quiet?: boolean; research?: ResearchState & { at: Date };
  seen?: Date | null; changed?: Date | null; people?: number; pictures?: number; file?: { at: Date | string; added: number | null } | null;
  link?: FamilyLink | null; agents?: Agent[]; did?: Did; agentDid?: Did; /** Changes that Bisnonno research made. */ we?: number; onlyUs?: boolean; stuck?: 'empty' | 'no agent' | null;
}
interface Totals { accounts: number; quiet: number; trees: number; files: number; shared: number; joined: number; agents: number; empty: number; alone: number }

const count = (n: number) => n.toLocaleString('en-GB'), many = (n: number, one: string, more = `${one}s`) => `${count(n)} ${n === 1 ? one : more}`;
const CAN: Record<string, string> = { write: 'changes the tree', family: 'reads and updates the family’s page', prove: 'marks parents as proven when told' };
const day = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }), timeZone: 'UTC' });
/** How long ago, which reads the same in any time zone. After a week, the day. */
function When({ at }: { at: Date | string }) {
  const d = new Date(at), min = Math.max(0, Math.round((Date.now() - d.getTime()) / 60_000)), hours = Math.round(min / 60), days = Math.round(hours / 24);
  // A file only says which day it came in.
  const said = typeof at === 'string' && at.length === 10 ? `on ${day(d)}` : min < 2 ? 'just now' : min < 60 ? `${min} minutes ago` : hours < 24 ? `${many(hours, 'hour')} ago` : days < 8 ? `${many(days, 'day')} ago` : `on ${day(d)}`;
  return <time dateTime={d.toISOString()} title={`${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`}>{said}</time>;
}
const did = ({ changes, searches }: Did) => [changes && many(changes, 'change'), searches && many(searches, 'search', 'searches')].filter(Boolean).join(' and ');

/** One thing about an account. On a phone there are no columns, so each one says what it is. */
const Cell = ({ name, children, className }: { name: string; children: ReactNode; className?: string }) => (
  <TableCell className={cn('py-4 pr-6 [overflow-wrap:anywhere]', className, 'phone:block phone:w-full phone:py-1.5 phone:pr-0')}><span className="mb-0.5 hidden text-[0.86rem] text-soft phone:block">{name}</span>{children}</TableCell>
);
const Nothing = ({ children }: { children: ReactNode }) => <p className="text-soft">{children}</p>;

const Tree = ({ a }: { a: Account }) => (!a.people ? <Nothing>Nobody in it yet</Nothing> : (
  <>
    <p><a href={`/admin/${a.id}/`} className="font-semibold underline underline-offset-[0.22em] hover:text-stamp">See the tree</a></p>
    <Small className="text-ink">{many(a.people, 'person', 'people')}{!!a.pictures && `, ${many(a.pictures, 'picture')}`}</Small>
    <Small>{a.file ? <>Brought a file <When at={a.file.at} /></> : 'Started without a file'}</Small>
    {a.file && <Small>{a.file.added === null ? 'People added since: not known' : a.file.added ? `${many(a.file.added, 'person', 'people')} added since` : 'Nobody added since'}</Small>}
    {a.did && did(a.did) && <Small>{did(a.did)} by hand</Small>}
    {!!a.we && <Small>{many(a.we, 'change')} by Bisnonno research{a.onlyUs && ', and nobody else yet'}</Small>}
    {a.changed && <Small>Last change <When at={a.changed} /></Small>}
  </>
));
const Link = ({ id, link }: { id: string; link?: FamilyLink | null }) => (!link ? <Nothing>Not shared</Nothing> : link.gone ? <Nothing>Shared, and the link was deleted</Nothing> : (
  <>
    <p>Shared{link.made && <> <When at={link.made} /></>}</p>
    <Small>{link.relatives === null ? 'Who joined: not known' : link.relatives ? <><b className="font-semibold text-ink">{many(link.relatives, 'relative')} joined</b>{link.last && <>, the last <When at={link.last} /></>}</> : 'Nobody has written or said who they are'}</Small>
    <Small>Who only opened it, or signed up after: not known</Small>
    <Send id={id} behind={link.behind} />
  </>
));
const Agents = ({ agents = [], worked }: { agents?: Agent[]; worked?: Did }) => (!agents.length ? <Nothing>Not connected{worked && did(worked) ? ` now. One made ${did(worked)}` : ''}</Nothing> : (
  <>
    {agents.map((x, i) => <div key={i} className="mb-1.5"><p>{x.name}</p><Small>Reads{x.can.filter((c) => CAN[c]).map((c) => `, ${CAN[c]}`).join('')}</Small><Small>Connected <When at={x.made} />, {x.used ? <>last used <When at={x.used} /></> : 'never used'}</Small></div>)}
    {worked && <Small>{did(worked) ? <>{did(worked)}{worked.last && <>, the last <When at={worked.last} /></>}</> : 'No changes or searches yet'}</Small>}
  </>
));

const Row = ({ a }: { a: Account }) => (
  <TableRow className="phone:block phone:py-3">
    <TableHead scope="row" className="w-[26%] py-4 pr-6 text-base text-ink [overflow-wrap:anywhere] phone:block phone:w-full phone:pt-1 phone:pr-0 phone:pb-1.5">
      <b className="font-semibold">{a.email}</b>
      <Small>Signed up <When at={a.made} />{!a.google && ', without Google'}</Small>
      {!a.quiet && <Small>{a.seen ? <>Last in <When at={a.seen} /></> : 'Last in: not known'}</Small>}
      {(a.ours || a.stuck) && <p className="mt-1.5">{a.ours ? <Badge variant="family">Yours</Badge> : <Badge variant="none">{a.stuck === 'empty' ? 'Empty' : 'No agent'}</Badge>}</p>}
      <Research id={a.id} email={a.email} how={a.research} when={a.research && <When at={a.research.at} />} />
    </TableHead>
    {a.quiet ? <TableCell colSpan={3} className="py-4 text-soft phone:block phone:py-1.5">Turned counting off in Settings, so there’s only the account here.</TableCell> : (
      <>
        <Cell name="Tree" className="w-[25%]"><Tree a={a} /></Cell>
        <Cell name="Family link" className="w-[23%]"><Link id={a.id} link={a.link} /></Cell>
        <Cell name="Agent"><Agents agents={a.agents} worked={a.agentDid} /></Cell>
      </>
    )}
  </TableRow>
);

/** Everybody with an account, the newest first, and how far each one got. */
export function Accounts({ list, totals: t, loose }: { list: Account[]; totals: Totals; loose: number }) {
  const all: [string, number][] = [['signed up', t.accounts], ['have a tree', t.trees], ['shared it', t.shared], ['had relatives join', t.joined], ['connected an agent', t.agents]], ours = list.filter((a) => a.ours).length;
  return (
    <main id="main" className="wrap pt-8 pb-20">
      <h1 className="text-4xl sm:text-5xl">Accounts</h1>
      <dl className="mt-7 grid grid-cols-5 border-y border-ink py-4 phone:grid-cols-2 phone:gap-y-4">{all.map(([name, n]) => <div key={name} className="flex flex-col-reverse justify-end pr-3"><dt className="text-[0.92rem] text-soft">{name}</dt><dd className="font-heading text-4xl">{count(n)}</dd></div>)}</dl>
      <div className="mt-4 space-y-1">
        <p>{t.empty || t.alone ? <>Stuck: {[t.empty && `${many(t.empty, 'account')} with nobody in the tree`, t.alone && `${many(t.alone, 'account')} with a tree and no agent`].filter(Boolean).join(', ')}.</> : 'Nobody is stuck.'} {many(t.files, 'account')} brought a file.</p>
        {!!ours && <Small>{ours === 1 ? 'Your own account isn’t' : `The ${ours} marked as yours aren’t`} in these numbers.</Small>}
        {!!t.quiet && <Small>{many(t.quiet, 'account')} turned counting off, and only count{t.quiet === 1 ? 's' : ''} as signed up.</Small>}
        <Small>{many(loose, 'more family link')} {loose === 1 ? 'doesn’t' : 'don’t'} belong to any account. {loose === 1 ? 'It’s' : 'They’re'} locked, so there’s nothing else to know.</Small>
        <Small>A relative has joined when they wrote something or said who they are. It counts browsers, so somebody on two devices is two.</Small>
      </div>
      <Table className="mt-8 phone:block">
        <thead className="phone:hidden"><TableRow className="border-t-0">{['Account', 'Tree', 'Family link', 'Agent'].map((x) => <TableHead key={x} scope="col">{x}</TableHead>)}</TableRow></thead>
        <TableBody className="phone:block">{list.map((a) => <Row key={a.id} a={a} />)}</TableBody>
      </Table>
    </main>
  );
}
