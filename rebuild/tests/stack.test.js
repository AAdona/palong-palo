import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import { push, pop, popTo, cut } from '../src/stack.js';
import { load, newGame, screenOf, sheetExists, sheetStands } from '../src/model.js';

const types = (stack) => stack.map((s) => s.type);
const open = (...sheets) => sheets.reduce((stack, s) => push(stack, typeof s === 'string' ? { type: s } : s), []);
const session = () => {
  const d = load({ getItem: () => null });
  newGame(d);
  return d;
};
const later = (d, change) => {
  const next = structuredClone(d);
  change(next);
  return next;
};

test('going back returns to the sheet underneath, where it was left', () => {
  const roster = open('roster');
  const both = push(roster, { type: 'rename', name: 'Adi' }, { scroll: 420, focus: 'pencil' });
  assert.deepEqual(types(both), ['roster', 'rename']);
  assert.deepEqual(both[0].place, { scroll: 420, focus: 'pencil' });
  assert.deepEqual(types(pop(both)), ['roster']);
  assert.equal(pop(both)[0].uid, roster[0].uid, 'the same sheet, not a new one');
  assert.deepEqual(pop(roster), [], 'the last one gives way to the page');
});
test('the same kind of sheet can be open twice without being mixed up', () => {
  const [a, b] = open('court', 'court');
  assert.notEqual(a.uid, b.uid);
});
test('several steps can end at the sheet they started from', () => {
  const stack = open('players', 'roster', 'rename', 'combine');
  assert.deepEqual(types(popTo(stack, 'roster')), ['players', 'roster']);
  assert.equal(popTo(stack, 'settings'), stack, 'nothing closes when that sheet is not open');
});
test('a sheet that no longer makes sense closes, with everything opened from it', () => {
  const stack = open('players', 'court', 'result');
  assert.deepEqual(types(cut(stack, (s) => s.type !== 'court')), ['players']);
  assert.equal(cut(stack, () => true), stack);
});
test('a change of screen is starting, finishing, resuming or leaving a session', () => {
  const d = session();
  const same = [(x) => E.startMatch(x.S, x.S.matches[0].id), (x) => (x.sound = false), (x) => E.setCourtOpen(x.S, 2, false)];
  for (const change of same) assert.equal(screenOf(later(d, change)), screenOf(d));
  const other = [(x) => E.finishSession(x.S), (x) => (x.view = 'setup'), (x) => newGame(x), (x) => Object.assign(x, { S: null, view: 'setup' })];
  for (const change of other) assert.notEqual(screenOf(later(d, change)), screenOf(d));
});
test('a sheet is dropped when its match, court, player or session is gone', () => {
  const d = session();
  const m = d.S.matches[0],
    [name] = m.a;
  const about = {
    match: [{ type: 'result', id: m.id }, { type: 'fix', id: m.id, name }],
    court: [{ type: 'court', slot: 2 }],
    player: [{ type: 'details', name }, { type: 'swap', name, id: m.id }],
    session: ['players', 'courts', 'stats', 'standings', 'shuffle'].map((type) => ({ type })),
    roster: [{ type: 'rename', name: 'Adi' }, { type: 'confirm', name: 'Adi' }],
  };
  const all = Object.values(about).flat();
  const left = (change) => {
    const next = later(d, change);
    return all.filter((s) => !sheetExists(s, next));
  };
  assert.deepEqual(left(() => {}), []);
  assert.deepEqual(left((x) => (x.S.matches = x.S.matches.filter((y) => y.id !== m.id))), [...about.match, about.player[1]]);
  assert.deepEqual(left((x) => (x.S.courts.length = 1)), about.court);
  assert.deepEqual(left((x) => (x.roster = x.roster.filter((n) => n !== 'Adi'))), about.roster);
  assert.deepEqual(
    left((x) => Object.assign(x, { S: null, view: 'setup' })),
    all.filter((s) => !about.roster.includes(s)),
  );
  const none = { ...d, S: null, roster: [] };
  for (const type of ['settings', 'history', 'roster', 'paste', 'add', 'session', 'account', 'confirm'])
    assert.ok(sheetExists({ type }, none), type);
});
test('a tap on this phone keeps the sheet of a match it changed, a change from another phone closes it', () => {
  const d = session();
  const m = d.S.matches[0];
  E.startMatch(d.S, m.id);
  const sheet = { type: 'result', id: m.id };
  const corrected = later(d, (x) => E.replacePlayed(x.S, m.id, m.a[0], E.freePlayers(x.S)[0]));
  assert.ok(sheetExists(sheet, corrected));
  assert.ok(!sheetStands(sheet, d, corrected));
  assert.ok(sheetStands(sheet, d, structuredClone(d)));
});
