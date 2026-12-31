'use client';

import { type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { inApp as T } from '@/lib/say';

/** Something to download that takes a moment, and says how it goes. */
export function Download({ work, small = false, press, children }: { work: (tell: (x: string) => void) => Promise<void>; small?: boolean; /** Its name in lib/counting.js. */ press?: string; children: ReactNode }) {
  const [said, setSaid] = useState<string>();
  const get = async () => { setSaid('…'); try { await work(setSaid); setSaid(undefined); } catch (e) { console.error(e); setSaid(T('It didn\'t work. Try again in a minute.', 'No funcionó. Probá en un minuto.', 'Не получилось. Попробуйте через минуту.')); } };
  return <><Button variant="plain" data-press={press} size={small ? 'sm' : 'default'} onClick={() => void get()}>{children}</Button> <span role="status" className="text-[0.9rem] text-soft">{said}</span></>;
}
