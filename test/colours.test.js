import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const [day, night] = read('styles/colours.css').split('@variant night').map((css) => Object.fromEntries([...css.matchAll(/--([\w-]+): (#\w+)/g)].map((m) => [m[1], m[2]])));
const light = (hex) => { const [r, g, b] = (hex.length === 4 ? [...hex.slice(1)].map((c) => c + c) : hex.slice(1).match(/../g)).map((c) => parseInt(c, 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const sides = [0, 1, 2, 3].flatMap((i) => [`side-${i}`, `side-${i}-pale`]);

for (const [when, c] of [['day', day], ['night', { ...day, ...night }]]) test(`every text can be read by ${when}`, () => {
  const papers = ['ground', 'sheet', 'card', 'field', 'wash'];
  for (const [word, behind] of [['ink', [...papers, 'land']], ['on-side', ['side-none', ...sides]], ['soft', papers], ['stamp', ['ground', 'sheet', 'card', 'field', 'land']], ['faint', c === day ? ['sheet'] : ['sheet', 'field']], ['on-block', ['block']], ['paper', ['album', 'seal']], ['album-soft', ['album']], ['on-print', ['print']], ['mark', ['print']], ['google-ink', ['google', 'google-hover']], ['gpt-ink', ['gpt', 'gpt-hover']]])
    for (const b of behind) assert.ok(contrast(c[word], c[b]) >= 4.5, `${word} on ${b}: ${contrast(c[word], c[b]).toFixed(2)}`);
});

test('a name on the stripes of who is probable can be read at night too', () => {
  for (const b of [0, 1, 2, 3].flatMap((i) => [`maybe-${i}`, `maybe-${i}-pale`, `under-${i}`])) assert.ok(contrast(night.ink, night[b]) >= 4.5, `ink on ${b}: ${contrast(night.ink, night[b]).toFixed(2)}`);
});

test('a colour is only written in colours.css, so nothing stays bright at night', () => {
  for (const f of ['app/globals.css', 'components/tree/bits.tsx', 'components/tree/pictures.tsx', 'components/tree/person.tsx', 'components/app/app.tsx', 'components/app/chat.tsx', 'components/shared/viewer.tsx', 'components/ui/button.tsx', 'components/ui/badge.tsx', 'lib/fan.js', 'lib/map.js'])
    assert.deepEqual(read(f).match(/#(?!(?:fff|0000)\b)(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})\b(?=[^\w-])/gi) ?? [], [], f);
  assert.deepEqual([...read('lib/look.ts').matchAll(/(?:DAY|NIGHT) = '(#\w+)'/g)].map((m) => m[1]), [day.ground, night.ground]);
});
