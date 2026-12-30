// The email when a family writes: who gets it, how often, and what it never says. Every family here is invented.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resend } from '../lib/server/mail.js';
import { Shared, secret } from '../lib/vault.js';
import { world } from './world.mjs';

/** Ana's tree, shared from her account, and her aunt with the link. */
async function family(t, lang) {
  const w = await world(); t.after(w.close);
  const ana = await w.person('ana@example.com'), via = async (what, b) => w.shared[what](b), key = secret(), owner = secret(), mine = new Shared({ id: 'none', key, owner, via });
  await mine.notes().catch(() => {});
  const { id } = await w.shared.create({ tree: 'x', gate: mine.keys.gate, owner }, { id: 'somebody' }), share = { id, key, owner, title: 'The Provas', version: 1, pics: {}, ...(lang && { lang }) };
  mine.id = id;
  await ana.post('share', { share });
  const aunt = new Shared({ id, key, via });
  return { w, ana, mine, aunt, share, says: (text = 'She was tall', more = {}) => aunt.note({ name: 'Zia Bea', text, person: 'I1', ...more }, secret()), count: async () => (await w.mailed()).length };
}

test('the family writes and whoever keeps the tree hears about it, without the words', async (t) => {
  const f = await family(t, 'es');
  await f.says();
  const [m] = await f.w.mailed();
  assert.deepEqual([m.to, m.subject], [['ana@example.com'], 'Tu familia escribió en tu árbol']);
  assert.match(m.text, /https:\/\/x\.example\/app\/#family/);
  const all = JSON.stringify(m);
  for (const x of ['Bea', 'tall', 'Provas', f.share.key, f.share.owner, f.share.id]) assert.ok(!all.includes(x), x);
});

test('one email until they look, and then one more', async (t) => {
  const f = await family(t);
  await Promise.all(['a', 'b', 'c', 'd'].map((x) => f.says(x)));
  assert.equal(await f.count(), 1, 'four at once');
  await f.says();
  assert.equal(await f.count(), 1);
  await f.ana.state();
  await f.says();
  assert.equal(await f.count(), 2, 'they had looked');
  // Reading with an agent is looking too.
  const a = await f.ana.agent({ can: ['family'] });
  await a.use('read_comments');
  await f.says();
  assert.equal(await f.count(), 3);
  // Nobody looks for a day.
  await f.w.db.query("update users set mailed = now() - interval '25 hours', seen = now() - interval '26 hours'");
  await f.says();
  await f.says();
  assert.equal(await f.count(), 4);
});

test('no email for saying who you are, or for what the keeper writes', async (t) => {
  const f = await family(t);
  await f.says('', { is: 'me' });
  await f.mine.note({ name: 'Ana', text: 'Thanks', person: 'I1' }, secret());
  assert.equal(await f.count(), 0);
});

test('writing somebody else\'s link in your account gets you nothing', async (t) => {
  const f = await family(t), eve = await f.w.person('eve@example.com');
  await eve.post('share', { share: { ...f.share, owner: secret() } });
  await f.says();
  assert.deepEqual((await f.w.mailed()).map((m) => m.to[0]), ['ana@example.com']);
});

test('they can turn it off, in the app or from their mail', async (t) => {
  const f = await family(t);
  assert.equal((await f.ana.state()).account.mailed, true);
  await f.ana.post('mailed', { on: false });
  assert.equal((await f.ana.state()).account.mailed, false);
  await f.says();
  assert.equal(await f.count(), 0);
  await f.ana.post('mailed', { on: true });
  await f.says();
  const [m] = await f.w.mailed(), q = new URL(/<(.+)>/.exec(m.headers['List-Unsubscribe'])[1]).searchParams;
  assert.equal(await f.w.mailer.stop(q.get('who'), 'x'.repeat(64)), false);
  assert.equal(await f.w.mailer.stop(q.get('who'), null), false);
  assert.equal((await f.ana.state()).account.mailed, true);
  assert.equal(await f.w.mailer.stop(q.get('who'), q.get('key')), true);
  assert.equal((await f.ana.state()).account.mailed, false);
});

test('when the email can\'t go, the comment stays and the next one tries again', async (t) => {
  const f = await family(t), { error } = console, said = [];
  console.error = (...x) => said.push(x.join(' ')); t.after(() => { console.error = error; });
  f.w.mails.down = true;
  await f.says();
  assert.equal(await f.count(), 0);
  assert.equal((await f.aunt.notes()).length, 1);
  assert.ok(said.length === 1 && !said[0].includes('ana@'));
  f.w.mails.down = false;
  await f.says();
  assert.equal(await f.count(), 1);
  await assert.rejects(resend({ key: 'k', from: 'f', ask: async () => new Response('', { status: 422 }) })({}), /422/);
  await assert.rejects(resend({})({}), /not set up/);
});
