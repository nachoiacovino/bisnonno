import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { rev } from '../lib/changes.js';
import { gmail, mailto } from '../lib/letter.ts';
import { prepare, TOOLS } from '../lib/tools.js';
import { Tree } from '../lib/tree.js';

const LETTER = { kind: 'letter', title: 'Ask for Rosa', to_name: 'Comune di Montefinto', to: 'stato@comune.example', found: 'https://comune.example/uffici', subject: 'Atto di nascita', message: 'Buongiorno,\n\nRosa & Antonio?\n[nome e cognome]' };

test('a letter goes on the list only when it can be sent as it is', () => {
  const t = new Tree();
  for (const [gone, why] of [['subject', /needs who/], ['message', /what to do|needs who/], ['to_name', /needs who/], ['found', /Never guess/], ['to', /Without an email address/]]) assert.throws(() => t.addTask({ ...LETTER, [gone]: undefined }), why, gone);
  // Only one address, and nothing that would add more people to the email.
  for (const to of ['a@b.example,c@d.example', 'a@b.example?bcc=c@d.example', 'a@b.example&cc=x@y.example', 'nobody', 'a b@c.example']) assert.throws(() => t.addTask({ ...LETTER, to }), /one email address/, to);
  const x = t.addTask(LETTER);
  assert.deepEqual([x.kind, x.to, x.subject], ['letter', 'stato@comune.example', 'Atto di nascita']);
  assert.throws(() => t.addTask(LETTER), /already on their list/);
  assert.ok(t.addTask({ ...LETTER, title: 'With a form', to: undefined, found: undefined, url: 'https://comune.example/form' }));
});

test('it waits for an answer once it is sent, and its words stay as they went out', () => {
  const t = new Tree(), { id } = t.addTask(LETTER), look = t.addTask({ kind: 'open', title: 'Look', details: 'There' });
  t.changeTask(id, { message: 'Otra cosa' });
  assert.deepEqual([t.data.tasks[0].message, t.data.tasks[0].to], ['Otra cosa', LETTER.to]);
  assert.throws(() => t.changeTask(id, { to: 'nobody' }), /one email address/);
  t.sentTask(id, true);
  assert.match(t.data.tasks[0].sent, /^\d{4}-\d\d-\d\d$/);
  assert.throws(() => t.changeTask(id, { message: 'x' }), /already sent/);
  t.sentTask(look.id, true);
  assert.match(t.data.tasks[1].sent, /^\d{4}-\d\d-\d\d$/);
  t.sentTask(look.id, false);
  assert.equal(t.data.tasks[1].sent, undefined);
  t.sentTask(id, false);
  assert.equal(t.data.tasks[0].sent, undefined);
});

test('it opens in their email with every line and sign in its place', () => {
  const at = new URL(mailto(LETTER));
  assert.equal(at.pathname, LETTER.to);
  assert.deepEqual([...at.searchParams.keys()], ['subject', 'body']);
  assert.equal(at.searchParams.get('body'), LETTER.message.replaceAll('\n', '\r\n'));
  assert.equal(new URL(gmail(LETTER)).searchParams.get('to'), LETTER.to);
  assert.equal(gmail({ ...LETTER, message: 'ж'.repeat(3000) }), null);
});

test('an agent writes the letter, changes it with its rev, and says when it went out', async () => {
  const tool = TOOLS.find((x) => x.name === 'save_task');
  assert.match(tool.description, /only after you show them/);
  assert.deepEqual(tool.inputSchema.properties.kind.enum, ['open', 'relative', 'letter']);
  const demo = new Tree({ data: JSON.parse(readFileSync(new URL('../demo/family.json', import.meta.url))) }), had = demo.data.tasks.find((x) => x.kind === 'letter');
  assert.ok(had && had.to.endsWith('.example') && had.translation);
  const use = (a) => { const x = prepare('save_task', a, ['write']); return x.work(demo, x.args, { can: ['write'], by: 'Test' }); };
  await assert.rejects(async () => use({ id: had.id, subject: 'x' }), /rev/);
  await use({ id: had.id, subject: 'Altro', rev: rev(had) });
  await use({ id: had.id, sent: true });
  assert.deepEqual([had.subject, !!had.sent, !!had.done], ['Altro', true, false]);
  await use({ id: had.id, done: true });
  assert.equal(had.done, true);
});
