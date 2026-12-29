import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { Computer } from '@/components/app/computer-page';

export { hidden as metadata } from '@/components/page';
/** The app on somebody's own computer. bin/bisnonno.js shows it, with its own server behind. It isn't on the website. */
export default async function Page() {
  // Drawn each time, so its scripts carry the pass that lib/computer.js gives them and no others run.
  await connection();
  if (!process.env.BISNONNO_HERE) notFound();
  return <Computer />;
}
