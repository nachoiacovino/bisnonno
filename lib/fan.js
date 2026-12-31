/** @import { Family, Link } from './types.ts' */
// The tree as a half circle: you in the middle, each ring one generation back.
import { LINE, YEARS, fit } from './names.js';
import { group } from './shared.js';
import { yearText } from './years.js';

const NS = 'http://www.w3.org/2000/svg';
export const el = (tag, attrs = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v); e.append(...kids.filter(Boolean)); return e; };
const RING = [70, 78, 82, 96, 118, 118, 118, 118, 118, 118, 118, 118];
// One soft colour for each grandparent, from colours.css. Who is probable has stripes (--maybe) over something else (--under).
export const HUES = [0, 1, 2, 3].map((i) => [`var(--side-${i})`, `var(--side-${i}-pale)`]);
const point = (r, a) => [Math.cos(a) * r, -Math.sin(a) * r];

/** Wheel or pinch to zoom, drag to move. The view is kept while the picture is redrawn. seen: called each time it moves. */
let view = null, viewOf = null;
/** As if the tree had just been opened. */
export const freshTree = () => { view = viewOf = null; };
export function movable(svg, whole, key, seen) {
  svg.fresh = viewOf !== key;
  if (svg.fresh) { view = null; viewOf = key; }
  const show = () => { svg.setAttribute('viewBox', (view ?? whole).join(' ')); seen?.(); };
  const at = (e) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y]; };
  const zoom = ([x, y], k) => { const v = view ?? whole, w = Math.min(whole[2], Math.max(whole[2] / 40, v[2] * k)), f = w / v[2]; view = w >= whole[2] ? null : [x - (x - v[0]) * f, y - (y - v[1]) * f, w, v[3] * f]; show(); };
  const down = new Map();
  let moved = 0, apart = 0;
  svg.addEventListener('wheel', (e) => { e.preventDefault(); zoom(at(e), Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.01 : 0.004))); }, { passive: false });
  svg.addEventListener('pointerdown', (e) => { down.set(e.pointerId, [e.clientX, e.clientY]); if (down.size === 1) moved = 0; apart = 0; });
  svg.addEventListener('pointermove', (e) => {
    const was = down.get(e.pointerId);
    if (!was) return;
    const dx = e.clientX - was[0], dy = e.clientY - was[1];
    down.set(e.pointerId, [e.clientX, e.clientY]);
    moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 6) svg.setPointerCapture(e.pointerId);
    if (down.size === 2) {
      const [a, b] = [...down.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (apart) zoom(at({ clientX: (a[0] + b[0]) / 2, clientY: (a[1] + b[1]) / 2 }), apart / d);
      apart = d;
    } else if (view) { const s = svg.getScreenCTM().a; view = [view[0] - dx / s, view[1] - dy / s, view[2], view[3]]; show(); }
  });
  for (const t of ['pointerup', 'pointercancel']) svg.addEventListener(t, (e) => { down.delete(e.pointerId); apart = 0; });
  // Letting go after a drag isn't choosing somebody.
  svg.addEventListener('click', (e) => { if (moved > 6 && e.detail) { e.stopPropagation(); moved = 0; } }, true);
  // The buttons glide, so nobody loses their place.
  svg.zoom = (k) => {
    const near = () => { const v = view ?? whole; return [v[0] + v[2] / 2, v[1] + v[3] / 2]; };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return zoom(near(), k);
    let done = 0; const began = performance.now();
    const step = (now) => { const t = Math.min(1, Math.max(0, now - began) / 220), eased = 1 - (1 - t) ** 3; zoom(near(), k ** (eased - done)); done = eased; if (t < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  };
  svg.lookAt = (box) => { view = box; show(); };
  svg.whole = () => { view = null; show(); };
  show();
}

/** @typedef {{ id: string | null, of?: string, g: number, slot: number, link?: Link }} Seat */
/** @typedef {SVGSVGElement & { zoom: (k: number) => void, whole: () => void, write: () => number }} Drawing What movable() makes of a drawing, and what draw() adds to one for paper. */
/** Who sits where: slot 0 is the father's side. Leads stay out. rings: how many generations back to go. @param {Family} family @param {number} [rings] @returns {Seat[]} */
export function place(family, rings = RING.length - 1) {
  const seats = [], up = group(family.links.filter((l) => l.grade !== 'lead'), (l) => l.child, (l) => l);
  const walk = (id, g, slot, link, seen) => {
    seats.push({ id, g, slot, link });
    if (g >= rings) return;
    const links = (up.get(id) ?? []).filter((l) => !seen.has(l.parent)).slice(0, 2);
    const at = [null, null];
    for (const l of links) { const want = family.people[l.parent].sex === 'F' ? 1 : 0; at[at[want] ? 1 - want : want] = l; }
    at.forEach((l, i) => (l ? walk(l.parent, g + 1, slot * 2 + i, l, new Set([...seen, l.parent])) : seats.push({ id: null, of: id, g: g + 1, slot: slot * 2 + i })));
  };
  if (family.root) walk(family.root, 0, 0, null, new Set([family.root]));
  return seats;
}

/** Which grandparent each person comes through, 0 to 3, in the colours of the tree. Brothers and sisters go with their parents. @param {Family} family @returns {Map<string, number>} */
export function sides(family) {
  const out = new Map(), seats = new Set();
  for (const s of place(family)) if (s.id) { seats.add(s.id); if (s.g > 1 && !out.has(s.id)) out.set(s.id, Math.floor(s.slot / 2 ** (s.g - 2))); }
  for (let more = true; more;) { more = false; for (const l of family.links) if (l.grade !== 'lead' && !seats.has(l.child) && !out.has(l.child) && out.has(l.parent)) { out.set(l.child, out.get(l.parent)); more = true; } }
  return out;
}

const years = (p) => { if (p.living) return ''; const [a, b] = [p.birth, p.death].map((e) => yearText(e?.date)); return a || b ? `${a ?? '?'}–${b ?? '?'}` : ''; };
const pen = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d'), widths = new Map();
let made = 0;
/** How wide a text is in the letters of the page, for letters 1 pixel high. */
function measure(font) {
  if (!widths.has(font)) widths.set(font, new Map());
  const known = widths.get(font);
  return (text) => { if (!known.has(text)) { pen.font = `500 100px ${font}`; known.set(text, pen.measureText(text).width / 100); } return known.get(text); };
}

/**
 * grade: how sure to paint each link. The website paints what the file says.
 * still: for paper. Nothing moves, and the names are written when write() is called, which says how many didn't fit.
 * @param {Family} family @param {{ onPick?: (id: string) => void, picked?: string | null, words: { tree: string } & Partial<Record<string, string>>, grade?: (l: Link) => string, still?: boolean, rings?: number }} how
 * @returns {Drawing}
 */
export function draw(family, { onPick = () => {}, picked, words, grade = (l) => l.grade, still = false, rings }) {
  const seats = place(family, rings), edge = RING.map((_, g) => RING.slice(0, g + 1).reduce((a, b) => a + b, 0));
  // Trees grow lopsided, so the picture is cropped to the part that's there.
  const box = [-edge[2], -edge[2], edge[2], 0]; // a new tree starts small
  for (const s of seats) for (let i = 0, n = 2 ** s.g; i <= 8; i++) {
    const [x, y] = point(edge[s.g], Math.PI - ((s.slot + i / 8) * Math.PI) / n);
    box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x);
  }
  // Two drawings can be on the page at once, so what one paints with has its own names.
  const captions = [], own = `t${++made}`, svg = el('svg', { role: 'group', 'aria-label': words.tree });
  svg.append(el('defs', {}, ...HUES.flatMap((h, i) => h.map((_, k) => el('pattern', { id: `${own}s${i}${k}`, width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, el('rect', { width: 7, height: 7, class: 'paper' }), el('rect', { width: 7, height: 7, fill: `var(--under-${i})` }), el('rect', { width: 3.6, height: 7, fill: `var(--maybe-${i}${k ? '-pale' : ''})` }))))));
  for (const s of seats) {
    const n = 2 ** s.g, step = Math.PI / n, a0 = Math.PI - s.slot * step, a1 = a0 - step, mid = (a0 + a1) / 2;
    const r0 = s.g ? edge[s.g - 1] : 0, r1 = edge[s.g], rm = (r0 + r1) / 2;
    const [x0, y0] = point(r1, a0), [x1, y1] = point(r1, a1), [x2, y2] = point(r0, a1), [x3, y3] = point(r0, a0);
    const d = s.g ? `M${x0} ${y0}A${r1} ${r1} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 0 0 ${x3} ${y3}Z` : `M${-r1} 0A${r1} ${r1} 0 0 1 ${r1} 0Z`;
    if (!s.id) { svg.append(el('path', { d, class: 'gap' })); continue; }
    const p = family.people[s.id], side = s.g < 2 ? (s.g ? s.slot * 2 : 0) : Math.floor(s.slot / 2 ** (s.g - 2)), tone = s.g % 2;
    const striped = s.link && grade(s.link) === 'probable';
    const when = years(p);
    const label = [p.name, when, s.link ? words[grade(s.link)] : ''].filter(Boolean).join(', ');
    const g = el('g', { class: `seat ${!s.g ? 'you' : striped ? 'maybe' : 'sure'}${picked === s.id ? ' on' : ''}`, 'data-id': s.id, tabindex: 0, role: 'button', 'aria-label': label }, el('title', {}, label), el('path', { d, fill: striped ? `url(#${own}s${side}${tone})` : s.g ? HUES[side][tone] : null }));
    const caption = el('g', { class: 'nm', 'aria-hidden': 'true' });
    g.append(caption);
    captions.push({ caption, name: p.name, when, g: s.g, a0, a1, mid, step, r0, r1, rm, id: `${own}-${captions.length}` });
    const pick = () => onPick(s.id);
    g.addEventListener('click', pick);
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    svg.append(g);
  }

  // The names are written again as the tree comes closer: the letters stay the same size on the screen and more of each name fits.
  let was = 0, waiting = 0;
  const write = () => {
    waiting = 0;
    const k = svg.getScreenCTM()?.a;
    if (!k || Math.abs(k - was) < was * 0.02) return;
    // On a small screen a big tree starts close to whoever it starts from, where the names can be read.
    const near = edge[3] * 0.87;
    if (svg.fresh && k < 0.5 && box[2] - box[0] > near * 2) { svg.fresh = false; return svg.lookAt([-near, -near * 1.1, near * 2, near * 1.2]); }
    svg.fresh = false;
    was = k;
    const wide = measure(getComputedStyle(svg).fontFamily), biggest = Math.min(19, 14 + Math.max(0, Math.log2(k)) * 1.6);
    svg.style.setProperty('--pen', String(Math.min(0.8, 1.1 / k)));
    // One size of letter for each ring, or it looks like a ransom note.
    const sizes = [], fitted = captions.map((c) => { const f = lettering(c, k, wide, c.g ? biggest : biggest + 1); if (f) (sizes[c.g] ??= []).push(f.size); return f; });
    const usual = sizes.map((all) => all.sort((a, b) => a - b)[Math.floor(all.length / 3)]);
    captions.forEach((c, i) => c.caption.replaceChildren(...(fitted[i] ? letters(c, k, fitted[i].size > usual[c.g] * 1.08 ? lettering(c, k, wide, usual[c.g] * 1.08) : fitted[i]) : [])));
  };
  if (still) {
    svg.setAttribute('viewBox', [box[0] - 6, box[1] - 6, box[2] - box[0] + 12, -box[1] + 12].join(' '));
    svg.write = () => { was = 0; write(); return captions.filter((c) => !c.caption.childNodes.length).length; };
    return svg;
  }
  const soon = () => { waiting ||= requestAnimationFrame(write); };
  movable(svg, [box[0] - 6, box[1] - 6, box[2] - box[0] + 12, -box[1] + 12], family.root, soon);
  new ResizeObserver(soon).observe(svg);
  // Widths measured before the letters arrived are wrong.
  if (document.fonts?.status !== 'loaded') void document.fonts?.ready.then(() => { widths.clear(); was = 0; soon(); });
  return svg;
}

/** How a name goes in its place, for a scale of k pixels per unit. Along the ring where it's wide, along the ray where it's narrow. */
function lettering({ name, when, g, step, r0, r1 }, k, wide, biggest) {
  const deep = (r1 - r0) * k, air = Math.min(14, deep * 0.16);
  const rooms = !g ? [{ how: 'flat', along: r1 * 1.42 * k, across: r1 * 0.74 * k }] : [{ how: 'arc', along: step * (r0 + (r1 - r0) * 0.3) * k - air, across: deep - air }, { how: 'ray', along: deep - air, across: step * (r0 + (r1 - r0) * 0.25) * k - Math.min(4, air) }];
  return fit(name, when, rooms, wide, biggest);
}
function letters({ g, a0, a1, mid, r1, rm, id }, k, text) {
  const size = text.size / k, rows = [...text.lines.map((t) => ({ t, h: 1 })), ...(text.years ? [{ t: text.years, h: YEARS }] : [])], tall = rows.reduce((n, r) => n + r.h, 0) * size * LINE;
  let y = -tall / 2;
  // Where each line sits, from the top one down.
  for (const r of rows) { y += r.h * size * LINE; r.y = y - r.h * size * (LINE - 0.84) ; }
  const kind = (r) => ({ 'text-anchor': 'middle', 'font-size': r.h * size, class: r.h < 1 ? 'yr' : null });
  if (text.how === 'arc') return rows.flatMap((r, i) => {
    const at = rm - r.y, [x0, y0] = point(at, a0), [x1, y1] = point(at, a1);
    return [el('defs', {}, el('path', { id: `${id}-${i}`, d: `M${x0} ${y0}A${at} ${at} 0 0 1 ${x1} ${y1}` })), el('text', kind(r), el('textPath', { href: `#${id}-${i}`, startOffset: '50%' }, r.t))];
  });
  const [cx, cy] = g ? point(rm, mid) : [0, -r1 * 0.43], deg = (mid * 180) / Math.PI;
  return [el('g', { transform: `translate(${cx} ${cy}) rotate(${!g ? 0 : mid > Math.PI / 2 ? 180 - deg : -deg})` }, ...rows.map((r) => el('text', { ...kind(r), y: r.y }, r.t)))];
}
