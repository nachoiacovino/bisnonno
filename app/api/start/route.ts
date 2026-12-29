import { whole } from '@/lib/server/request';
import { starter } from '@/lib/server/wired';

/** Somebody on their phone wants the link on their computer. */
export function POST(r: Request) { const { request, ip } = whole(r); return starter()(request, ip); }
