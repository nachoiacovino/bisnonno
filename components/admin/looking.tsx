'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import * as tree from '@/components/shared/state';
import { useExternalSync } from '@/hooks/use-external-sync';
import { ask } from '@/lib/browser';
import { sayIn } from '@/lib/say';
import { useStore } from '@/lib/store';
import type { Family } from '@/lib/types';

const Viewer = dynamic(() => import('@/components/shared/viewer').then((m) => m.Viewer), { ssr: false });

/** An account's tree on the same screens as a family's page, with nothing that changes, shares or saves it. */
export function Looking({ id, email }: { id: string; email: string }) {
  sayIn('en');
  const raw = useStore(tree.store, (s) => s.raw), root = useStore(tree.store, (s) => s.root), family = tree.familyOf({ raw, root }), [problem, setProblem] = useState('');
  useExternalSync(() => {
    void (async () => {
      try {
        const r = await ask(`/api/admin/tree/${id}/`);
        if (!r.ok) throw new Error(String(r.status));
        // No dots in the address: the site takes those for files.
        tree.show((await r.json()) as Family, (file) => `/api/admin/picture/${id}/${file.replace('.', '-')}/`);
      } catch { setProblem('The tree didn’t open. Load the page again.'); }
    })();
    addEventListener('popstate', tree.back);
    return () => { removeEventListener('popstate', tree.back); };
  }, [id], 'dom');
  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)]">
      <p className="flex flex-wrap gap-x-5 border-b border-ink bg-sheet px-[1.15rem] py-2 text-[0.92rem] phone:px-4"><a href="/admin/" className="underline underline-offset-[0.2em] hover:text-stamp">All accounts</a><span className="min-w-0 truncate">{email}</span><span className="text-soft">Only for looking, without the details of living people</span></p>
      <main id="main" className="min-h-0 overflow-hidden">{family ? <Viewer family={family} suggest={false} check={false} /> : <p role="status" className="grid h-full place-items-center px-5 text-center font-heading text-2xl text-soft">{problem || 'Opening the tree…'}</p>}</main>
    </div>
  );
}
