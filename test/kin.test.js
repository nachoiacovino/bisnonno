import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relation, relatives } from '../lib/kin.js';

// An invented family. Capital letters are women.
const people = {}, links = [];
const add = (id, ...parents) => { people[id] = { id, ref: id, name: id, sex: id[0] === id[0].toUpperCase() ? 'F' : 'M' }; for (const parent of parents) links.push({ child: id, parent, grade: 'probable' }); };
for (const x of ['old', 'Old', 'nonno', 'Rosa', 'Inlaw', 'Second', 'Stranger', 'otherdad']) add(x);
add('grandpa', 'old', 'Old'); add('Greataunt', 'old', 'Old'); add('dadscousin', 'Greataunt'); add('Secondcousin', 'dadscousin'); add('secondcousinson', 'Secondcousin');
add('dad', 'grandpa', 'Rosa'); add('Aunt', 'grandpa', 'Rosa'); add('halfuncle', 'grandpa', 'Second');
add('Mum', 'nonno'); add('me', 'dad', 'Mum'); add('Sister', 'dad', 'Mum'); add('niece', 'Sister'); add('kid', 'me'); add('Grandkid', 'kid');
add('cousin', 'Aunt', 'otherdad'); add('Cousinkid', 'cousin', 'Inlaw');
people.Aunt.life = [{ what: 'MARR', with: 'otherdad' }]; people.otherdad.life = [{ what: 'MARR', with: 'Aunt' }];
links.push({ child: 'old', parent: 'Stranger', grade: 'lead' });
const family = { people, links };
const says = (them, me = 'me') => ['en', 'es', 'ru'].map((l) => relation(family, me, them, l));

test('straight up and down', () => {
  assert.deepEqual(says('Mum'), ['your mother', 'tu madre', 'ваша мать']);
  assert.deepEqual(says('grandpa'), ['your grandfather', 'tu abuelo', 'ваш дедушка']);
  assert.deepEqual(says('Old'), ['your great-grandmother', 'tu bisabuela', 'ваша прабабушка']);
  assert.deepEqual(says('Grandkid'), ['your granddaughter', 'tu nieta', 'ваша внучка']);
  assert.deepEqual(says('me'), ['you', 'vos', 'вы']);
});

test('aunts, cousins and their children', () => {
  assert.deepEqual(says('Sister'), ['your sister', 'tu hermana', 'ваша сестра']);
  assert.deepEqual(says('Aunt'), ['your aunt', 'tu tía', 'ваша тётя']);
  assert.deepEqual(says('niece'), ['your nephew', 'tu sobrino', 'ваш племянник']);
  assert.deepEqual(says('cousin'), ['your cousin', 'tu primo', 'ваш двоюродный брат']);
  assert.deepEqual(says('Cousinkid'), ['daughter of your cousin', 'hija de tu primo', 'дочь вашего двоюродного брата']);
  assert.deepEqual(says('Greataunt'), ['your great-aunt', 'tu tía abuela', 'сестра вашего дедушки']);
  assert.deepEqual(says('dadscousin'), ['cousin of your father', 'primo de tu padre', 'двоюродный брат вашего отца']);
  assert.deepEqual(says('Secondcousin'), ['your second cousin', 'tu prima segunda', 'ваша троюродная сестра']);
  assert.deepEqual(says('secondcousinson'), ['son of your second cousin', 'hijo de tu prima segunda', 'сын вашей троюродной сестры']);
  // The same two people, from the other side.
  assert.equal(relation(family, 'cousin', 'me', 'es'), 'tu primo');
  assert.deepEqual(['pt', 'de'].map((l) => relation(family, 'cousin', 'me', l)), ['seu primo', 'dein Cousin']);
  assert.deepEqual(['pt', 'de'].map((l) => relation(family, 'me', 'otherdad', l)), ['marido da sua tia', 'Ehemann deiner Tante']);
  assert.deepEqual(['pt', 'de'].map((l) => relation(family, 'me', 'me', l)), ['você', 'du']);
  assert.equal(relation(family, 'Cousinkid', 'grandpa', 'es'), 'tu bisabuelo');
});

test('people who married in, and people nothing joins', () => {
  assert.equal(relation(family, 'me', 'otherdad', 'es'), 'marido de tu tía');
  assert.equal(relation(family, 'me', 'Inlaw', 'en'), 'partner of your cousin');
  assert.equal(relation(family, 'me', 'otherdad', 'ru'), 'муж вашей тёти');
  assert.equal(relation(family, 'dad', 'Mum', 'es'), 'tu pareja');
  assert.equal(relation(family, 'me', 'Stranger'), null, 'a lead is not a relative');
});

test('without knowing who is looking, only what stands on its own', () => {
  const bare = (them, lang) => relation(family, 'me', them, lang, { bare: true });
  assert.deepEqual([bare('grandpa', 'es'), bare('Aunt', 'en'), bare('Mum', 'ru')], ['abuelo', 'aunt', 'мать']);
  assert.deepEqual([bare('me'), bare('dadscousin')], [null, null]);
});

test('relatives are grouped by the ancestors they share, nearest first', () => {
  const g = relatives(family, 'me');
  assert.deepEqual(g.map((x) => x.up), [...g.map((x) => x.up)].sort());
  assert.deepEqual(g[0].people.map((p) => p.id), ['Sister', 'niece']);
  const all = g.flatMap((x) => x.people.map((p) => p.id));
  assert.equal(new Set(all).size, all.length);
  for (const x of ['me', 'dad', 'old', 'kid', 'Stranger', 'Inlaw']) assert.ok(!all.includes(x), x);
});

test('when nobody says if it is a man or a woman, we don\'t guess', () => {
  const f = { people: Object.fromEntries(['nonna', 'mum', 'x', 'me', 'y'].map((id) => [id, { id, name: id }])), links: [['mum', 'nonna'], ['x', 'nonna'], ['me', 'mum'], ['y', 'x']].map(([child, parent]) => ({ child, parent, grade: 'probable' })) };
  assert.deepEqual([relation(f, 'me', 'x', 'es'), relation(f, 'me', 'y', 'es'), relation(f, 'me', 'x', 'pt')], ['tu tío o tía', 'tu primo o prima', 'seu tio ou tia']);
});
