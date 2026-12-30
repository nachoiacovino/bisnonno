import '../globals.css';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Html, metadata as every } from '@/components/page';

export { viewport } from '@/components/page';
export const metadata: Metadata = { ...every, title: 'Accounts', robots: 'noindex, nofollow', referrer: 'no-referrer' };
/** Apart from the other pages, because nothing that happens here is counted. */
export default function Layout({ children }: { children: ReactNode }) { return <Html lang="en" quiet>{children}</Html>; }
