import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import Archive from '../js/history.js';
import { load, newGame, setLevel, undoStep, applyUndo, everyone, sheetExists } from '../src/model.js';
import { tally, met, whyNot, combine, rename, claim, currentName } from '../src/names.js';

const DAY = Date.UTC(2026, 11, 14, 11);
const OTHERS = ['Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Fay'];
/* Past games for one player: 'WWL' is two wins and a loss, always with and against the others. */
const past = (id, name, results, created = DAY) => ({
  id,
  created,
  matches: [...results].map((r, i) => ({ r: i, c: 1, a: [name, 'Ana'], b: ['Ben', 'Cy'], w: r === 'W' ? 'a' : 'b' })),
});
const start = (extra = {}) => ({
  ...load({ getItem: () => null }),
  roster: ['Gelay', 'Gelai', ...OTHERS],
  picked: ['Gelai', 'Ana', 'Ben', 'Cy', 'Dee'],
  history: [past('s1', 'Gelay', 'WWWL'), past('s2', 'Gelai', 'WLWL', DAY + 1e8)],
  ...extra,
});
const standing = (d, name) => {
  const p = Archive.computeStats(Archive.allSessions(d.history, d.S)).players.find((x) => x.name === name);
  return p && p.w + '-' + p.l;
};
/* What must hold in any session: nobody has two places, and nobody is both playing and out. */
function sound(S, message = '') {
  const open = S.matches.filter((m) => !m.done).flatMap((m) => [...m.a, ...m.b]);
  assert.equal(new Set(open).size, open.length, message + ' somebody has two places');
  for (const m of S.matches) assert.equal(new Set([...m.a, ...m.b]).size, 4, message + ' twice in one match');
  assert.equal(new Set(S.active).size, S.active.length, message + ' active twice');
  assert.equal(new Set(S.left).size, S.left.length, message + ' out twice');
  assert.ok(!S.active.some((n) => S.left.includes(n)), message + ' playing and out');
  const idle = S.courts.filter((c, i) => c.open && !E.pendingOn(S, i + 1)).length;
  if (!S.finished && idle) assert.ok(E.freePlayers(S).length < 4, message + ' an empty court could have been filled');
}

/* The same numbers on every run. */
const random = (seed) => (n) => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) % n;
};

test('Gelay 3-1 and Gelai 2-2 become one player with 5-3', () => {
  const d = start({ me: 'Gelai' });
  setLevel(d, 'Gelai', 'beginner');
  assert.deepEqual([tally(d, 'Gelay'), tally(d, 'Gelai')], [{ w: 3, l: 1 }, { w: 2, l: 2 }]);
  assert.deepEqual(tally(d, 'Gelay', 'Gelai'), { w: 5, l: 3 });
  combine(d, 'Gelai', 'Gelay');
  assert.equal(standing(d, 'Gelay'), '5-3');
  assert.equal(standing(d, 'Gelai'), undefined);
  assert.equal(standing(d, 'Ana'), '5-3', 'nobody else changes');
  assert.deepEqual(d.roster, ['Gelay', ...OTHERS]);
  assert.deepEqual(d.picked, ['Gelay', 'Ana', 'Ben', 'Cy', 'Dee'], 'selected if either was');
  assert.deepEqual([d.levels, d.me], [{ Gelay: 'beginner' }, 'Gelay']);
  assert.ok(!everyone(d).includes('Gelai'));
});
test('either name can be the one that stays, in its own place', () => {
  const d = start();
  combine(d, 'Gelay', 'Gelai');
  assert.equal(standing(d, 'Gelai'), '5-3');
  assert.deepEqual(d.roster, ['Gelai', ...OTHERS]);
  const e = start({ roster: ['Ana', 'Gelai', 'Ben', 'Gelay'], picked: ['Gelay', 'Ben', 'Gelai'] });
  combine(e, 'Gelai', 'Gelay');
  assert.deepEqual([e.roster, e.picked], [['Ana', 'Ben', 'Gelay'], ['Gelay', 'Ben']]);
});
test('the level of the name that stays wins', () => {
  const d = start({ levels: { Gelay: 'newbie', Gelai: 'intermediate' } });
  combine(d, 'Gelai', 'Gelay');
  assert.deepEqual(d.levels, { Gelay: 'newbie' });
});
test('a name that is only in past results can be combined too', () => {
  const d = start({ roster: ['Gelay', ...OTHERS] });
  assert.ok(everyone(d).includes('Gelai'));
  combine(d, 'Gelai', 'Gelay');
  assert.equal(standing(d, 'Gelay'), '5-3');
  const e = start({ roster: ['Gelai', ...OTHERS], picked: ['Gelai'] });
  combine(e, 'Gelai', 'Gelay');
  assert.deepEqual([e.roster[0], e.picked, standing(e, 'Gelay')], ['Gelay', ['Gelay'], '5-3']);
});
test('two players from the same game are never combined, and nothing changes', () => {
  const d = start();
  d.history[1].matches[2].b = ['Gelay', 'Cy'];
  const before = structuredClone(d);
  const date = new Date(DAY + 1e8).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  assert.throws(() => combine(d, 'Gelai', 'Gelay'), (e) => e.message.includes('same game') && e.message.includes(date));
  assert.deepEqual(d, before);
});
test('who was in a game together, in saved results and on court', () => {
  const d = start();
  assert.deepEqual([...met(d, 'Gelai')].sort(), ['Ana', 'Ben', 'Cy', 'Gelai']);
  d.cfg.courts = 1;
  newGame(d);
  assert.ok(!met(d, 'Gelai').has('Dee'), 'a match that has not started can still be changed');
  const m = d.S.matches[0];
  [m.a, m.b] = [['Gelai', 'Dee'], ['Ana', 'Ben']];
  E.startMatch(d.S, m.id);
  assert.ok(met(d, 'Gelai').has('Dee'));
});
test('the sheet for combining closes when one of the two names is gone', () => {
  const d = start({ roster: ['Gelai', 'Ana'] }),
    sheet = { type: 'merge', name: 'Gelai', other: 'Gelay' };
  assert.ok(sheetExists(sheet, d), 'a name that is only in saved results counts');
  assert.ok(!sheetExists(sheet, { ...d, roster: ['Ana'] }));
  assert.ok(!sheetExists(sheet, { ...d, history: [] }));
});
test('in the current session, a game counts once it has started', () => {
  const d = start({ roster: ['Gelay', 'Gelai', 'Ana', 'Ben', 'Cy'], picked: ['Gelay', 'Gelai', 'Ana', 'Ben'], history: [] });
  d.cfg.courts = 1;
  newGame(d);
  const planned = structuredClone(d);
  assert.equal(whyNot(planned, 'Gelai', 'Gelay'), '');
  combine(planned, 'Gelai', 'Gelay');
  assert.deepEqual([planned.S.active.length, planned.S.matches.length], [3, 0], 'four places cannot be filled by three');
  sound(planned.S);
  E.startMatch(d.S, d.S.matches[0].id);
  assert.match(whyNot(d, 'Gelai', 'Gelay'), /same game in the current session/);
  E.setResult(d.S, d.S.matches[0].id, 'a');
  assert.throws(() => combine(d, 'Gelai', 'Gelay'), /same game/);
});
/* A session where the two names are exactly where a test needs them. */
function seated(places, { rest = ['Eli', 'Fay'], left = [], started = [] } = {}) {
  const d = start({ history: [], roster: ['Gelay', 'Gelai', ...OTHERS, 'Gus', 'Hal'] });
  d.cfg.courts = places.length;
  newGame(d);
  const S = d.S;
  S.matches = places.map((names, i) => ({
    ...{ id: 'x' + i, n: i + 1, c: i + 1, a: names.slice(0, 2), b: names.slice(2), done: false, winner: null },
    started: started.includes(i + 1),
  }));
  Object.assign(S, { seq: places.length, active: [...places.flat(), ...rest].filter((n) => !left.includes(n)), left });
  return d;
}
const at = (S, slot) => {
  const m = E.pendingOn(S, slot);
  return m && [...m.a, ...m.b];
};
test('waiting on two courts: the first place is kept, someone resting takes the other', () => {
  const d = seated([['Gelay', 'Ana', 'Ben', 'Cy'], ['Gelai', 'Dee', 'Gus', 'Hal']]);
  combine(d, 'Gelai', 'Gelay');
  assert.deepEqual(at(d.S, 1), ['Gelay', 'Ana', 'Ben', 'Cy']);
  assert.ok(['Eli', 'Fay'].includes(at(d.S, 2)[0]), 'replaced by someone resting');
  assert.deepEqual(at(d.S, 2).slice(1), ['Dee', 'Gus', 'Hal'], 'the other three stay');
  sound(d.S);
});
test('waiting on two courts with nobody resting: that match is made again or dropped', () => {
  const d = seated([['Gelay', 'Ana', 'Ben', 'Cy'], ['Gelai', 'Dee', 'Gus', 'Hal']], { rest: [] });
  combine(d, 'Gelai', 'Gelay');
  assert.deepEqual([at(d.S, 1), at(d.S, 2)], [['Gelay', 'Ana', 'Ben', 'Cy'], null]);
  sound(d.S);
});
test('on court under one name and waiting under the other: the game on court goes on', () => {
  for (const [from, to] of [['Gelai', 'Gelay'], ['Gelay', 'Gelai']]) {
    const d = seated([['Ana', 'Ben', 'Gelay', 'Cy'], ['Dee', 'Gelai', 'Gus', 'Hal']], { started: [2] });
    combine(d, from, to);
    assert.deepEqual(at(d.S, 2), ['Dee', to, 'Gus', 'Hal']);
    assert.ok(!at(d.S, 1).includes(to));
    sound(d.S);
  }
});
test('on court under both names: one game must finish first', () => {
  const d = seated([['Gelay', 'Ana', 'Ben', 'Cy'], ['Gelai', 'Dee', 'Gus', 'Hal']], { started: [1, 2] });
  const before = structuredClone(d);
  assert.throws(() => combine(d, 'Gelai', 'Gelay'), /both on court.*[Ff]inish/s);
  assert.deepEqual(d, before);
  E.setResult(d.S, 'x1', 'a');
  E.fill(d.S);
  combine(d, 'Gelai', 'Gelay');
  assert.equal(standing(d, 'Gelay'), '1-0');
  sound(d.S);
});
test('marked out under one name and playing under the other: they are playing', () => {
  const d = seated([['Gelay', 'Ana', 'Ben', 'Cy']], { rest: ['Eli'], left: ['Gelai'] });
  combine(d, 'Gelai', 'Gelay');
  assert.deepEqual([d.S.active.includes('Gelay'), d.S.left], [true, []]);
  const e = seated([['Eli', 'Ana', 'Ben', 'Cy']], { rest: ['Gelai'], left: ['Gelay'] });
  combine(e, 'Gelai', 'Gelay');
  assert.deepEqual([e.S.active.includes('Gelay'), e.S.left], [true, []]);
});
test('a player added late by mistake under a second spelling is not pushed ahead or held back', () => {
  const games = (S, n) => S.matches.filter((m) => [...m.a, ...m.b].includes(n)).length;
  const d = seated([['Gelay', 'Ana', 'Ben', 'Cy']]);
  for (let i = 0; i < 6; i++) {
    E.setResult(d.S, d.S.matches.find((m) => !m.done).id, 'a');
    E.fill(d.S);
  }
  const own = games(d.S, 'Gelay');
  E.playerIn(d.S, 'Gelai');
  const due = Math.max(own, games(d.S, 'Gelai') + d.S.baseline.Gelai);
  combine(d, 'Gelai', 'Gelay');
  assert.equal(games(d.S, 'Gelay') + (d.S.baseline.Gelay ?? 0), Math.max(due, games(d.S, 'Gelay')));
  assert.ok(!('Gelai' in d.S.baseline));
});
test('in any session, combining keeps every result and leaves everyone in one place', () => {
  const rnd = random(11);
  let done = 0,
    refused = 0;
  for (let round = 0; round < 250; round++) {
    const d = start({ history: [past('s1', 'P1', 'WL'), past('s2', 'P2', 'LLW')] });
    d.roster = Array.from({ length: 6 + rnd(18) }, (_, i) => 'P' + (i + 1));
    d.picked = d.roster.slice(0, 4 + rnd(d.roster.length - 3));
    d.cfg.courts = 1 + rnd(5);
    newGame(d);
    for (let i = rnd(9); i > 0; i--) {
      const open = d.S.matches.filter((m) => !m.done),
        m = open[rnd(open.length || 1)],
        n = d.roster[rnd(d.roster.length)];
      if (rnd(5) === 0) E.playerOut(d.S, n);
      else if (rnd(5) === 0) E.playerIn(d.S, n);
      else if (m?.started) E.setResult(d.S, m.id, rnd(2) ? 'a' : 'b');
      else if (m) E.startMatch(d.S, m.id);
      E.fill(d.S);
    }
    const names = everyone(d),
      from = names[rnd(names.length)],
      to = names.filter((n) => n !== from)[rnd(names.length - 1)];
    const before = structuredClone(d),
      total = tally(d, from, to),
      playing = d.S.matches.filter((m) => m.started && !m.done).map((m) => m.id);
    if (whyNot(d, from, to)) {
      assert.throws(() => combine(d, from, to));
      assert.deepEqual(d, before);
      refused++;
      continue;
    }
    combine(d, from, to);
    sound(d.S, `round ${round}: ${from} into ${to},`);
    assert.deepEqual(tally(d, to), total);
    assert.ok(!everyone(d).includes(from));
    assert.deepEqual(d.S.matches.filter((m) => m.started && !m.done).map((m) => m.id), playing, 'games on court go on');
    assert.equal(d.S.matches.filter((m) => m.done).length, before.S.matches.filter((m) => m.done).length);
    done++;
  }
  // Both must have been tried. How often each comes up is chance: the matches are made at random.
  assert.ok(done > 60 && refused > 5, done + ' combined, ' + refused + ' refused');
});
test('combining can be undone', () => {
  const d = seated([['Gelay', 'Ana', 'Ben', 'Cy'], ['Gelai', 'Dee', 'Gus', 'Hal']]);
  d.history = [past('s1', 'Gelay', 'WWWL'), past('s2', 'Gelai', 'WLWL')];
  const before = structuredClone(d);
  combine(d, 'Gelai', 'Gelay');
  assert.deepEqual(applyUndo(d, undoStep(before, d, 'x')), before);
});
test('a rename needs a name nobody uses, also in past results', () => {
  const d = start({ roster: ['Gelai', ...OTHERS], picked: ['Gelai'] });
  const before = structuredClone(d);
  for (const taken of ['Ana', 'gelay', 'Gelay', '']) assert.throws(() => rename(d, 'Gelai', taken));
  assert.deepEqual(d, before);
  rename(d, 'Gelai', 'Angelica');
  assert.deepEqual([d.roster[0], d.picked, standing(d, 'Angelica')], ['Angelica', ['Angelica'], '2-2']);
  rename(d, 'Angelica', 'ANGELICA');
  assert.equal(standing(d, 'ANGELICA'), '2-2', 'only the capitals changed');
});
test('the old name leads to the one that stayed, until someone new gets it', () => {
  const d = start();
  assert.deepEqual(d.aliases, {});
  combine(d, 'Gelai', 'Gelay');
  assert.deepEqual([currentName(d, 'Gelai'), currentName(d, 'GELAI'), currentName(d, 'Ana')], ['Gelay', 'Gelay', 'Ana']);
  rename(d, 'Gelay', 'Angelica');
  assert.equal(currentName(d, 'Gelai'), 'Angelica', 'a rename takes the old name along');
  assert.equal(currentName(d, 'Gelay'), 'Gelay', 'a plain rename leaves no trace: the name may be for someone else');
  combine(d, 'Angelica', 'Eli');
  assert.deepEqual([currentName(d, 'Gelai'), currentName(d, 'Angelica')], ['Eli', 'Eli']);
  claim(d, 'gelai');
  assert.deepEqual([currentName(d, 'Gelai'), currentName(d, 'Angelica')], ['Gelai', 'Eli'], 'a new player called Gelai');
  rename(d, 'Ben', 'Angelica');
  assert.equal(currentName(d, 'Angelica'), 'Angelica');
  combine(d, 'Angelica', 'Dee');
  rename(d, 'Dee', 'ANGELICA');
  assert.deepEqual(d.aliases, {}, 'never a name that leads to itself');
});
test('old names survive a reload, and damaged ones are ignored', () => {
  const read = (saved) => load({ getItem: (k) => (k === 'palong-palo.electric.v1' ? JSON.stringify(saved) : null) });
  const d = start();
  combine(d, 'Gelai', 'Gelay');
  assert.deepEqual(read(d).aliases, d.aliases);
  assert.deepEqual(read({ roster: ['Amy'] }).aliases, {});
  const at = 5;
  const odd = { a: 'x', b: { to: 3, at }, c: { to: 'Cy' }, dee: { to: 'Dee', at }, ok: { to: 'Eli', at } };
  assert.deepEqual(read({ roster: ['Amy'], aliases: odd }).aliases, { ok: { to: 'Eli', at } });
  assert.deepEqual(read({ roster: ['Amy'], aliases: 'x' }).aliases, {});
});
