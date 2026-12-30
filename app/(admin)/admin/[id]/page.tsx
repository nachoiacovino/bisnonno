import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { Looking } from '@/components/admin/looking';
import { adminFor } from '@/lib/server/asked';

/** Somebody's tree, only for looking. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const desk = await adminFor(await headers()), { id } = await params, whose = await desk?.about(id);
  if (!whose) notFound();
  return <Looking id={id} email={whose.email} />;
}
