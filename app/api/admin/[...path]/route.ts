import { whole } from '@/lib/server/request';
import { admin } from '@/lib/server/wired';

export const maxDuration = 60;

/** What the admin's page asks for. It only reads, so there's nothing but GET. */
export async function GET(r: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { request, url } = whole(r);
  return admin()?.handle(request, (await params).path.join('/'), url) ?? new Response(null, { status: 404 });
}
