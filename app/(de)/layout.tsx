import '../globals.css';
import type { ReactNode } from 'react';
import { Html } from '@/components/page';

export { metadata, viewport } from '@/components/page';
export default function Layout({ children }: { children: ReactNode }) { return <Html lang="de">{children}</Html>; }
