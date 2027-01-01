import assert from 'node:assert/strict';
import { test } from 'node:test';
import { r2 } from '../lib/server/r2.js';

/** A stand-in for the storage: files in a map, and three per page when it lists. */
function shelf({ bad = 0 } = {}) {
  const files = new Map(), seen = [];
  const ask = async (request) => {
    const url = new URL(request.url), key = decodeURIComponent(url.pathname.slice('/box/'.length));
    seen.push(`${request.method} ${key}`);
    assert.match(request.headers.get('authorization'), /^AWS4-HMAC-SHA256 Credential=me\/\d{8}\/auto\/s3\/aws4_request/);
    if (bad-- > 0) return new Response('later', { status: 503 });
    if (request.method === 'PUT') { files.set(key, Buffer.from(await request.arrayBuffer())); return new Response(''); }
    if (request.method === 'DELETE') { files.delete(key); return new Response(null, { status: 204 }); }
    if (!key) { const all = [...files.keys()].filter((k) => k.startsWith(url.searchParams.get('prefix'))); return new Response(`<L>${all.slice(0, 3).map((k) => `<Key>${k}</Key>`).join('')}<IsTruncated>${all.length > 3}</IsTruncated></L>`); }
    return files.has(key) ? new Response(files.get(key)) : new Response('<Error><Code>NoSuchKey</Code></Error>', { status: 404 });
  };
  return { files, seen, box: r2({ endpoint: 'https://a.example', bucket: 'box', id: 'me', secret: 'shh', ask, wait: 1 }) };
}

test('pictures go in and come back the same, and one that is not there is nothing', async () => {
  const { box } = shelf(), b = Buffer.from([0, 255, 137, 80, 13, 10]);
  await box.put('pages/a/g1.png', b);
  assert.deepEqual(await box.get('pages/a/g1.png'), b);
  assert.equal(await box.get('pages/a/g2.png'), null);
});

test('deleting takes only what it was told, and a folder goes whole', async () => {
  const { box, files, seen } = shelf();
  for (const n of [1, 10, 11, 2, 3, 4, 5]) await box.put(`pages/a/g${n}.jpg`, 'x');
  await box.put('pages/ab/g1.jpg', 'x');
  await box.del(['pages/a/g1.jpg']);
  assert.ok(files.has('pages/a/g10.jpg'));
  assert.ok(!seen.includes('GET '), 'one file goes without listing');
  await assert.rejects(box.clear('pages/a/g1'), /not a folder/);
  await box.clear('pages/a/');
  assert.deepEqual([...files.keys()], ['pages/ab/g1.jpg']);
});

test('an address opens one file for a while, and nothing of the key is in it', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-01T10:07:00Z') });
  const { box } = shelf(), q = (u) => Object.fromEntries(new URL(u).searchParams), one = await box.link('pages/a/g1.jpg', { type: 'image/jpeg', steady: true }), two = q(one);
  assert.equal(box.origin, 'https://a.example');
  assert.equal(new URL(one).pathname, '/box/pages/a/g1.jpg');
  assert.ok(!one.includes('shh'));
  assert.deepEqual([two['X-Amz-Expires'], two['X-Amz-Date'], two['response-content-type']], ['3600', '20270101T100000Z', 'image/jpeg']);
  // The same for half an hour, so the browser keeps the picture.
  t.mock.timers.tick(20 * 60_000); assert.equal(await box.link('pages/a/g1.jpg', { type: 'image/jpeg', steady: true }), one);
  t.mock.timers.tick(5 * 60_000); assert.notEqual(await box.link('pages/a/g1.jpg', { type: 'image/jpeg', steady: true }), one);
  assert.notEqual(q(await box.link('pages/a/g2.jpg', { type: 'image/jpeg', steady: true }))['X-Amz-Signature'], two['X-Amz-Signature']);
  // To leave a file: its size is part of what was signed.
  const five = q(await box.room('incoming/a/x', 5)), six = q(await box.room('incoming/a/x', 6));
  assert.deepEqual([five['X-Amz-Expires'], five['X-Amz-SignedHeaders']], ['600', 'content-length;host']);
  assert.notEqual(five['X-Amz-Signature'], six['X-Amz-Signature']);
  await assert.rejects(r2({}).link('a'), /is missing/);
});

test('a bad moment is tried again, a refusal is said, and nothing works without its key', async () => {
  const two = shelf({ bad: 2 });
  await two.box.put('a', 'x');
  assert.equal(two.files.size, 1);
  await assert.rejects(shelf({ bad: 3 }).box.get('a'), /503/);
  const no = r2({ endpoint: 'https://a.example', bucket: 'box', id: 'me', secret: 'shh', ask: async () => new Response('<Error><Code>AccessDenied</Code></Error>', { status: 403 }) });
  await assert.rejects(no.get('a'), /403: AccessDenied/);
  await assert.rejects(r2({}).get('a'), /is missing/);
});
