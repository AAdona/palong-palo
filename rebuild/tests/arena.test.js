import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import { glance, elapsed, clockText, waitingOnYou, freshMatches, toReveal, tapIsEcho } from '../src/model.js';

const names = (n) => Array.from({ length: n }, (_, i) => 'P' + (i + 1));
const session = (players, courts) =>
  E.newSession({ courts, labels: ['1', '2', '3', '4', '5'] }, names(players));

test('glance counts every active player exactly once', () => {
  for (const [players, courts] of [[8, 2], [23, 4], [30, 5], [5, 2]]) {
    const S = session(players, courts);
    E.startMatch(S, E.pendingOn(S, 1).id);
    const g = glance(S);
    assert.equal(g.playing + g.upNext + g.resting, S.active.length, players + ' players');
    assert.equal(g.playing, 4);
    assert.equal(g.away, 0);
  }
});
test('glance shows players marked out as away, not resting', () => {
  const S = session(10, 2);
  const out = E.freePlayers(S)[0];
  E.playerOut(S, out);
  const g = glance(S);
  assert.equal(g.away, 1);
  assert.equal(g.playing + g.upNext + g.resting, 9);
});
test('elapsed time follows the saved start time and never goes negative', () => {
  const m = { started: true, startedAt: 1_000_000 };
  assert.equal(elapsed(m, 1_000_000 + 65_400), 65);
  assert.equal(elapsed(m, 999_000), 0);
  assert.equal(elapsed({ started: false }, 5), 0);
  assert.equal(clockText(65), '1:05');
  assert.equal(clockText(0), '0:00');
  assert.equal(clockText(3725), '1:02:05');
});
test('courts waiting on the organizer are the open courts with an unstarted match', () => {
  const S = session(30, 5);
  assert.deepEqual(waitingOnYou(S), [1, 2, 3, 4, 5]);
  E.startMatch(S, E.pendingOn(S, 2).id);
  E.setCourtOpen(S, 4, false);
  assert.deepEqual(waitingOnYou(S), [1, 3, 5]);
});
test('fresh matches are new unstarted matches, never ones already shown', () => {
  const a = session(12, 2);
  assert.equal(freshMatches(null, a).length, 0, 'nothing to reveal on first load');
  const b = structuredClone(a);
  const m = E.pendingOn(b, 1);
  E.startMatch(b, m.id);
  E.setResult(b, m.id, 'a');
  E.fill(b);
  const fresh = freshMatches(a, b);
  assert.equal(fresh.length, 1);
  assert.equal(fresh[0].c, 1);
  assert.notEqual(fresh[0].id, m.id);
  assert.equal(freshMatches(b, b).length, 0);
});
test('a shuffle reveals the remade matches but a started game is not re-revealed', () => {
  const a = session(12, 2);
  E.startMatch(a, E.pendingOn(a, 1).id);
  const b = structuredClone(a);
  E.reroll(b, 'random');
  const fresh = freshMatches(a, b);
  assert.ok(fresh.every((m) => !m.started));
  assert.ok(fresh.every((m) => m.c === 2));
});

/* Scenario simulation: courts finish in random order, players leave, return and arrive late.
   After every step the dashboard helpers must agree with the engine. */
function rng(seed) {
  let a = seed;
  return () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
}
for (const [players, courts] of [[8, 2], [23, 4], [30, 5]]) {
  test('dashboard stays consistent over a long session: ' + players + ' players, ' + courts + ' courts', () => {
    const r = rng(players * 31 + courts);
    let S = session(players, courts);
    let late = 0;
    for (let step = 0; step < 400; step++) {
      const before = structuredClone(S);
      const open = S.matches.filter((m) => !m.done);
      const roll = r();
      if (roll < 0.45 && open.length) {
        const m = open[Math.floor(r() * open.length)];
        if (!m.started) E.startMatch(S, m.id);
        else {
          E.setResult(S, m.id, r() < 0.5 ? 'a' : 'b');
          E.fill(S);
        }
      } else if (roll < 0.55 && S.active.length > 5) {
        E.playerOut(S, S.active[Math.floor(r() * S.active.length)]);
      } else if (roll < 0.65 && S.left?.length) {
        E.playerIn(S, S.left[0]);
      } else if (roll < 0.68) {
        E.playerIn(S, 'Late' + ++late);
      } else if (roll < 0.72 && open.some((m) => !m.started)) {
        E.reroll(S, r() < 0.5 ? 'random' : 'partners');
      }
      const g = glance(S);
      assert.equal(g.playing + g.upNext + g.resting, S.active.length + countBusyAway(S), 'step ' + step);
      assert.equal(g.away, (S.left || []).length);
      const busy = S.matches.filter((m) => !m.done).flatMap((m) => [...m.a, ...m.b]);
      assert.equal(new Set(busy).size, busy.length, 'nobody double booked at step ' + step);
      for (const m of freshMatches(before, S)) {
        assert.ok(!m.started && !m.done, 'only unstarted matches are revealed');
        assert.ok(!before.matches.some((x) => x.id === m.id), 'never re-reveal a match');
      }
      for (const slot of waitingOnYou(S)) assert.ok(!E.pendingOn(S, slot).started);
    }
  });
}
/* A player marked out mid-game stays on court until it ends, so they are both away and playing. */
function countBusyAway(S) {
  const left = new Set(S.left || []);
  return S.matches.filter((m) => !m.done).flatMap((m) => [...m.a, ...m.b]).filter((n) => left.has(n)).length;
}

test('a new session reveals all its matches; resuming the same session reveals nothing old', () => {
  const S = session(12, 2);
  const setup = { view: 'setup', S: null };
  const live = { view: 'schedule', S };
  assert.equal(toReveal(setup, live).length, 2, 'session start shows every court');
  const back = { view: 'setup', S };
  assert.equal(toReveal(back, live).length, 0, 'resume shows nothing already made');
  const other = { view: 'schedule', S: session(12, 2) };
  assert.equal(toReveal(live, other).length, 2, 'a different session counts as new');
  assert.equal(toReveal(live, { view: 'setup', S }).length, 0, 'never on the setup screen');
  const done = structuredClone(S);
  E.finishSession(done);
  assert.equal(toReveal(live, { view: 'schedule', S: done }).length, 0, 'never on the podium');
});
test('only the second tap of a quick double tap is ignored', () => {
  const t = 1_000_000;
  assert.equal(tapIsEcho({ startedAt: t - 200 }, t), true);
  assert.equal(tapIsEcho({ startedAt: t - 900 }, t), false);
  assert.equal(tapIsEcho({}, t), false, 'old sessions without a start time still work');
  assert.equal(tapIsEcho({ startedAt: t + 60_000 }, t), false, 'a clock moved backwards still works');
});
