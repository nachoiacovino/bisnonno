// What a chat shows when somebody sends a family's link.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { treeCard } from '../lib/cards.ts';
import { ORDER } from '../lib/langs.js';

test('a family\'s link has its own card in each language', () => {
  const seen = new Set();
  for (const lang of ORDER) {
    const { title, description, images } = treeCard(lang), png = readFileSync(new URL(`../public${images.url}`, import.meta.url));
    assert.ok(title.length <= 60 && description.length <= 125, `${lang} is too long for a chat`);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [images.width, images.height], lang);
    // WhatsApp leaves out a picture that is too heavy.
    assert.ok(png.length < 300_000, lang);
    // Whoever gets a link has no use for the name of a file format.
    assert.doesNotMatch(title + description, /GEDCOM/i);
    for (const x of [title, description, images.url, images.alt]) { assert.ok(!seen.has(x), `${lang} repeats ${x}`); seen.add(x); }
  }
});
