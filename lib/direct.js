// Straight to where the files are, without passing through our server. Our server says who may, and gives an address that works for a while.
// A network can block it, so everything that uses this has the other way too.
const LATER = 10 * 60_000;
let shut = 0;

/** Whether to ask for an address. When one didn't work, not for a while. */
export const near = () => Date.now() > shut;
/** The answer from there, or null when it couldn't be reached. */
export async function far(url, init) {
  try { const r = await fetch(url, { signal: AbortSignal.timeout(120_000), referrerPolicy: 'no-referrer', credentials: 'omit', ...init }); if (r.ok) { shut = 0; return r; } await r.body?.cancel(); } catch { /* the other way, then */ }
  shut = Date.now() + LATER;
  return null;
}
