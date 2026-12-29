import { inbox } from '@/lib/server/inbox.js';
import { resend } from '@/lib/server/mail.js';

const { INBOX_KEY, ASK_TO, ASK_FROM, RESEND_API_KEY } = process.env, take = inbox({ key: INBOX_KEY, to: ASK_TO, post: resend({ key: RESEND_API_KEY, from: ASK_FROM }) });
/** An enquiry from the website. */
export function POST(r: Request) { return take(r); }
