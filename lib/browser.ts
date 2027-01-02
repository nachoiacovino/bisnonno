import { far, near } from './direct.js';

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

/** A picture no bigger than it needs to be. Anything that isn't a picture, or is small already, stays as it was. limit: keep lowering quality and size until it fits in this many bytes. */
export async function shrink(file: File, max: number, fine = max > 2000 ? 1_500_000 : 300_000, limit = 0): Promise<Blob> {
  const type = file.type || (/\.(?:jpe?g|png|webp|gif)$/i.test(file.name) ? kindOf(file.name) : '');
  if (!type.startsWith('image/')) return file;
  const picture = await createImageBitmap(file), k = Math.min(1, max / Math.max(picture.width, picture.height));
  if (k === 1 && file.size < fine && (!limit || file.size <= limit)) { picture.close?.(); return file; }
  const draw = (scale: number, quality: number) => new Promise<Blob>((ok) => {
    const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(picture.width * scale)), height: Math.max(1, Math.round(picture.height * scale)) });
    c.getContext('2d')?.drawImage(picture, 0, 0, c.width, c.height);
    c.toBlob((b) => ok(b ?? file), 'image/jpeg', quality);
  });
  try {
    let out = await draw(k, 0.86);
    if (!limit || out.size <= limit) return out;
    for (const [scale, quality] of [[k, 0.72], [k, 0.56], [k * 0.75, 0.72], [k * 0.75, 0.54], [k * 0.55, 0.6], [k * 0.4, 0.55]]) {
      out = await draw(scale, quality);
      if (out.size <= limit) return out;
    }
    return out;
  } finally { picture.close?.(); }
}

/** Leaves files in the storage without passing through our server, and gives back their names. null: they have to go inside the message, because they're small or this browser can't get there. */
export async function leave(files: Blob[], room: (sizes: number[]) => Promise<{ rooms: { name: string; at: string }[] }>): Promise<string[] | null> {
  if (!near() || files.reduce((n, f) => n + f.size, 0) < 30_000) return null;
  const { rooms } = await room(files.map((f) => f.size)), there = await Promise.all(rooms.map(({ at }, i) => far(at, { method: 'PUT', body: files[i] })));
  return there.every(Boolean) ? rooms.map((r) => r.name) : null;
}
/** Asks for something that may be very big. The server packs it (lib/server/packed.js), and here it comes out as it was. */
export async function ask(url: string, init: RequestInit = {}): Promise<Response> {
  const asked = await fetch(url, { ...init, headers: { ...init.headers, 'x-unpacks': 'gzip', ...(near() && { 'x-there': '1' }) } }), at = asked.headers.get('x-at'), got = at ? await far(at) : asked;
  // Somewhere it can't get to: then it comes through here.
  if (!got) return ask(url, init);
  const r = at ? new Response(got.body, { headers: { 'content-type': got.headers.get('content-type') ?? '', 'x-packed': asked.headers.get('x-packed') ?? '' } }) : got;
  return r.headers.get('x-packed') === 'gzip' && r.body ? new Response(r.body.pipeThrough(new DecompressionStream('gzip')), { status: r.status }) : r;
}
/** Puts something in the downloads. */
export function saveAs(parts: BlobPart[], name: string, type: string) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob(parts, { type })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

type Where = 'app' | 'door' | 'connect' | 'link' | 'file' | 'demo';
/** Where this page is, for what gets counted. null: nobody is counted here, like on this computer or when we only look at a tree. */
let where: Where | null = null, signedIn = false;
/** signed: they came in, so it goes with the number of their account. */
export const countAs = (now: Where | null, signed = false) => { where = now; signedIn = signed; };

/** Says that something was used. Only what lib/server/usage.js has on its list counts, and never whose tree it was. */
export function counted(name: string, how: Record<string, string> = {}) {
  if (mem.get('uncounted', false) || (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl || navigator.doNotTrack === '1') return;
  try { navigator.sendBeacon(signedIn ? '/api/app/used/' : '/api/usage/', new Blob([JSON.stringify({ name, ...(!signedIn && { path: location.pathname }), ...how })], { type: 'application/json' })); } catch { /* nobody has to notice */ }
}
/** The same, for what also happens where nobody is counted. */
export const used = (name: string, how?: Record<string, string>) => { if (where) counted(name, how); };
/** A button, by its name in lib/counting.js. inside: another part of the same page, like Settings. */
export const pressed = (button: string, inside?: string) => { if (where) counted('pressed', { button, in: inside ?? where }); };
/** How far somebody got with the instructions for connecting an agent. Each step once, or going back and forth would look like more people. */
const did = new Set<string>();
export const setup = (step: string, guide?: string) => { const key = `${step} ${guide}`; if (where && !did.has(key)) { did.add(key); counted('agent_setup', { step, ...(guide && { guide }) }); } };
/** The tab they are on now. The same one again says nothing. */
let tabWas = '';
export const tabbed = (tab: string) => { if (where && tab !== tabWas) { tabWas = tab; counted('tab_opened', { tab, in: where }); } };
