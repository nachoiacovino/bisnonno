import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bare, each, fold, group, union } from '../lib/shared.js';

test('a few at a time, and the first one that fails stops the rest without leaving anything half done', async () => {
  const done = [], going = { now: 0, most: 0 }, work = async (n) => { going.most = Math.max(going.most, ++going.now); await new Promise((r) => { setTimeout(r, 2); }); going.now--; if (n === 4) throw new Error('four'); done.push(n); };
  await each([1, 2, 3], 2, work);
  assert.deepEqual([done.splice(0), going.most], [[1, 2, 3], 2]);
  await assert.rejects(each([4, 5, 6, 7, 8, 9], 3, work), /four/);
  assert.deepEqual([done.toSorted(), going.now], [[5, 6], 0]);
});
test('names are the same with other accents, capitals and spaces around them', () => {
  assert.deepEqual([fold(' Núñez '), fold(undefined), bare("D'Aló, Ana"), bare('Müller-Ana')], ['nunez', '', 'd alo ana', 'muller ana']);
});
test('lists together, once each, and in groups', () => {
  assert.deepEqual(union(['a', 'b'], undefined, false, ['b', 'c']), ['a', 'b', 'c']);
  assert.deepEqual([...group([1, 2, 3], (n) => n % 2, (n) => n * 10)], [[1, [10, 30]], [0, [20]]]);
});
