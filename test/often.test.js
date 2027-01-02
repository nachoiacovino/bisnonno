import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pace } from '../lib/often.js';

test('a page that nobody touches asks less, and at once when something happens', () => {
  let at = 1e9;
  const p = pace(() => at), asks = (minutes, often) => { let n = 0; for (const end = at + minutes * 60_000; at < end; at += 1000) if (p.due(often)) { p.asked(); n++; } return n; };
  assert.equal(asks(10, 20_000), 30);
  assert.ok(asks(60, 20_000) <= 31);
  p.stir();
  assert.equal(asks(5, 4000), 0, 'news alone doesn\'t wake it once everybody left');
  p.touch();
  assert.equal(p.quiet(), false);
  assert.equal(asks(5, 4000), 75);
});

test('after an hour without anybody it stops, also with an agent at work', () => {
  let at = 1e9;
  const p = pace(() => at);
  let n = 0;
  for (let i = 0; i < 24 * 3600; i++) { at += 1000; if (i % 60 === 0) p.stir(); if (p.due(20_000)) { p.asked(); n++; } }
  assert.ok(n <= 181, `${n}`);
  assert.equal(p.quiet(), true);
  p.touch();
  assert.equal(p.due(20_000), true);
});
