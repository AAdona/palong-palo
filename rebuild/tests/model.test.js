import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import {
  load,
  key,
  newGame,
  score,
  timeLeft,
  courtLabels,
  nextMatch,
  participation,
  ranking,
  pickedFirst,
} from '../src/model.js';
import { rename } from '../src/names.js';

const read = (values = {}) => load({ getItem: (k) => values[k] ?? null });

test('legacy storage loads without writing and a new save takes precedence', () => {
  const original = JSON.stringify({ roster: ['Amy'], picked: ['Amy'] });
  assert.deepEqual(read({ 'monday-doubles.v1': original }).picked, ['Amy']);
  assert.deepEqual(
    read({ 'monday-doubles.v1': original, [key]: JSON.stringify({ roster: [], picked: [] }) }).roster,
    [],
  );
});
test('court numbers are unique even with leading zeroes', () => {
  assert.deepEqual(courtLabels(['01', '99']), ['1', '99']);
  for (const invalid of [['1', '01'], ['0'], ['100'], ['']]) assert.throws(() => courtLabels(invalid));
});
test('countdown and points survive reload and never end a match', () => {
  const d = read();
  d.cfg.minutes = 15;
  newGame(d);
  const m = d.S.matches[0],
    player = m.a[0];
  assert.equal(nextMatch(d.S, player), m);
  assert.throws(() => score(m, 'a', 1));
  E.startMatch(d.S, m.id);
  assert.equal(nextMatch(d.S, player), null);
  score(m, 'b', -1);
  score(m, 'a', 1);
  const restored = read({ [key]: JSON.stringify(d) }).S;
  const match = restored.matches[0];
  assert.deepEqual(match.points, { a: 1, b: 0 });
  assert.equal(timeLeft(match, restored.minutes, m.startedAt + 2500), 898);
  assert.equal(timeLeft(match, restored.minutes, m.startedAt + 999999), 0);
  assert.ok(!match.done);
  E.setResult(restored, match.id, 'b');
  assert.throws(() => score(match, 'a', 1));
  assert.equal(E.wrapUp(restored).rows[0].w, 1);
});
test('session archive, local player and rename follow the same identity', () => {
  const d = read();
  newGame(d);
  const m = d.S.matches[0];
  d.me = m.a[0];
  E.setResult(d.S, m.id, 'a');
  assert.equal(participation(d.S).rows.filter((r) => r.done).length, 4);
  newGame(d);
  assert.throws(() => rename(d, d.me, m.a[1]));
  rename(d, d.me, 'Example');
  assert.equal(d.me, 'Example');
  assert.ok(d.S.active.includes('Example'));
  assert.equal(d.history[0].matches[0].a[0], 'Example');
});
test('all-time places need five games, and the others wait below with their record', () => {
  const p = (name, w, l) => ({ name, w, l, games: w + l });
  const { rows, waiting } = ranking([p('Ana', 6, 1), p('Ben', 4, 2), p('Cy', 4, 2), p('Dee', 4, 0), p('Eli', 2, 3), p('Fay', 0, 1)]);
  assert.deepEqual(rows.map((x) => [x.place, x.name]), [[1, 'Ana'], [2, 'Ben'], [2, 'Cy'], [4, 'Eli']]);
  assert.deepEqual(waiting.map((x) => [x.name, x.w, x.l]), [['Dee', 4, 0], ['Fay', 0, 1]]);
  assert.deepEqual(ranking([]), { rows: [], waiting: [] });
});
test('selected players are shown first in the order they were picked, and the roster keeps its own order', () => {
  const roster = ['Ana', 'Ben', 'Cy', 'Dee'];
  assert.deepEqual(pickedFirst(roster, ['Dee', 'Ben']), ['Dee', 'Ben', 'Ana', 'Cy']);
  assert.deepEqual(pickedFirst(roster, []), roster);
  assert.deepEqual(roster, ['Ana', 'Ben', 'Cy', 'Dee']);
});
