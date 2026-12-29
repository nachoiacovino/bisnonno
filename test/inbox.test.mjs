import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inbox } from '../lib/server/inbox.js';
import { resend } from '../lib/server/mail.js';

const key = 'k'.repeat(40), sent = [], answer = { status: 200 };
const take = inbox({ key, to: 'us@x.example', post: resend({ key: 'secret', from: 'Us <hi@x.example>', ask: async (_, r) => { sent.push(JSON.parse(r.body)); return new Response('{}', answer); } }) });
const say = (body, auth = `Bearer ${key}`, to = take) => to(new Request('https://x.example/api/inbox/', { method: 'POST', headers: auth ? { authorization: auth } : {}, body: typeof body === 'string' ? body : JSON.stringify(body) }));
const fine = { subject: 'New family: Rosa', text: 'From: Montefinto', reply_to: 'a@b.example' };

test('a message from the website arrives, and always at the same address', async () => {
  assert.equal((await say({ ...fine, to: 'somebody@else.example', from: 'x@y.example' })).status, 200);
  assert.deepEqual(sent, [{ from: 'Us <hi@x.example>', to: ['us@x.example'], ...fine }]);
});
test('nobody else can leave one, and nothing broken goes out', async () => {
  sent.length = 0;
  for (const auth of ['', 'Bearer ', `Bearer ${key}x`, key]) assert.equal((await say(fine, auth)).status, 401, auth);
  for (const bad of ['', 'x', '{}', 'null', { ...fine, subject: 'a\nBcc: x@y.example' }, { ...fine, reply_to: 'a@b.example, c@d.example' }, { ...fine, text: ' ' }, { ...fine, text: 'x'.repeat(30_000) }]) assert.equal((await say(bad)).status, 400);
  for (const how of [{}, { key: 'short', to: 'a@b.example' }, { key }]) assert.equal((await say(fine, undefined, inbox(how))).status, 404);
  assert.equal(sent.length, 0);
  answer.status = 500; assert.equal((await say(fine)).status, 502); answer.status = 200;
});
