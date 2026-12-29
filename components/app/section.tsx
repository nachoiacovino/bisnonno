import { type ReactNode, useId } from 'react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { t } from './state';

/** A part of Settings, with a line above it and its name. */
export function Section({ name, className, children }: { name: string; className?: string; children: ReactNode }) {
  const id = useId();
  return <section aria-labelledby={id} className={cn('mt-6 border-t pt-4', className)}><h3 id={id} className="mb-2 text-[1.3rem]">{name}</h3>{children}</section>;
}

/** Who is signed in, with the way out beside it. */
export function SignedIn({ out, busy, children }: { out: () => void; busy?: boolean; children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5"><p className="min-w-0">{children}</p><Button variant="line" disabled={busy} onClick={out}>{t.out}</Button></div>;
}
