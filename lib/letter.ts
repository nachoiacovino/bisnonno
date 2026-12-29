// A letter that is already written, as a link that opens it in somebody's email.
import type { Task } from './types';

const q = (x = '') => encodeURIComponent(x);
/** Email programs want both signs at the end of a line. */
const body = (x: Task) => q(x.message?.replace(/\r?\n/g, '\r\n'));
export const mailto = (x: Task) => `mailto:${q(x.to).replace(/%40/g, '@')}?${x.subject ? `subject=${q(x.subject)}&` : ''}body=${body(x)}`;
/** Nothing when it's too long for an address: Gmail would cut it. */
export const gmail = (x: Task) => { const at = `https://mail.google.com/mail/?view=cm&fs=1&to=${q(x.to)}&su=${q(x.subject)}&body=${body(x)}`; return at.length < 7500 ? at : null; };
export const whatsapp = (x: Task) => `https://wa.me/?text=${q(x.message)}`;
