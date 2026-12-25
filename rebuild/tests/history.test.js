import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import A from '../js/history.js';

const NAMES = ['Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal'];
const cfg = { courts: 2, labels: ['5', '6'] };
const played = () => {
  const S = E.newSession(cfg, NAMES);
  for (let i = 0; i < 4; i++) {
    const m = S.matches.filter((x) => !x.done)[0];
    E.setResult(S, m.id, i % 2 ? 'b' : 'a');
    E.fill(S);
  }
  return S;
};
const rec = (id, w = 'a', extra = []) => ({
  id,
  created: 1,
  matches: [{ r: 0, c: 1, a: ['Ana', 'Ben'], b: ['Cy', 'Dee'], w }].concat(extra),
});

test('only matches with a logged winner are saved, and the id stays the same', () => {
  const S = played();
  const a = A.compactSession(S),
    b = A.compactSession(S);
  assert.equal(a.matches.length, 4);
  assert.equal(a.id, S.id);
  assert.equal(b.id, a.id);
  assert.deepEqual(
    [...new Set(a.matches.map((m) => m.c))].sort(),
    [5, 6],
    'court numbers are saved as painted on the court',
  );
  assert.deepEqual(
    a.matches.map((m) => m.r),
    [0, 1, 2, 3],
    'matches are kept in the order they finished',
  );
  const fresh = E.newSession(cfg, NAMES);
  assert.equal(A.compactSession(fresh), null, 'a session with no results is not saved');
});

test('an old session without an id gets one', () => {
  const S = played();
  delete S.id;
  delete S.created;
  const r = A.compactSession(S);
  assert.ok(r.id && S.id === r.id && S.created);
});

test('merging the same sessions twice adds nothing', () => {
  const list = [rec('old1'), A.compactSession(played())];
  const first = A.mergeSessions([], list);
  assert.equal(first.added, 2);
  const second = A.mergeSessions(first.list, list);
  assert.deepEqual([second.added, second.skipped, second.list.length], [0, 2, 2]);
});

test('a later save of the same session replaces the earlier one', () => {
  const early = rec('s1');
  const later = rec('s1', 'a', [{ r: 1, c: 1, a: ['Ana', 'Cy'], b: ['Ben', 'Dee'], w: 'b' }]);
  const m = A.mergeSessions([early], [later]);
  assert.equal(m.updated, 1);
  assert.equal(m.list[0].matches.length, 2);
  const back = A.mergeSessions(m.list, [early]);
  assert.equal(back.skipped, 1);
  assert.equal(back.list[0].matches.length, 2);
});

test('the session in progress is counted once, even if an older copy is saved', () => {
  const S = played();
  const copy = A.compactSession(S);
  const list = A.allSessions([copy], S);
  assert.equal(list.length, 1);
});

test('unusable records are dropped, good ones are kept', () => {
  const good = rec('g1');
  const dupPlayers = { id: 'bad1', created: 1, matches: [{ a: ['Ana', 'Ana'], b: ['Cy', 'Dee'], w: 'a' }] };
  const noWinner = { id: 'bad2', created: 1, matches: [{ a: ['Ana', 'Ben'], b: ['Cy', 'Dee'], w: 'x' }] };
  assert.deepEqual(A.cleanList([good, dupPlayers, noWinner, null, 'x']), [good]);
  assert.deepEqual(A.cleanList('not a list'), []);
});

test('odd names cannot break the stats', () => {
  const r = { id: 'x', created: 1, matches: [{ a: ['__proto__', 'constructor'], b: ['toString', 'Dee'], w: 'a' }] };
  const clean = A.validateRecord(r);
  const st = A.computeStats([clean]);
  assert.equal(st.players.length, 4);
  assert.equal(st.players.find((p) => p.name === '__proto__').w, 1);
});

test('stats count wins, losses, sessions and the best duo', () => {
  const r1 = rec('a1', 'a');
  const r2 = rec('a2', 'a');
  const r3 = rec('a3', 'b');
  const st = A.computeStats([r1, r2, r3]);
  const ana = st.players.find((p) => p.name === 'Ana');
  assert.deepEqual([ana.w, ana.l, ana.games, ana.sessions, ana.pct], [2, 1, 3, 3, 67]);
  assert.equal(st.sessions, 3);
  assert.equal(st.matches, 3);
  assert.deepEqual(st.bestDuo.names, ['Ana', 'Ben']);
  assert.equal(st.bestDuo.w, 2);
  assert.equal(A.computeStats([r1, r2]).bestDuo, null, 'needs 3 games together');
});

test('renaming changes saved results and blocks a clash inside one match', () => {
  const list = [rec('r1')];
  assert.equal(A.renameConflict(list, 'Ana', 'Ben'), true);
  assert.equal(A.renameConflict(list, 'Ana', 'Zed'), false);
  A.renameInRecords(list, 'Ana', 'Zed');
  assert.deepEqual(list[0].matches[0].a, ['Zed', 'Ben']);
});
