import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fit, shorter, wrap } from '../lib/names.js';

const wide = (s) => s.length * 0.5; // every letter half as wide as it's high
const room = (along, across, how = 'arc') => [{ along, across, how }];

test('lines are balanced and never cut a word', () => {
  assert.deepEqual(wrap(['Maria', 'Giovanna', 'della', 'Rovere'], 2, wide).lines, ['Maria Giovanna', 'della Rovere']);
  assert.deepEqual(wrap(['A', 'Bartolomeo', 'C'], 3, wide).lines, ['A', 'Bartolomeo', 'C']);
});

test('more of the name appears as the place grows', () => {
  const name = 'Maria Giovanna Bevilacqua', at = (k) => fit(name, '1870–1941', room(60 * k, 40 * k), wide);
  assert.equal(at(0.3), null, 'nothing is better than something nobody can read');
  assert.deepEqual(at(0.72).lines.join(' '), 'Maria Bevilacqua');
  assert.equal(at(2).lines.join(' '), name);
  assert.equal(at(2).years, '1870–1941');
  assert.equal(at(8).size, 15, 'letters stay the same size on the screen');
  for (const k of [0.72, 1, 1.5, 2, 4]) { const f = at(k), text = [...f.lines, f.years]; assert.ok(Math.max(...text.map(wide)) * f.size <= 60 * k * 1.001); assert.ok(f.lines.length * f.size <= 40 * k); assert.ok(!text.join('').includes('…')); }
});

test('it turns when that reads better', () => {
  assert.equal(fit('Rosa Prova', '', [{ along: 20, across: 90, how: 'arc' }, { along: 90, across: 20, how: 'ray' }], wide).how, 'ray');
  assert.equal(fit('Rosa Prova', '', [{ along: 90, across: 40, how: 'arc' }, { along: 95, across: 42, how: 'ray' }], wide).how, 'arc');
});

test('short names keep the surname whole', () => {
  assert.deepEqual(shorter('Anna Maria di Mauro').map((w) => w.join(' ')), ['Anna Maria di Mauro', 'Anna di Mauro', 'A. di Mauro']);
  assert.deepEqual(shorter('Светлана Ивановна Придуманова (Выдумкина)')[2].join(' '), 'С. Придуманова');
  assert.deepEqual(shorter('Sol'), [['Sol']]);
});
