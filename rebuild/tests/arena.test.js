import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import { glance, elapsed, clockText, waitingOnYou, freshMatches } from '../src/model.js';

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
