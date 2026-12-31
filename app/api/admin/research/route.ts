import { whole } from '@/lib/server/request';
import { researchDesk } from '@/lib/server/wired';

/** The only thing the admin's page can change (lib/server/research.js). Everything else there only reads. */
export async function POST(r: Request) {
  const { request, url } = whole(r);
  return researchDesk()?.(request, url) ?? new Response(null, { status: 404 });
}
