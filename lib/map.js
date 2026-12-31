/** @import { Drawing } from './fan.js' */
/** @import { Family, Happening, Person, Place } from './types.ts' */
// Where the family lived: every place with coordinates, and a line for each move. The outlines are ours (scripts/map.mjs), so no map company sees which places are asked for.
import { el, HUES, movable, sides } from './fan.js';

const PLAIN = 'var(--side-none)';
/** Mercator, in degrees of longitude. */
const flat = (lat, lon) => [lon, (-Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360)) * 180) / Math.PI];
const short = (name) => name.split(/ \(|, | — /)[0];

let world = null;
const outlines = () => (world ??= fetch('/map.json').then((r) => { if (!r.ok) throw new Error('no map'); return r.json(); }).catch((e) => { world = null; throw e; }));
function line(packed, [x0, y0, x1, y1], close) {
  let x = 0, y = 0, d = '', a = Infinity, b = Infinity, c = -Infinity, e = -Infinity;
  for (let i = 0; i < packed.length; i += 2) { x += packed[i]; y += packed[i + 1]; const [px, py] = flat(y / 100, x / 100); d += `${i ? 'L' : 'M'}${px.toFixed(2)} ${py.toFixed(2)}`; a = Math.min(a, px); c = Math.max(c, px); b = Math.min(b, py); e = Math.max(e, py); }
  return a > x1 || c < x0 || b > y1 || e < y0 ? '' : d + (close ? 'Z' : '');
}

/** What happened in each place, and who moved from where to where. only: these people and nobody else.
 * @param {Family} family @param {Set<string>} [only] @returns {{ here: Map<string, { person: Person, event: Happening }[]>, moves: { from: string, to: string, side?: number, who: Person[], sure: boolean }[], side: Map<string, number> }}
 */
export function travels(family, only) {
  const side = sides(family), here = new Map(Object.keys(family.places ?? {}).map((k) => [k, []])), moves = new Map();
  for (const p of Object.values(family.people)) {
    if (only && !only.has(p.id)) continue;
    let last = null;
    for (const e of [p.birth && { what: 'BIRT', ...p.birth }, ...(p.life ?? []), p.death && { what: 'DEAT', ...p.death }]) {
      if (!e?.at || !here.has(e.at)) continue;
      here.get(e.at).push({ person: p, event: e });
      // Something without a date can't say who went where: we don't know when it was.
      if (!e.date && !/^(BIRT|DEAT)$/.test(e.what)) continue;
      if (last && last.at !== e.at) {
        const key = `${last.at} ${e.at} ${side.get(p.id)}`, m = moves.get(key) ?? { from: last.at, to: e.at, side: side.get(p.id), who: [], sure: false };
        if (!m.who.includes(p)) m.who.push(p);
        m.sure ||= !/probable|lead/.test(`${e.sure} ${last.sure}`);
        moves.set(key, m);
      }
      last = e;
    }
  }
  return { here, moves: [...moves.values()], side };
}
/** The places worth a pin: somebody of the family was there, or somebody wrote why it matters. A place that's only in a photo isn't one. @param {Family} family @param {ReturnType<typeof travels>['here']} here @returns {Place[]} */
export function known(family, here) {
  const all = Object.values(family.places ?? {}), ours = all.filter((p) => here.get(p.id).length || p.notes);
  return ours.length ? ours : all;
}
export const colour = (/** @type {number | undefined} */ side) => (side === undefined ? PLAIN : HUES[side][0]);

/** The map as a drawing that moves and zooms like the tree. tongue: the place of the language in lib/langs.js. among: only these people, and these places even with none of them.
 * @param {Family} family @param {{ onPick: (id: string) => void, picked: string | null, words: { map: string }, tongue?: number, among?: { people: Set<string>, places: Set<string> } }} how @returns {Drawing}
 */
export function drawMap(family, { onPick, picked, words, tongue = 0, among }) {
  const { here, moves, side } = travels(family, among?.people), ours = among ? Object.values(family.places ?? {}).filter((p) => here.get(p.id).length || among.places.has(p.id)) : known(family, here), places = !picked || ours.some((p) => p.id === picked) ? ours : [...ours, family.places[picked]].filter(Boolean), xy = new Map(places.map((p) => [p.id, flat(...p.at)]));
  const xs = [...xy.values()].map((p) => p[0]), ys = [...xy.values()].map((p) => p[1]), around = (ps, least) => {
    const [a, b, c, d] = [Math.min(...ps.map((p) => p[0])), Math.min(...ps.map((p) => p[1])), Math.max(...ps.map((p) => p[0])), Math.max(...ps.map((p) => p[1]))], w = Math.max(least, (c - a) * 1.24), h = Math.max(least, (d - b) * 1.24);
    return [(a + c - w) / 2, (b + d - h) / 2, w, h];
  };
  const whole = around([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], 6), far = [whole[0] - whole[2] * 2, whole[1] - whole[3] * 2, whole[0] + whole[2] * 3, whole[1] + whole[3] * 3];
  const land = el('path', { class: 'land' }), borders = el('path', { class: 'border-of' }), lines = el('g'), pins = el('g'), names = el('g', { class: 'country', 'aria-hidden': 'true' });
  const svg = el('svg', { class: 'map', role: 'group', 'aria-label': words.map }, el('rect', { class: 'sea', x: far[0] - 400, y: far[1] - 400, width: 1600, height: 1600 }), land, borders, names, lines, pins);
  let countries = [], was = 0;

  function paint() {
    const m = svg.getScreenCTM(), k = m?.a;
    if (!k || Math.abs(k - was) < was * 0.001) return;
    was = k;
    const u = 1 / k, box = svg.getBoundingClientRect(), back = m.inverse(), [left, right] = [box.left, box.right].map((x) => new DOMPoint(x, 0).matrixTransform(back).x), taken = [], free = (b) => { if (taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) return false; taken.push(b); return true; };
    // Places closer than a finger become one, and pressing it comes nearer.
    const groups = [];
    for (const p of [...places].sort((a, b) => here.get(b.id).length - here.get(a.id).length)) {
      const [x, y] = xy.get(p.id), near = groups.find((g) => Math.hypot(g.x - x, g.y - y) * k < 30);
      if (near) near.places.push(p); else groups.push({ x, y, places: [p] });
    }
    for (const g of groups) taken.push([g.x - 13 * u, g.y - 13 * u, g.x + 13 * u, g.y + 13 * u]);
    pins.replaceChildren(...groups.map((g) => {
      const [p] = g.places, some = g.places.length > 1, on = g.places.some((x) => x.id === picked), name = short(p.name), wide = name.length * 7.4 + (some ? 26 : 0);
      const spots = [[17, 5, 'start', 15, -9, wide + 17, 9], [-17, 5, 'end', -wide - 17, -9, -15, 9], [0, 31, 'middle', -wide / 2, 17, wide / 2, 35], [0, -20, 'middle', -wide / 2, -34, wide / 2, -17]];
      const inside = spots.filter((s) => g.x + s[3] * u > left && g.x + s[5] * u < right), at = (inside.length ? inside : spots).find((s) => free([g.x + s[3] * u, g.y + s[4] * u, g.x + s[5] * u, g.y + s[6] * u])), sides = [...new Set(g.places.flatMap((x) => here.get(x.id).map((h) => side.get(h.person.id))))].sort();
      const label = some ? g.places.map((x) => short(x.name)).join(', ') : p.name, open = () => (some ? svg.lookAt(around(g.places.map((x) => xy.get(x.id)), 1.5)) : onPick(p.id));
      const e = el('g', { class: `pin${on ? ' on' : ''}`, transform: `translate(${g.x} ${g.y}) scale(${u})`, tabindex: 0, role: 'button', 'aria-label': label }, el('title', {}, label), el('circle', { r: 20, fill: 'transparent' }),
        ...(sides.length > 1 ? [el('circle', { class: 'ring', r: 13, fill: colour(sides[1]) })] : []), el('circle', { class: 'dot', r: sides.length > 1 ? 9 : 11, fill: colour(sides[0]) }), some && el('text', { class: 'count', y: 4.5, 'text-anchor': 'middle' }, String(g.places.length)),
        at && el('text', { x: at[0], y: at[1], 'text-anchor': at[2] }, some ? `${name} +${g.places.length - 1}` : name));
      e.addEventListener('click', open);
      e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); open(); } });
      return e;
    }));
    lines.replaceChildren(...moves.flatMap((v) => {
      const [ax, ay] = xy.get(v.from), [bx, by] = xy.get(v.to), dx = bx - ax, dy = by - ay, bend = 0.12 + 0.05 * (v.side ?? 0);
      if (Math.hypot(dx, dy) * k < 34) return [];
      const cx = (ax + bx) / 2 + dy * bend, cy = (ay + by) / 2 - dx * bend, x = (ax + bx) / 4 + cx / 2, y = (ay + by) / 4 + cy / 2;
      const d = `M${ax} ${ay}Q${cx} ${cy} ${bx} ${by}`, dash = v.sure ? null : '7 5';
      // Ink on both sides of the colour, or the pastels get lost on the paper.
      return [el('path', { class: 'move ink', d, 'stroke-dasharray': dash }), el('path', { class: 'move', d, stroke: colour(v.side), 'stroke-dasharray': dash }), el('path', { class: 'way', d: 'M7 0L-5 -5.5L-2.5 0L-5 5.5Z', fill: colour(v.side), transform: `translate(${x} ${y}) scale(${u}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})` })];
    }));
    names.replaceChildren(...countries.flatMap(([lat, lon, ...n]) => { const [x, y] = flat(lat, lon), w = n[tongue].length * 4.6; return x < far[0] || x > far[2] || y < far[1] || y > far[3] || !free([x - w * u, y - 9 * u, x + w * u, y + 7 * u]) ? [] : [el('text', { transform: `translate(${x} ${y}) scale(${u})`, 'text-anchor': 'middle' }, n[tongue])]; }));
  }
  movable(svg, whole, 'map', paint);
  new ResizeObserver(() => { was = 0; paint(); }).observe(svg);
  // Without the outlines, the places and lines still show.
  outlines().then((w) => { land.setAttribute('d', w.land.map((r) => line(r, far, true)).join('')); borders.setAttribute('d', w.borders.map((r) => line(r, far)).join('')); countries = w.names; was = 0; paint(); }, () => {});
  return svg;
}
