import type { Metadata } from 'next';
import { Online } from '@/components/app/online-page';
import { hidden } from '@/components/page';
import { siteCard } from '@/lib/cards';
import { NAME } from '@/lib/config';

/** Nobody finds it by searching, but people do send it to each other. */
export const metadata: Metadata = {
  ...hidden,
  openGraph: { type: 'website', siteName: NAME, title: `${NAME}: your family tree, with your own AI`, description: 'Start your family tree or bring the one you have, connect your AI so it can search, and share it with your family. Free.', url: '/app/', images: siteCard('en'), locale: 'en_US' },
  twitter: { card: 'summary_large_image' },
};
export default function Page() { return <Online />; }
