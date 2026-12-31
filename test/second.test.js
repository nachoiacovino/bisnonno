// The second reading: what counts as the same name, and what happens when two readers disagree.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compare, sameName } from '../lib/second.js';
import { Tree } from '../lib/tree.js';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const rosa = { name: 'Rosa Prova', birth: { date: '1881-03-12' } }, antonio = { name: 'Antonio Prova', sex: 'M' };
const birth = (p, date = '1881-03-12') => [{ type: 'birth', date, people: [{ name: 'Rosa Prova', part: 'child', ...p }] }];

test('the same name in old handwriting, and different ones', () => {
  for (const [a, b, usual] of [['Rosa Prova', 'Prova Rosa'], ['Rosa Prova', 'Rosa Maria Prova'], ['Antonio Prova', 'Antonio'], ['Antonio Prova', 'Antonius Prova'], ['Vincenzo di Prova', 'Vincenzio Prova'], ['María Pérez', 'Maria Perez'], ['Giuseppe Prova', 'Josephus Prova', 'Giuseppe Prova'], ['Antonio Prova', 'Ant[?] Prova'], ['Antonio Prova', '[?Antonio] Prova']]) assert.equal(sameName(a, b, usual), true, `${a} / ${b}`);
  for (const [a, b] of [['Antonio Prova', 'Giuseppe Prova'], ['Antonio Prova', 'Domenico'], ['Maria Prova', 'Maria Bianchi']]) assert.equal(sameName(a, b), false, `${a} / ${b}`);
  for (const b of ['[?]', '[?Kampen]', '[Miller|Muller]', '[illegible]', '', undefined]) assert.equal(sameName('Antonio Prova', b), null);
});

test('one page against what we claim', () => {
  const r = (entries, parent = antonio) => compare(rosa, parent, entries).result;
  assert.equal(r(birth({ father: 'Antonio' })), 'agrees');
  assert.equal(r(birth({ father: 'Giuseppe Prova' })), 'differs');
  assert.deepEqual(compare(rosa, antonio, birth({ father: 'Giuseppe Prova' })).saw, { name: 'Rosa Prova', side: 'father', parent: 'Giuseppe Prova', date: '1881-03-12' });
  assert.equal(r(birth({ father: '[?]' })), 'unclear');
  assert.equal(r(birth({ mother: 'Carmela Finta' })), 'unclear');
  assert.equal(r([]), 'unclear');
  // Same names six years earlier: a sister who died, or a cousin.
  assert.equal(r(birth({ father: 'Antonio Prova' }, '1875')), 'unclear');
  // Another Rosa on the same page is no reason to doubt ours.
  assert.equal(r([...birth({ father: 'Giuseppe Prova' }), ...birth({ father: 'Antonio Prova' })]), 'agrees');
  assert.equal(r(birth({ father: 'Giuseppe Finto', mother: 'Carmela Finta' }), { name: 'Carmela Finta', sex: 'F' }), 'agrees');
  // Without knowing if the parent is a man or a woman, one name that doesn't match is not a disagreement.
  assert.equal(r(birth({ father: 'Giuseppe Prova' }), { name: 'Carmela Finta' }), 'unclear');
});

test('a disagreement takes the link out of the tree, and only a person can put it back', () => {
  const f = new Tree(), c = f.savePerson(rosa).id, p = f.savePerson(antonio).id, page = f.addPage(PNG);
  const sources = [f.addSource({ kind: 'record', title: 'Birth', says: 'Rosa figlia di Antonio', page }).id], save = () => f.saveLink({ child: c, parent: p, grade: 'probable', why: 'the act', sources });
  save();
  f.addReading(page, birth({ father: 'Giuseppe Prova' }));
  assert.equal(f.second(c, p).result, 'differs');
  assert.equal(f.link(c, p).grade, 'lead');
  // Saving it again doesn't help: the page still says the same.
  save(); f.second(c, p);
  assert.equal(f.link(c, p).grade, 'lead');
  f.check(c, p, true);
  assert.equal(f.link(c, p).grade, 'proven');
  f.second(c, p);
  assert.equal(f.link(c, p).grade, 'proven');
  f.check(c, p, false);
  assert.equal(f.link(c, p).grade, 'lead');
  assert.doesNotMatch(JSON.stringify(f.brief()), /"readings"/);
});

test('a lead can\'t be proven next to two parents', () => {
  const f = new Tree(), c = f.savePerson(rosa).id, a = f.savePerson(antonio).id, b = f.savePerson({ name: 'Bruno Finto', sex: 'M' }).id;
  const sources = [f.addSource({ kind: 'record', title: 'Birth', says: 'x', page: f.addPage(PNG) }).id];
  f.saveLink({ child: c, parent: a, grade: 'probable', why: 'w', sources });
  f.saveLink({ child: c, parent: b, grade: 'lead', why: 'w', sources });
  assert.throws(() => f.check(c, b, true), /already there/);
});

test('photos', () => {
  const f = new Tree(), p = f.savePerson(antonio).id, page = f.addPage(PNG);
  f.setPhoto(p, page);
  assert.equal(f.savePerson({ id: p, notes: 'x' }).photo, page);
  assert.doesNotMatch(JSON.stringify(f.brief().people), /g\d+\.png/);
  assert.throws(() => f.setPhoto(p, 'g99.png'), /not a picture/);
  f.setPhoto(p, null);
  assert.equal(f.person(p).photo, undefined);
});
