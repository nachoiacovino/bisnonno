import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pace } from '../lib/often.js';

test('a page that nobody touches asks less, and at once when something happens', () => {
  let at = 1e9;
  const p = pace(() => at), asks = (minutes, often) => { let n = 0; for (const end = at + minutes * 60_000; at < end; at += 1000) if (p.due(often)) { p.asked(); n++; } return n; };
  assert.equal(asks(10, 20_000), 30);
  assert.ok(asks(60, 20_000) <= 31);
  p.stir();
  assert.equal(asks(5, 4000), 75);
});
