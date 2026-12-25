import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import * as Fees from '../js/fees.js';
import { load, key, newGame, whoPays, undoStep, keepUndo, applyUndo } from '../src/model.js';
import { combine } from '../src/names.js';

/* ---------- the sums, as in the original app ---------- */
test('court fee per player, shuttlecocks shared: 16 players, 12 shuttlecocks, 300 each', () => {
  const r = Fees.compute({ court: 190, price: 116, used: 12, ext: 0, charge: 300 }, 16, 2);
  assert.equal(r.courtTotal, 3040);
  assert.equal(r.shuttleTotal, 1392);
  assert.equal(r.costs, 4432);
  assert.equal(r.collected, 4800);
  assert.equal(r.sobra, 368);
  assert.equal(r.breakEven, 277);
});
test('extension is 400 per extended court, capped by the number of courts', () => {
  const one = Fees.compute({ court: 190, price: 116, used: 12, ext: 1, extRate: 400, charge: 300 }, 16, 2);
  assert.equal(one.extTotal, 400);
  assert.equal(one.sobra, 368 - 400);
  const capped = Fees.compute({ ext: 2, extRate: 400 }, 16, 1);
  assert.equal(capped.ext, 1);
  assert.equal(capped.extTotal, 400);
});
test('how many shuttlecocks the charge can pay for', () => {
  const r = Fees.compute({ court: 190, price: 116, used: 0, ext: 0, charge: 300 }, 16, 2);
  assert.equal(r.maxShuttles, 15);
  assert.equal(Fees.compute({ court: 400, charge: 300 }, 16, 2).maxShuttles, 0, 'the court alone costs more');
  assert.equal(Fees.compute({ price: 0 }, 16, 2).maxShuttles, null, 'free shuttlecocks never run out');
});
test('bad input falls back to defaults and no players does not divide by zero', () => {
  const c = Fees.clean({ court: 'abc', price: -5, used: 2.9, ext: 'x' });
  assert.equal(c.court, 190);
  assert.equal(c.price, 116);
  assert.equal(c.used, 2);
  assert.equal(c.ext, 0);
  assert.equal(Fees.compute({}, 0, 2).breakEven, 0);
  for (const raw of [null, undefined, 7, 'text', [], { court: null, used: NaN, charge: Infinity, at: 'x', more: 1 }])
    assert.deepEqual(Fees.clean(raw), { ...Fees.DEFAULTS, at: {} });
  const at = { court: 5, price: 'x', used: -1, charge: Infinity, more: 7 };
  assert.deepEqual(Fees.clean({ court: 200, at }).at, { court: 5 }, 'when it was set');
});
test('centavos add up without rounding errors', () => {
  const r = Fees.compute({ court: 0.1, price: 0.2, used: 1, charge: 0.1 }, 3, 1);
  assert.equal(r.costs, 0.5);
  assert.equal(r.sobra, -0.2);
  assert.equal(r.breakEven, 1);
});

/* ---------- what is typed ---------- */
test('amounts are read the way people type them', () => {
  const read = { 300: 300, ' 300 ': 300, '₱300': 300, '₱ 1,200': 1200, '1,200': 1200, '1,200.50': 1200.5, '12,5': 12.5, '12.5': 12.5, '.5': 0.5, '12.': 12, 0.129: 0.13, '10,000': 10000, '': 0 };
  for (const [typed, value] of Object.entries(read)) assert.equal(Fees.amount(typed), value, JSON.stringify(typed));
  for (const typed of ['abc', '-5', '1.2.3', '1,2000', '1,20,0', '3oo', '₱', '1e5', ',', '.'])
    assert.equal(Fees.amount(typed), null, JSON.stringify(typed));
  assert.equal(Fees.amount('99999999999', Fees.LIMITS.court), 100000);
});

/* ---------- who pays ---------- */
const names = Array.from({ length: 12 }, (_, i) => 'P' + (i + 1));
function session(list = names, courts = 2) {
  const d = load({ getItem: () => null });
  Object.assign(d, { roster: [...list, 'Late', 'Extra'], picked: [...list] });
  d.cfg.courts = courts;
  newGame(d);
  return d;
}
const play = (d, slot) => {
  const m = E.pendingOn(d.S, slot);
  E.startMatch(d.S, m.id);
  E.setResult(d.S, m.id, 'a');
  E.fill(d.S);
  return m;
};
test('on the setup screen everyone who is picked pays, whatever session is waiting', () => {
  const d = session();
  Object.assign(d, { view: 'setup', picked: names.slice(0, 7) });
  d.cfg.courts = 1;
  assert.deepEqual(whoPays(d), { players: 7, left: 0, courts: 1 });
  assert.deepEqual(whoPays({ ...d, S: null }), { players: 7, left: 0, courts: 1 });
});
test('someone who played and left still pays, and someone who never came does not', () => {
  const d = session();
  assert.deepEqual(whoPays(d), { players: 12, left: 0, courts: 2 });
  const [gone] = play(d, 1).a;
  E.playerOut(d.S, gone);
  assert.deepEqual(whoPays(d), { players: 12, left: 1, courts: 2 });
  const absent = d.S.active.find((n) => !d.S.matches.some((m) => m.done && [...m.a, ...m.b].includes(n)));
  E.playerOut(d.S, absent);
  assert.deepEqual(whoPays(d), { players: 11, left: 1, courts: 2 });
  E.playerIn(d.S, 'Late');
  assert.equal(whoPays(d).players, 12, 'someone who came late pays');
  E.playerIn(d.S, gone);
  assert.deepEqual(whoPays(d), { players: 12, left: 0, courts: 2 }, 'back again, and counted once');
});
test('finishing the session does not change who pays', () => {
  const d = session();
  play(d, 1);
  const before = whoPays(d);
  E.finishSession(d.S);
  assert.deepEqual(whoPays(d), before);
});
test('two names that turn out to be one person pay once', () => {
  const d = session();
  const m = play(d, 1),
    out = names.find((n) => ![...m.a, ...m.b].includes(n));
  assert.equal(whoPays(d).players, 12);
  combine(d, out, m.a[0]);
  assert.equal(whoPays(d).players, 11);
});

/* ---------- saving ---------- */
const amounts = ({ fees }) => Object.fromEntries(Object.keys(Fees.DEFAULTS).map((k) => [k, fees[k]]));
const stored = (values) => ({ getItem: (k) => (k in values ? values[k] : null) });
const saved = (d) => stored({ [key]: JSON.stringify(d) });
test('fees are read from the saved data, and start with the standard prices', () => {
  const mine = { court: 200, price: 120, used: 4, ext: 1, extRate: 450, charge: 320 },
    d = load({ getItem: () => null });
  assert.deepEqual(amounts(d), Fees.DEFAULTS);
  for (const [k, v] of Object.entries(mine)) Fees.set(d.fees, k, v);
  assert.deepEqual(amounts(load(saved(d))), mine);
  assert.deepEqual(load(saved(d)).fees, d.fees, 'with when it was set');
});
test('prices from the original app come along, but not what was used then', () => {
  const old = { court: 200, price: 120, used: 4, ext: 1, extRate: 450, charge: 320 },
    prices = { ...old, used: 0, ext: 0 },
    left = { 'monday-doubles.v1': JSON.stringify({ fee: old }) },
    { fees: _, ...before } = load({ getItem: () => null });
  assert.deepEqual(amounts(load(stored(left))), prices, 'the first start after the original app');
  assert.deepEqual(amounts(load(saved({ ...before, fee: old }))), prices, 'taken along by this app before it had fees');
  assert.deepEqual(amounts(load(stored({ ...left, [key]: JSON.stringify(before) }))), prices, 'only in the data of the original');
  assert.deepEqual(amounts(load(saved(before))), Fees.DEFAULTS, 'nowhere');
  const set = { ...before, fee: old, fees: Fees.DEFAULTS };
  assert.deepEqual(amounts(load(stored({ ...left, [key]: JSON.stringify(set) }))), Fees.DEFAULTS, 'what is set here goes first');
});
test('damaged fees never stop the app from opening', () => {
  const d = load({ getItem: () => null }),
    { fees: _, ...before } = d;
  for (const bad of [null, 5, 'x', [], { court: {}, used: -3 }]) {
    assert.deepEqual(amounts(load(saved({ ...d, fees: bad }))), Fees.DEFAULTS);
    assert.deepEqual(amounts(load(saved({ ...before, fee: bad }))), Fees.DEFAULTS);
  }
  for (const old of ['{broken', 'null', '7', '[]', '{"fee":"x"}'])
    assert.deepEqual(amounts(load(stored({ 'monday-doubles.v1': old, [key]: JSON.stringify(before) }))), Fees.DEFAULTS, old);
});
test('a new session starts with nothing used, at the same prices', () => {
  const d = session();
  for (const [k, v] of Object.entries({ court: 200, price: 120, used: 9, ext: 1, extRate: 450, charge: 320 }))
    Fees.set(d.fees, k, v);
  play(d, 1);
  E.finishSession(d.S);
  d.view = 'setup';
  assert.equal(d.fees.used, 9, 'the last session can still be looked at');
  newGame(d);
  assert.deepEqual(amounts(d), { court: 200, price: 120, used: 0, ext: 0, extRate: 450, charge: 320 });
});
test('counting a shuttlecock leaves the undo of the last game alone', () => {
  const before = session(),
    after = structuredClone(before);
  E.startMatch(after.S, E.pendingOn(after.S, 1).id);
  const step = undoStep(before, after, 'Court 1 started'),
    counted = structuredClone(after);
  Fees.set(counted.fees, 'used', 1);
  assert.equal(keepUndo(step, after, counted), step);
  const back = applyUndo(counted, step);
  assert.deepEqual([back.S, back.fees.used], [before.S, 1]);
});
