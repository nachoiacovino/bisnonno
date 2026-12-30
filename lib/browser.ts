/** The browser's own memory. It can be full, blocked or empty, and the page works without it. */
export const mem = {
  get<V>(key: string, or: V): V { try { return (JSON.parse(localStorage.getItem(`bisnonno-${key}`) ?? 'null') as V) ?? or; } catch { return or; } },
  set(key: string, value: unknown) { try { localStorage.setItem(`bisnonno-${key}`, JSON.stringify(value)); } catch { /* nothing to do */ } },
};
/** X's own browser, which opens the links people press there. It says so itself, also on an iPad, where it says iPhone. */
export const IN_X = /Twitter for i(?:Phone|Pad)|TwitterAndroid/;
export const asUrl = (blob: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
/** What somebody typed in a form. */
export const typed = (form: HTMLFormElement, name: string) => { const v = new FormData(form).get(name); return typeof v === 'string' ? v.trim() : ''; };
export const bytes = async (blob: Blob) => (await asUrl(blob)).split(',')[1] ?? '';
export const kindOf = (path: string) => (/png$/i.test(path) ? 'image/png' : /webp$/i.test(path) ? 'image/webp' : 'image/jpeg');
export const isTree = (f: File) => /\.(ged|gedcom|zip|gdz)$/i.test(f.name);
export const TREES = '.ged,.gedcom,.zip,.gdz', PHOTOS = 'image/png,image/jpeg,image/webp';

/** A picture no bigger than it needs to be. Anything that isn't a picture, or is small already, stays as it was. */
export async function shrink(file: File, max: number, fine = max > 2000 ? 1_500_000 : 300_000): Promise<Blob> {
  if (!file.type.startsWith('image/')) return file;
  const picture = await createImageBitmap(file), k = Math.min(1, max / Math.max(picture.width, picture.height));
  if (k === 1 && file.size < fine) return file;
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(picture.width * k), height: Math.round(picture.height * k) });
  c.getContext('2d')?.drawImage(picture, 0, 0, c.width, c.height);
  return new Promise((ok) => { c.toBlob((b) => ok(b ?? file), 'image/jpeg', 0.86); });
}

/** Asks for something that may be very big. The server packs it (lib/server/packed.js), and here it comes out as it was. */
export async function ask(url: string, init: RequestInit = {}): Promise<Response> {
  const r = await fetch(url, { ...init, headers: { ...init.headers, 'x-unpacks': 'gzip' } });
  return r.headers.get('x-packed') === 'gzip' && r.body ? new Response(r.body.pipeThrough(new DecompressionStream('gzip')), { status: r.status }) : r;
}
/** Puts something in the downloads. */
export function saveAs(parts: BlobPart[], name: string, type: string) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob(parts, { type })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

/** Says that something was used. Only what lib/server/usage.js has on its list counts, and never whose tree it was. */
export function counted(name: string, how: Record<string, string> = {}) {
  if (mem.get('uncounted', false) || (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl || navigator.doNotTrack === '1') return;
  try { navigator.sendBeacon('/api/usage/', JSON.stringify({ name, path: location.pathname, ...how })); } catch { /* nobody has to notice */ }
}
