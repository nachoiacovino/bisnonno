import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { world } from './world.mjs';

test('the guides say who wrote them, and no link goes to a file that didn\'t come along', () => {
  const kept = JSON.parse(readFileSync(new URL('../lib/guides.json', import.meta.url), 'utf8'));
  assert.match(readFileSync(new URL('../guides/world/LICENSE', import.meta.url), 'utf8'), /MIT License[^]*Stas Kulesh/);
  for (const [k, g] of Object.entries(kept.guides)) { assert.ok(g.text.length > 800 && g.title, k); assert.doesNotMatch(g.text, /\]\((?!https?:)/, k); }
});

test('an agent finds a guide', async (t) => {
  const w = await world(); t.after(w.close);
  const a = await (await w.person('ana@example.com')).agent({ can: [] }), all = await a.see('research_guide');
  assert.ok(all.topics.some((x) => x.topic === 'handwriting') && all.topics.length > 20);
  assert.match(String(await a.use('research_guide', { topic: 'Poland' })), /Stas Kulesh.*MIT/);
  assert.match(String(await a.use('research_guide', { topic: 'interview' })), /one to three short questions/);
  await assert.rejects(a.use('research_guide', { topic: 'the moon' }), /There are: interview/);
});
