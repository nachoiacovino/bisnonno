// Makes public/map.json, the outlines behind the map of a tree: node scripts/map.mjs <folder with the three files>
// They are Natural Earth's (public domain): ne_50m_land, ne_50m_admin_0_boundary_lines_land and ne_50m_admin_0_countries, as .geojson
// from github.com/nvkelso/natural-earth-vector. We serve our own copy, so no map company learns where a family lived.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (n) => JSON.parse(readFileSync(join(process.argv[2], `ne_50m_${n}.geojson`), 'utf8')).features;
const FINE = 0.02;

/** Douglas-Peucker: drops the points nobody would miss. */
function thin(line) {
  const keep = new Uint8Array(line.length), todo = [[0, line.length - 1]];
  keep[0] = keep[line.length - 1] = 1;
  while (todo.length) {
    const [a, b] = todo.pop(), [ax, ay] = line[a], [bx, by] = line[b], d = Math.hypot(bx - ax, by - ay);
    let far = FINE, at = 0;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = line[i], off = d ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / d : Math.hypot(x - ax, y - ay);
      if (off > far) { far = off; at = i; }
    }
    if (at) { keep[at] = 1; todo.push([a, at], [at, b]); }
  }
  return line.filter((_, i) => keep[i]);
}
/** Hundredths of a degree, each point counted from the one before. */
const pack = (line) => { let x = 0, y = 0; return thin(line).flatMap(([lon, lat]) => { const a = Math.round(lon * 100), b = Math.round(lat * 100), out = [a - x, b - y]; x = a; y = b; return out; }); };
const parts = (g) => (/^Multi/.test(g.type) ? g.coordinates : [g.coordinates]);

const land = read('land').flatMap((f) => parts(f.geometry)).flat().filter((r) => r.some(([, lat]) => lat > -60)).map(pack).filter((r) => r.length > 6);
// Borders somebody disputes are left out: this is a map of a family, not of who owns what.
const borders = read('admin_0_boundary_lines_land').filter((f) => /^International/.test(f.properties.FEATURECLA)).flatMap((f) => parts(f.geometry)).map(pack);
// Natural Earth's Portuguese is the one from Portugal, and the page speaks the one from Brazil.
const regions = new Intl.DisplayNames('pt-BR', { type: 'region', fallback: 'none' }), taken = new Set();
/** Some islands carry the code of their country, which only the country itself gets. */
const brazil = (p) => { const c = p.ISO_A2_EH, own = /^[A-Z]{2}$/.test(c) && !taken.has(c) && regions.of(c); taken.add(c); return own || p.NAME_PT; };
const names = read('admin_0_countries').filter((f) => { const c = f.geometry.coordinates.flat(9), lat = c.filter((_, i) => i % 2); return Math.max(...lat) - Math.min(...lat) > 1.5; }).map((f) => f.properties).filter((p) => p.LABELRANK < 7).sort((a, b) => a.LABELRANK - b.LABELRANK).map((p) => [Math.round(p.LABEL_Y * 10) / 10, Math.round(p.LABEL_X * 10) / 10, p.NAME_EN, p.NAME_ES, p.NAME_RU, brazil(p), p.NAME_DE]);
writeFileSync(new URL('../public/map.json', import.meta.url), JSON.stringify({ land, borders, names }));
console.log(land.length, 'coasts', borders.length, 'borders', names.length, 'countries');
