import { whole } from '@/lib/server/request';
import { researchDesk } from '@/lib/server/wired';

/** A link with many pictures takes a while to go out. */
export const maxDuration = 300;

/** What the admin's page can change (lib/server/research.js): whether we may add to a tree, and sending a link that was left behind. Everything else there only reads. */
export async function POST(r: Request) {
  const { request, url } = whole(r);
  return researchDesk()?.(request, url) ?? new Response(null, { status: 404 });
}
