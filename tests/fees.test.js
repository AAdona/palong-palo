const test = require('node:test');
const assert = require('node:assert/strict');
const Fees = require('../js/fees.js');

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
  assert.equal(r.maxShuttles, Math.floor((4800 - 3040) / 116)); /* 15 */
});

test('bad input falls back to defaults and no players does not divide by zero', () => {
  const c = Fees.clean({ court: 'abc', price: -5, used: 2.9, ext: 'x' });
  assert.equal(c.court, 190);
  assert.equal(c.price, 116);
  assert.equal(c.used, 2);
  assert.equal(c.ext, 0);
  assert.equal(Fees.compute({}, 0, 2).breakEven, 0);
});
