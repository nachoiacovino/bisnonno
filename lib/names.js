// Fits a name in its place in the tree: whole words, balanced lines, and as much as can be read at this zoom.
const LINE = 1.16, YEARS = 0.84, SMALLEST = 8.5, LAST_RESORT = 7;

/** Breaks words in n lines so the widest is as narrow as it can be. */
export function wrap(words, n, wide) {
  const space = wide(' '), sums = [0];
  for (const w of words) sums.push(sums.at(-1) + wide(w));
  const width = (a, b) => sums[b] - sums[a] + space * (b - a - 1);
  let best = words.map((_, i) => ({ width: width(0, i + 1), cuts: [] }));
  for (let k = 2; k <= n; k++) best = words.map((_, i) => { let b = { width: Infinity, cuts: [] }; for (let j = k - 2; j < i; j++) { const w = Math.max(best[j].width, width(j + 1, i + 1)); if (w < b.width) b = { width: w, cuts: [...best[j].cuts, j + 1] }; } return b; });
  const { width: widest, cuts } = best.at(-1), at = [0, ...cuts, words.length];
  return { width: widest, lines: at.slice(1).map((end, i) => words.slice(at[i], end).join(' ')) };
}

/** The same person with fewer letters: without the middle names, then with an initial. */
export function shorter(name) {
  const words = name.replace(/\s*\(.*?\)/g, '').split(/\s+/).filter(Boolean);
  if (words.length < 2) return [words];
  const small = /^(d[aeio]l?|dell[aeo']?|la|las|los|von|van|der?|y)$/i;
  let last = words.length - 1;
  while (last > 1 && small.test(words[last - 1])) last--;
  const end = words.slice(last);
  return [words, [words[0], ...end], [`${[...words[0]][0]}.`, ...end]];
}

/**
 * rooms: the ways text can go in, best first: { along, across, how }. In pixels of the screen.
 * wide: how wide a text is when its letters are 1 pixel high.
 * Returns { how, size, lines, years } or null when nothing readable fits.
 */
export function fit(name, years, rooms, wide, biggest = 15) {
  const names = name.split(/\s+/).filter(Boolean), tries = [names, ...shorter(name)];
  // Better small than blank, but only when even the short name doesn't go in at a comfortable size.
  for (const least of [SMALLEST, LAST_RESORT]) for (const words of tries) {
    let best = null;
    for (const [i, { along, across, how }] of rooms.entries()) for (let n = 1; n <= Math.min(4, words.length); n++) {
      const { width, lines } = wrap(words, n, wide);
      const size = Math.min(biggest, along / width, across / (n * LINE)), full = years ? Math.min(biggest, along / width, along / (wide(years) * YEARS), across / ((n + YEARS) * LINE)) : 0;
      const dated = full >= least && full >= size * 0.8, s = dated ? full : size;
      // The first way wins unless another is clearly bigger. Fewer lines when it's the same.
      const worth = s * (i ? 0.88 : 1) - n * 0.05 + (dated ? 0.6 : 0);
      if (s >= least && (!best || worth > best.worth)) best = { how, size: s, lines, years: dated ? years : '', worth };
    }
    if (best) return best;
  }
  return null;
}
export { LINE, YEARS };
