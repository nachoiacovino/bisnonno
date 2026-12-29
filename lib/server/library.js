// More guides and lists of towns, kept with the pictures and not in this repo. The app works the same without them.
export const WHERE = 'library/guides.json';
const HOUR = 3_600_000;
/** Asked for once an hour. While it can't be read, whoever asks gets what came with the app, or the last one that did arrive. */
export function library({ blobs, now = Date.now }) {
  let kept, until = 0;
  return async () => {
    if (now() < until) return kept;
    try { const b = await blobs.get(WHERE); kept = b ? JSON.parse(b.toString('utf8')) : undefined; until = now() + HOUR; } catch (e) { console.error('library:', e.message); until = now() + HOUR / 60; }
    return kept;
  };
}
