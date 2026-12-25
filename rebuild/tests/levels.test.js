import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import Archive from '../js/history.js';
import { load, key, newGame, setLevel, dropLevel, undoStep, applyUndo } from '../src/model.js';
import { rename } from '../src/names.js';

const read = (saved) => load({ getItem: (k) => (k === key && saved ? JSON.stringify(saved) : null) });
const RANK = { newbie: 1, beginner: 2, intermediate: 3 };
const KINDS = Object.keys(RANK);
/* The engine seeds itself from Math.random, so a fixed sequence makes a run repeatable. */
function seeded(seed, run) {
  const real = Math.random;
  let a = seed;
  Math.random = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
  try {
    return run(Math.random);
  } finally {
    Math.random = real;
  }
}
const avg = (list) => list.reduce((x, y) => x + y, 0) / list.length;

/* A full evening: courts finish in random order until every court has turned over many times. */
function evening({ players, courts, match, mode, levels, games }) {
  const names = Array.from({ length: players }, (_, i) => 'P' + (i + 1));
  const lv = levels ?? Object.fromEntries(names.map((n, i) => [n, KINDS[i % 3]]));
  const S = E.newSession({ courts, labels: ['1', '2', '3', '4', '5'], match }, names, lv);
  if (mode) E.reroll(S, mode);
  for (let i = 0; i < games; i++) {
    const open = S.matches.filter((m) => !m.done);
    assert.equal(open.length, Math.min(courts, Math.floor(players / 4)), 'no court is left empty');
    const busy = open.flatMap((m) => [...m.a, ...m.b]);
    assert.equal(new Set(busy).size, busy.length, 'nobody is double booked');
    const m = open[Math.floor(Math.random() * open.length)];
    E.setResult(S, m.id, 'a');
    E.fill(S);
  }
  const r = (n) => RANK[lv[n]];
  const count = Object.fromEntries(names.map((n) => [n, 0]));
  S.matches.forEach((m) => [...m.a, ...m.b].forEach((n) => count[n]++));
  const played = Object.values(count);
  return {
    S,
    teamGap: avg(S.matches.map((m) => Math.abs(r(m.a[0]) + r(m.a[1]) - r(m.b[0]) - r(m.b[1])))),
    spread: avg(
      S.matches.map((m) => {
        const all = [...m.a, ...m.b].map(r);
        return Math.max(...all) - Math.min(...all);
      }),
    ),
    unfair: Math.max(...played) - Math.min(...played),
  };
}
const many = (options, seeds = 4) => {
  const runs = Array.from({ length: seeds }, (_, i) => seeded(101 + i * 977, () => evening(options)));
  return {
    teamGap: avg(runs.map((x) => x.teamGap)),
    spread: avg(runs.map((x) => x.spread)),
    unfair: Math.max(...runs.map((x) => x.unfair)),
  };
};

for (const [players, courts, games] of [[8, 2, 40], [23, 4, 90], [30, 5, 110]]) {
  test('levels shape matches without costing anyone games: ' + players + ' players, ' + courts + ' courts', () => {
    const off = many({ players, courts, games, match: 'off' });
    const even = many({ players, courts, games, match: 'even' });
    const similar = many({ players, courts, games, match: 'similar' });
    assert.ok(even.teamGap < off.teamGap, 'even teams: ' + even.teamGap + ' vs ' + off.teamGap);
    assert.ok(similar.spread < off.spread, 'similar levels: ' + similar.spread + ' vs ' + off.spread);
    assert.ok(even.unfair <= off.unfair + 1, 'even, games gap ' + even.unfair + ' vs ' + off.unfair);
    assert.ok(similar.unfair <= off.unfair + 1, 'similar, games gap ' + similar.unfair + ' vs ' + off.unfair);
  });
}
test('one player of a different level still plays as much as everyone else', () => {
  const levels = Object.fromEntries(Array.from({ length: 13 }, (_, i) => ['P' + (i + 1), i ? 'intermediate' : 'newbie']));
  for (const match of ['even', 'similar']) {
    const off = many({ players: 13, courts: 2, games: 60, match: 'off', levels });
    const on = many({ players: 13, courts: 2, games: 60, match, levels });
    assert.ok(on.unfair <= off.unfair + 1, match + ' ' + on.unfair + ' vs ' + off.unfair);
  }
});
/* One court, four players, so the only choice is who partners whom. */
const teams = (match, levels) =>
  [1, 2, 3, 4, 5, 6].map((seed) =>
    seeded(seed * 311, () => {
      const [m] = E.newSession({ courts: 1, match }, ['A', 'B', 'C', 'D'], levels).matches;
      return [m.a, m.b].map((side) => [...side].sort().join('')).sort().join(' ');
    }),
  );
test('one player without a level does not switch off even teams on their court', () => {
  for (const match of ['even', 'similar'])
    for (const t of teams(match, { A: 'intermediate', B: 'intermediate', C: 'newbie' }))
      assert.notEqual(t, 'AB CD', match + ': the two strongest should not team up');
});
test('players without a level play as much as the others, and nobody waits longer because of levels', () => {
  const names = Array.from({ length: 14 }, (_, i) => 'P' + (i + 1));
  const levels = Object.fromEntries(names.map((n, i) => [n, KINDS[i % 3]]).filter((_, i) => i % 4));
  const look = (match) => {
    const runs = [1, 2, 3, 4, 5, 6].map((s) =>
      seeded(s * 733, () => {
        const S = E.newSession({ courts: 2, match }, names, levels);
        for (let i = 0; i < 40; i++) {
          const open = S.matches.filter((m) => !m.done);
          E.setResult(S, open[Math.floor(Math.random() * open.length)].id, 'a');
          E.fill(S);
        }
        const games = (n) => S.matches.filter((m) => [...m.a, ...m.b].includes(n)).length;
        const wait = names.map((n) => {
          let run = 0;
          return S.matches.reduce((max, m) => Math.max(max, (run = [...m.a, ...m.b].includes(n) ? 0 : run + 1)), 0);
        });
        const unset = names.filter((n) => !levels[n]);
        return { extra: avg(unset.map(games)) - avg(names.filter((n) => levels[n]).map(games)), wait: avg(wait) };
      }),
    );
    return { extra: avg(runs.map((r) => r.extra)), wait: avg(runs.map((r) => r.wait)) };
  };
  const off = look('off');
  for (const match of ['even', 'similar']) {
    const on = look(match);
    assert.ok(Math.abs(on.extra - off.extra) < 0.75, match + ' games for unset players ' + on.extra + ' vs ' + off.extra);
    assert.ok(on.wait <= off.wait + 1, match + ' longest wait ' + on.wait + ' vs ' + off.wait);
  }
});
test('the only newbie in a group loses less than one game over an evening', () => {
  const names = Array.from({ length: 13 }, (_, i) => 'P' + (i + 1));
  const levels = Object.fromEntries(names.map((n, i) => [n, i ? 'intermediate' : 'newbie']));
  const games = (match) =>
    avg(
      Array.from({ length: 24 }, (_, i) =>
        seeded(11 + i * 7919, () => {
          const { S } = evening({ players: 13, courts: 2, games: 40, match, levels });
          return S.matches.filter((m) => [...m.a, ...m.b].includes('P1')).length;
        }),
      ),
    );
  const off = games('off');
  for (const match of ['even', 'similar']) {
    const on = games(match);
    assert.ok(on > off - 1, match + ': ' + on + ' games vs ' + off);
  }
});
test('fresh partners and total shuffle still work with levels', () => {
  for (const match of ['even', 'similar'])
    for (const mode of ['partners', 'random']) {
      const off = many({ players: 14, courts: 2, games: 26, mode, match: 'off' }, 2);
      const on = many({ players: 14, courts: 2, games: 26, mode, match }, 2);
      assert.ok(on.unfair <= off.unfair + 1, mode + ' ' + match + ' ' + on.unfair + ' vs ' + off.unfair);
    }
  const pairs = (match) =>
    avg([1, 2, 3, 4].map((s) => seeded(s, () => E.summarize(evening({ players: 10, courts: 2, games: 22, mode: 'partners', match }).S).pairMet)));
  assert.ok(pairs('even') >= pairs('off') - 1, 'fresh pairs still come first');
});
test('Off, and a session where nobody has a level, make exactly the same matches as before levels', () => {
  const lineup = (match, levels) =>
    seeded(7, () => evening({ players: 14, courts: 3, games: 40, match, levels: levels ?? undefined }).S.matches.map((m) => [m.c, m.a, m.b]));
  const none = lineup('even', {});
  assert.deepEqual(lineup('off'), none);
  assert.deepEqual(lineup('similar', {}), none);
});
test('a level changes the next match, not one already made', () => {
  const d = read();
  newGame(d);
  const before = structuredClone(d.S.matches);
  setLevel(d, 'Gelay', 'newbie');
  assert.deepEqual(d.S.matches, before);
  assert.equal(d.S.levels.Gelay, 'newbie');
  setLevel(d, 'Gelay', '');
  assert.deepEqual([d.levels, d.S.levels], [{}, {}]);
  assert.throws(() => setLevel(d, 'Gelay', 'pro'));
});
test('a new session uses the saved levels and the chosen way to match', () => {
  const d = read();
  setLevel(d, 'Adi', 'intermediate');
  newGame(d);
  assert.deepEqual([d.S.levels, d.S.match], [{ Adi: 'intermediate' }, 'even']);
  d.cfg.match = 'similar';
  newGame(d);
  assert.equal(d.S.match, 'similar');
});
test('levels follow a rename and can be undone', () => {
  const d = read();
  newGame(d);
  setLevel(d, 'Adi', 'beginner');
  const before = structuredClone(d);
  setLevel(d, 'Adi', 'intermediate');
  const back = applyUndo(d, undoStep(before, d, 'x'));
  assert.deepEqual([back.levels.Adi, back.S.levels.Adi], ['beginner', 'beginner']);
  rename(d, 'Adi', 'Adrian');
  assert.deepEqual([d.levels, d.S.levels], [{ Adrian: 'intermediate' }, { Adrian: 'intermediate' }]);
});
test('removing a player forgets their level unless they are in the current session', () => {
  const d = read();
  setLevel(d, 'Adi', 'beginner');
  dropLevel(d, 'Adi');
  assert.deepEqual(d.levels, {});
  setLevel(d, 'Adi', 'beginner');
  newGame(d);
  dropLevel(d, 'Adi');
  assert.equal(d.S.levels.Adi, 'beginner');
});
test('levels survive a reload, and older or damaged saves still load', () => {
  const d = read();
  setLevel(d, 'Adi', 'beginner');
  assert.deepEqual(read(d).levels, { Adi: 'beginner' });
  assert.deepEqual(read({ roster: ['Amy'], picked: ['Amy'] }).levels, {});
  assert.deepEqual(read({ roster: ['Amy'], levels: { Amy: 'pro', Bo: 3 } }).levels, {});
  assert.deepEqual(read({ roster: ['Amy'], levels: 'x' }).levels, {});
  const old = read({ roster: ['Amy'], picked: ['Amy'], cfg: { courts: 3, labels: ['1', '2', '3', '4', '5'], minutes: 0 } });
  assert.deepEqual([old.cfg.match, old.cfg.courts], ['even', 3], 'a save from before levels gets the default');
});
test('a backup carries levels in a file older versions can still read', () => {
  const file = Archive.buildExport([], null, ['Amy', 'Bo'], { Amy: 'newbie', Gone: 'beginner' });
  assert.equal(file.version, 1);
  assert.deepEqual(file.levels, { Amy: 'newbie' }, 'only players on the roster');
  assert.deepEqual(Archive.parseExport(JSON.stringify(file)).levels, { Amy: 'newbie' });
  const old = { ...file };
  delete old.levels;
  assert.deepEqual(Archive.parseExport(JSON.stringify(old)).levels, {});
  assert.deepEqual(Archive.parseExport(JSON.stringify({ ...file, levels: { Amy: 'pro', constructor: 'newbie' } })).levels, {});
});
