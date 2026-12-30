import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { Accounts } from '@/components/admin/accounts';
import { adminFor } from '@/lib/server/asked';

/** Who signed up and what they got done. Only for whoever runs the website (proxy.ts). */
export default async function Page() {
  const desk = await adminFor(await headers());
  if (!desk) notFound();
  return <Accounts {...await desk.accounts()} />;
}
