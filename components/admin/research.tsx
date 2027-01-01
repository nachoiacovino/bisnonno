'use client';

// Whether our agent may add to an account's tree, and the code that lets it in.
import { type ReactNode, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Small } from '@/components/tree/bits';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Input, NativeSelect } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Copy } from '@/components/windows';
import { ask } from '@/lib/browser';

export interface ResearchState { on: boolean; ours?: boolean; why?: string }
/** What this page can change goes through here. */
export async function tell<V>(body: Record<string, unknown>): Promise<V> {
  const r = await ask('/api/admin/research/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), said = (await r.json().catch(() => ({}))) as V & { message?: string };
  if (!r.ok) throw new Error(said.message ?? 'It didn’t work. Load the page again.');
  return said;
}

/** when: since when it's like this, already in words. */
export function Research({ id, email, how, when }: { id: string; email: string; how?: ResearchState; when?: ReactNode }) {
  const router = useRouter(), [open, setOpen] = useState<'on' | 'code' | null>(null), [why, setWhy] = useState('email'), [other, setOther] = useState(''), [code, setCode] = useState(''), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  const run = async (work: () => Promise<void>) => { setBusy(true); setProblem(''); try { await work(); } catch (e) { setProblem((e as Error).message); } setBusy(false); };
  const turn = (what: 'on' | 'off') => run(async () => { await tell({ id, what, ...(what === 'on' && { why: why === 'email' ? why : other }) }); setOpen(null); router.refresh(); });
  const enter = () => run(async () => { setCode((await tell<{ code: string }>({ id, what: 'code' })).code); setOpen('code'); });
  const no = <p role="alert" className="text-[0.9rem] font-semibold text-stamp">{problem}</p>;
  return (
    <div className="mt-2 font-normal">
      <Small>Bisnonno research: {!how ? 'off' : how.on ? <><b className="font-semibold text-ink">on</b>, {how.ours ? 'you' : 'they'} turned it on {when}{how.ours && how.why && <>: {how.why === 'email' ? 'they asked us for a search by email' : how.why}</>}</> : how.ours ? <>off, you turned it off {when}</> : <>off. They turned it off {when}, so only they can turn it on again</>}</Small>
      <p className="flex flex-wrap gap-x-4 text-[0.92rem]">
        {how?.on ? <><Button variant="plain" size="sm" disabled={busy} onClick={() => void enter()}>Let our agent in</Button><Button variant="plain" size="sm" disabled={busy} onClick={() => void turn('off')}>Turn off</Button></> : (!how || how.ours) && <Button variant="plain" size="sm" onClick={() => { setProblem(''); setOpen('on'); }}>Turn on</Button>}
      </p>
      {!open && no}
      <Dialog open={open !== null} onOpenChange={(to) => { if (!to) { setOpen(null); setCode(''); } }}>
        <DialogContent initialFocus="content">
          {open === 'on' && (
            <form onSubmit={(e) => { e.preventDefault(); void turn('on'); }}>
              <DialogTitle>Let us add to this tree</DialogTitle>
              <p className="mt-3">Our agent will be able to read and change the tree of <b className="font-semibold">{email}</b>. They see it the next time they open the app, with the reason, and can turn it off at any moment.</p>
              <p className="mt-4"><Label htmlFor="why">Why</Label><NativeSelect id="why" value={why} onChange={(e) => setWhy(e.currentTarget.value)}><option value="email">They asked us for a search by email</option><option value="other">Another reason</option></NativeSelect></p>
              {why === 'other' && <p className="mt-3"><Label htmlFor="other">The reason, as they’ll read it</Label><Input id="other" required minLength={3} maxLength={200} value={other} onInput={(e) => setOther(e.currentTarget.value)} /></p>}
              <div className="mt-2">{no}</div>
              <DialogFooter><Button variant="plain" onClick={() => setOpen(null)}>Cancel</Button><Button type="submit" disabled={busy}>Turn on</Button></DialogFooter>
            </form>
          )}
          {open === 'code' && (
            <>
              <DialogTitle>A code for our agent</DialogTitle>
              <p className="mt-3">Give this to the agent that is searching for <b className="font-semibold">{email}</b>. It works once, in the next 10 minutes, and opens only this tree, for an hour.</p>
              <Copy value={code} label="Code" />
              <DialogFooter><Button onClick={() => { setOpen(null); setCode(''); }}>Done</Button></DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
