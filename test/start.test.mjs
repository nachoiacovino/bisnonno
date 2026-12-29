// The link that somebody on their phone gets by email: what it says, how often it goes, and what the answer never tells. Nobody here is real.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { paths } from '../lib/i18n.ts';
import { MAX, start } from '../lib/server/start.js';
import { world } from './world.mjs';

async function ready(t) {
  const w = await world(); t.after(w.close);
  const sent = [], how = { down: false }, go = start({ door: w.door, site: w.origin, post: async (m) => { if (how.down) throw new Error('Resend said 500'); sent.push(m); } });
  const ask = async (body, { ip = '1.1.1.1', origin = w.origin } = {}) => { const r = await go(new Request(`${w.origin}/api/start/`, { method: 'POST', headers: origin ? { origin } : {}, body: typeof body === 'string' ? body : JSON.stringify(body) }), ip); return [r.status, await r.json()]; };
  return { w, sent, how, ask };
}
const OK = [200, { ok: true }];

test('one email with the link, in their language, and nothing they wrote', async (t) => {
  const { sent, ask } = await ready(t);
  assert.deepEqual(await ask({ email: ' Ana@Example.com ', lang: 'es', text: 'BUY THIS', subject: 'BUY THIS' }), OK);
  assert.deepEqual(await ask({ email: 'bea@example.com', lang: '<b>BUY THIS' }), OK);
  assert.deepEqual(sent.map((m) => [m.to, m.subject]), [[['ana@example.com'], 'Tu enlace para empezar tu árbol familiar'], [['bea@example.com'], 'Your link to start your family tree']]);
  for (const [i, lang] of ['es', 'en'].entries()) {
    assert.deepEqual(Object.keys(sent[i]).sort(), ['subject', 'text', 'to']);
    assert.ok(sent[i].text.includes('https://x.example/app/?utm_source=email\n') && sent[i].text.includes(`https://x.example${paths.gedcom[lang]}\n`));
    assert.doesNotMatch(JSON.stringify(sent[i]), /BUY|undefined/);
  }
  assert.ok(!sent[1].text.includes('@'));
  // The app also speaks Russian, and its door asks for this too.
  assert.deepEqual(await ask({ email: 'vera@example.com', lang: 'ru' }), OK);
  assert.match(sent[2].subject, /древо/);
});

test('the answer is the same with an account, without one, and when it went there already', async (t) => {
  const { w, sent, ask } = await ready(t);
  await w.person('ana@example.com');
  assert.deepEqual([await ask({ email: 'ana@example.com' }), await ask({ email: 'nobody@example.com' })], [OK, OK]);
  for (let i = 0; i < 5; i++) assert.deepEqual(await ask({ email: `ana+${i}@example.com` }, { ip: `2.2.2.${i}` }), OK);
  assert.equal(sent.length, MAX.address + 1);
  for (const email of ['r.osa@gmail.com', 'ro.sa@gmail.com', 'rosa+x@googlemail.com', 'ROSA@gmail.com']) await ask({ email }, { ip: '3.3.3.3' });
  assert.equal(sent.length, MAX.address * 2 + 1, 'all four are the same box');
});

test('one visitor can\'t ask for many, and all of them together leave room for the other emails', async (t) => {
  const { sent, ask } = await ready(t);
  for (let i = 0; i < MAX.ip; i++) assert.deepEqual(await ask({ email: `a${i}@example.com` }), OK);
  assert.deepEqual(await ask({ email: 'b@example.com' }), [429, { error: 'busy' }]);
  for (let i = MAX.ip; i < MAX.all; i++) assert.deepEqual(await ask({ email: `a${i}@example.com` }, { ip: `4.4.4.${i}` }), OK);
  for (let i = 0; i < 3; i++) assert.deepEqual(await ask({ email: 'c@example.com' }, { ip: '5.5.5.5' }), [429, { error: 'busy' }]);
  assert.equal(sent.length, MAX.all);
});

test('nothing broken goes out, and no other site can ask', async (t) => {
  const { sent, ask } = await ready(t);
  for (const [i, email] of ['', 'a', 'a@b', 'a@b.com, c@d.com', 'a b@c.com', 'x@y.com\nBcc: z@z.com', 'Ana <a@b.com>', ['a@b.com', 'c@d.com'], { a: 1 }, null].entries()) assert.deepEqual(await ask({ email }, { ip: `6.6.6.${i}` }), [400, { error: 'email' }], String(email));
  for (const [i, raw] of ['', 'x', 'null', '[]', JSON.stringify({ email: 'a@b.com', x: 'x'.repeat(2000) })].entries()) assert.equal((await ask(raw, { ip: `7.7.7.${i}` }))[0], 400);
  for (const origin of ['', 'https://evil.example', 'null']) assert.equal((await ask({ email: 'a@b.com' }, { origin }))[0], 403);
  assert.equal(sent.length, 0);
});

test('when it can\'t go they hear about it, and it doesn\'t use up their tries', async (t) => {
  const { w, sent, how, ask } = await ready(t), { error } = console, said = [];
  console.error = (...x) => said.push(x.join(' ')); t.after(() => { console.error = error; });
  how.down = true;
  for (let i = 0; i < 4; i++) assert.deepEqual(await ask({ email: 'ana@example.com' }), [502, { error: 'send' }]);
  how.down = false;
  assert.deepEqual(await ask({ email: 'ana@example.com' }), OK);
  assert.equal(sent.length, 1);
  assert.ok(said.length === 4 && !said.join().includes('ana'));
  // The address is nowhere in the database, only a hash.
  const { rows } = await w.db.query('select key from limits');
  assert.ok(rows.length && rows.every((r) => /^[0-9a-f]{64}$/.test(r.key)));
  assert.equal((await w.db.query('select 1 from users')).rows.length, 0);
});
