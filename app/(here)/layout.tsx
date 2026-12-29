import '../globals.css';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { Html } from '@/components/page';

export { metadata, viewport } from '@/components/page';
/** Apart from the website's pages: only this one has rules about which scripts run, so its own has to carry the pass (lib/computer.js). */
export default async function Layout({ children }: { children: ReactNode }) {
  return <Html lang="en" pass={/'nonce-([^']+)'/.exec((await headers()).get('content-security-policy') ?? '')?.[1]}>{children}</Html>;
}
