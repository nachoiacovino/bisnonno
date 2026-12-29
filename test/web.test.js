import assert from 'node:assert/strict';
import http from 'node:http';
import { test } from 'node:test';
import { Web, isPrivate, parseRobots, personOnly, readable } from '../lib/web.js';

const site = async (t, handler) => { const s = http.createServer(handler); await new Promise((r) => s.listen(0, '127.0.0.1', r)); t.after(() => { s.close(); s.closeAllConnections(); }); return `http://127.0.0.1:${s.address().port}`; };

test('private addresses are closed', async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:7f00:1']) assert.ok(isPrivate(ip), ip);
  for (const ip of ['1.1.1.1', '93.184.216.34', '2606:4700::1111']) assert.ok(!isPrivate(ip), ip);
  const w = new Web({ gap: 0 });
  for (const u of ['http://127.0.0.1:1/', 'http://localhost:1/', 'http://[::1]:1/', 'http://2130706433/', 'http://0x7f.1/']) await assert.rejects(w.open(u), (e) => e.code === 'private', u);
  for (const u of ['file:///etc/passwd', 'ftp://a.example/', 'http://user:pass@a.example/', 'nonsense']) await assert.rejects(w.open(u), (e) => e.code === 'address', u);
});

test('some sites are only for people', async () => {
  for (const h of ['www.familysearch.org', 'ancestry.com', 'iiif-antenati.cultura.gov.it']) assert.equal(personOnly(h), !h.startsWith('iiif'), h);
  await assert.rejects(new Web({ gap: 0 }).open('https://www.familysearch.org/x'), (e) => e.code === 'person');
});

test('robots.txt is followed', async (t) => {
  let hits = 0;
  const base = await site(t, (req, res) => { if (req.url === '/robots.txt') return res.end('User-agent: *\nDisallow: /private\nAllow: /private/open\n'); hits++; res.setHeader('content-type', 'text/html'); res.end('ok'); });
  const w = new Web({ gap: 0, allowPrivate: true });
  await assert.rejects(w.open(`${base}/private/x`), (e) => e.code === 'robots');
  assert.equal(hits, 0);
  await w.open(`${base}/private/open/1`);
  await w.open(`${base}/else`);
  assert.equal(hits, 2);
  assert.deepEqual(parseRobots('User-agent: a\nUser-agent: *\nDisallow:\n\nUser-agent: b\nDisallow: /'), []);
  assert.deepEqual(parseRobots('User-agent: *\nDisallow: /\n\nUser-agent: bisnonno\nDisallow: /no'), [['/no', false]]);
});

test('a refusal closes the site, and nobody else gets asked twice at once', async (t) => {
  let hits = 0, now = 0, most = 0;
  const base = await site(t, async (req, res) => {
    if (req.url === '/robots.txt') { res.statusCode = 404; return res.end(); }
    hits++; now++; most = Math.max(most, now);
    await new Promise((r) => setTimeout(r, 20));
    now--;
    res.statusCode = req.url === '/no' ? 429 : 200;
    res.end('x');
  });
  const w = new Web({ gap: 0, allowPrivate: true });
  await Promise.all([w.open(`${base}/1`), w.open(`${base}/2`), w.open(`${base}/3`)]);
  assert.equal(most, 1);
  await assert.rejects(w.open(`${base}/no`), (e) => e.code === 'refused');
  await assert.rejects(w.open(`${base}/1`), (e) => e.code === 'refused');
  assert.equal(hits, 4);
});

test('a redirect cannot reach a site that is only for people', async (t) => {
  const base = await site(t, (req, res) => { if (req.url === '/robots.txt') return res.end(''); res.writeHead(302, { location: 'https://www.ancestry.com/x' }); res.end(); });
  await assert.rejects(new Web({ gap: 0, allowPrivate: true }).open(`${base}/`), (e) => e.code === 'person');
});

test('a page becomes text with numbered links', () => {
  const p = readable('<title>Nati &amp; morti</title><script>bad()</script><p>Rosa <b>Prova</b></p><a href="/a?x=1&amp;y=2">Atto <i>31</i></a><a href="javascript:x">no</a><td>1</td><td>2</td>', 'https://a.example/b/');
  assert.equal(p.title, 'Nati & morti');
  assert.match(p.text, /Rosa Prova[^]*Atto 31 \[1\][^]*1 \| 2/);
  assert.doesNotMatch(p.text, /bad/);
  assert.deepEqual(p.links, ['https://a.example/a?x=1&y=2']);
});
