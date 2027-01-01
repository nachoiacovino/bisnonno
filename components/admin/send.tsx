'use client';

// A family link that was left behind goes out again, the same way it does by itself when its person or their agent comes back.
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Small } from '@/components/tree/bits';
import { Button } from '@/components/ui/button';
import { tell } from './research';

export function Send({ id, behind }: { id: string; behind: boolean }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [said, setSaid] = useState(''), [problem, setProblem] = useState('');
  const send = async () => { setBusy(true); setProblem(''); try { setSaid((await tell<{ said: string }>({ id, what: 'link' })).said); router.refresh(); } catch (e) { setProblem((e as Error).message); } setBusy(false); };
  return (
    <>
      {behind && <Small><b className="font-semibold text-ink">Behind the tree.</b> It goes out by itself when they or their agent come back</Small>}
      {behind && <p><Button variant="plain" size="sm" disabled={busy} onClick={() => void send()}>{busy ? 'Sending…' : 'Send it now'}</Button></p>}
      {said && <p role="status" className="text-[0.9rem]">{said}</p>}
      {problem && <p role="alert" className="text-[0.9rem] font-semibold text-stamp">{problem}</p>}
    </>
  );
}
