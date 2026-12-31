// Small changes the person makes on the page: the same on a computer and on the website. Each takes the tree and what the page sent.
import { apart } from './merge.js';

export const EDITS = {
  check: (t, { child, parent, ok, known }) => t.check(child, parent, ok === true, known === true),
  task: (t, { id, done, sent }) => (typeof sent === 'boolean' ? t.sentTask(id, sent) : t.finishTask(id, done)),
  root: (t, { id }) => t.setRoot(id),
  apart: (t, { a, b }) => apart(t, { a, b }),
};
