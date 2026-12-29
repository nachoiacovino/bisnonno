import './globals.css';
import type { Metadata } from 'next';
import { Html, Masthead } from '@/components/page';
import { paths } from '@/lib/i18n';

export { viewport } from '@/components/page';
export const metadata: Metadata = { title: 'Not found', robots: 'noindex', icons: '/favicon.svg' };
const link = 'underline underline-offset-[0.22em] hover:text-stamp';
export default function NotFound() {
  return (
    <Html lang="en">
      <Masthead said="en" alt={paths.home} />
      <main className="wrap py-20"><h1 className="text-5xl">This page isn’t in the archive</h1><p className="mt-5 max-w-xl text-soft">Not found, and we did check. <span lang="es">Esta página no existe.</span></p><p className="mt-6 flex flex-wrap gap-x-6"><a className={link} href="/">Start</a><a className={link} href="/es/" lang="es">Inicio</a></p></main>
    </Html>
  );
}
