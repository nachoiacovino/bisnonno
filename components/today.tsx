'use client';

import { useSyncExternalStore } from 'react';
import { LOCALE } from '@/lib/langs.js';
import type { Lang } from '@/lib/types';

const still = () => () => {};
/** Today's date, like on a newspaper. The page is made beforehand, so only the reader's own clock knows it. */
export function Today({ lang }: { lang: Lang }) {
  const day = useSyncExternalStore(still, () => new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : LOCALE[lang], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()), () => '');
  return <p className="min-h-6 first-letter:uppercase">{day}</p>;
}
