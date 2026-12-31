import { type ComponentProps, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/** A button that asks for a file. The same one can be chosen again. */
export function PickFile({ accept, take, ...look }: { accept: string; take: (f: File) => void } & Omit<ComponentProps<typeof Button>, 'onClick'>) {
  const box = useRef<HTMLInputElement>(null);
  return <><Input ref={box} type="file" accept={accept} hidden onChange={(e) => { const f = e.currentTarget.files?.[0]; if (f) take(f); e.currentTarget.value = ''; }} /><Button variant="plain" {...look} onClick={() => box.current?.click()} /></>;
}
