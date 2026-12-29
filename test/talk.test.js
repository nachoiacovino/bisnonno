import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inside, sameThing, threads } from '../lib/talk.js';

const n = (id, more = {}) => ({ id, at: `2026-12-29T10:0${id}:00Z`, name: 'Bea', text: `say ${id}`, person: 'I1', ...more });

test('notes become conversations, and the ones that wait come first', () => {
  const all = threads([n('1'), n('2', { is: 'fix' }), n('3', { to: '1' }), n('4', { to: '2', is: 'done', own: true }), n('5', { is: 'me', text: '' }), n('6')]);
  assert.deepEqual(all.map((t) => [t.id, t.done, t.fix, t.answers.length]), [['6', false, false, 0], ['1', false, false, 1], ['2', true, true, 1]]);
});

test('only whoever keeps the tree settles a conversation, and a new answer opens it again', () => {
  const ask = n('1'), done = n('2', { to: '1', is: 'done', own: true });
  assert.equal(threads([ask, { ...done, own: undefined }])[0].done, false);
  assert.equal(threads([ask, done])[0].done, true);
  assert.equal(threads([ask, done, n('3', { to: '1' })])[0].done, false);
  // Settled without words says nothing, and an answer to something deleted stands on its own.
  assert.deepEqual(threads([ask, { ...done, text: '' }])[0].answers, []);
  assert.deepEqual(threads([n('3', { to: 'gone' }), { ...done, to: 'gone' }]).map((t) => t.id), ['3']);
});

test('who came in, once each, and what a comment is about', () => {
  assert.deepEqual(inside([n('1', { is: 'me' }), n('2', { is: 'me' }), n('3', { is: 'me', person: 'I2' }), n('4')]), ['I1', 'I2']);
  const a = { what: 'picture', id: 'm1', title: 'The square' };
  assert.deepEqual([sameThing(a, { ...a, title: 'La plaza' }), sameThing(a, { what: 'picture', title: 'The square' }), sameThing(a, { ...a, what: 'place' }), sameThing(undefined, a)], [true, true, false, false]);
});
