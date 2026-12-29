import { whole } from '@/lib/server/request';
import { app } from '@/lib/server/wired';

export const maxDuration = 300;

/** What the app asks for on the website. */
async function handle(r: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { request, url, ip } = whole(r);
  return app().handle(request, (await params).path.join('/'), ip, url);
}
export { handle as GET, handle as POST };
