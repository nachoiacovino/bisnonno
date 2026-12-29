'use client';

import { type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { T } from '@/lib/say';
import { useStore } from '@/lib/store';
import { closeWindow, windows } from '@/lib/windows';

/** Draws whatever lib/windows.ts has open. */
export function Windows() {
  const all = useStore(windows, (s) => s.all);
  return all.map((w) => { const close = () => closeWindow(w.id); return <Dialog key={w.id} open onOpenChange={(open) => { if (!open) close(); }}><DialogContent aria-label={w.label} initialFocus={w.calm ? 'content' : undefined}>{w.body(close)}</DialogContent></Dialog>; });
}

/** Something to copy, and a button that says it's done. */
export function Copy({ value, label = T('Link', 'Enlace', 'Ссылка', 'Link', 'Link') }: { value: string; label?: string }) {
  return <div className="mt-1.5 flex gap-2"><Input readOnly value={value} aria-label={label} onFocus={(e) => e.currentTarget.select()} /><CopyButton value={value} variant="default" /></div>;
}
export function CopyButton({ value, variant = 'plain', children }: { value: string; variant?: 'plain' | 'default'; children?: ReactNode }) {
  const [done, setDone] = useState(false);
  return <Button variant={variant} onClick={() => { navigator.clipboard.writeText(value).then(() => setDone(true), () => setDone(false)); }}>{done ? T('Copied', 'Copiado', 'Скопировано', 'Copiado', 'Kopiert') : children ?? T('Copy', 'Copiar', 'Скопировать', 'Copiar', 'Kopieren')}</Button>;
}

/** Something that can't be undone asks once more, on the same button. work gives back what to say when it fails. */
export function Sure({ children, ask, work }: { children: ReactNode; ask: string; work: () => Promise<string | void> }) {
  const [step, setStep] = useState<'no' | 'sure' | 'busy'>('no'), [said, setSaid] = useState<string>();
  return <Button variant="plain" disabled={step === 'busy'} onClick={() => { if (step === 'no') return setStep('sure'); setStep('busy'); void work().then((x) => { setSaid(x ?? undefined); setStep('sure'); }); }}>{said ?? (step === 'no' ? children : ask)}</Button>;
}
