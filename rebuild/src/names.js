/* A name is how a player is told apart everywhere: on the roster, in the current session and in the saved
   results. Here a name changes, and two names of the same person become one. No DOM and no React.

   `d.aliases` remembers the names that were combined away: { gelai: { to: 'Gelay', at } }. Another phone
   may still have the old name in games it has not synced yet. See src/sync.js. */
import * as E from '../js/engine.js';
import Archive from '../js/history.js';
import { everyone, same, saveLevels, sides } from './model.js';

const low = (n) => n.toLowerCase();
const playersOf = (m) => [...m.a, ...m.b];
const namesIn = (records) => records.flatMap((s) => s.matches.flatMap(playersOf));
const together = (m, a, b) => playersOf(m).includes(a) && playersOf(m).includes(b);

/* Wins and losses so far. With more names, all of them added up. */
export function tally(d, ...names) {
  const { players } = Archive.computeStats(Archive.allSessions(d.history, d.S));
  const total = (key) => players.reduce((sum, p) => sum + (names.includes(p.name) ? p[key] : 0), 0);
  return { w: total('w'), l: total('l') };
}

/* ---------- combining ---------- */
/* What the current session says against two names being one person: 'game' when both were in one game,
   'court' when both are on court right now. A match that has not started can still be changed. */
function against(S, a, b) {
  const games = S.matches.filter((m) => m.started || m.done);
  if (games.some((m) => together(m, a, b))) return 'game';
  const live = games.filter((m) => !m.done).flatMap(playersOf);
  return live.includes(a) && live.includes(b) ? 'court' : '';
}
/* Everyone who was in a game with this player, so cannot be the same person. */
export function met(d, name) {
  const games = Archive.allSessions(d.history, d.S)
    .flatMap((s) => s.matches)
    .concat(d.S?.matches.filter((m) => m.started) ?? []);
  return new Set(games.map(playersOf).filter((all) => all.includes(name)).flat());
}
/* Why these two cannot be combined, or nothing. */
export function whyNot(d, from, to) {
  const pair = from + ' and ' + to,
    now = d.S && against(d.S, from, to);
  if (now === 'game') return pair + ' are in the same game in the current session, so they can’t be the same person.';
  const shared = Archive.allSessions(d.history, d.S).find((s) => s.matches.some((m) => together(m, from, to)));
  if (shared) {
    const day = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };
    const when = shared.created ? 'on ' + new Date(shared.created).toLocaleDateString([], day) : 'in an earlier session';
    return pair + ' played in the same game ' + when + ', so they can’t be the same person.';
  }
  return now === 'court' ? pair + ' are both on court. Finish one of those games first.' : '';
}
/* Standings are worked out from the games, so changing the name in the games is all it takes. */
export function combine(d, from, to) {
  const why = whyNot(d, from, to);
  if (why) throw Error(why);
  // The current session may be in the saved results too, from before a player in it was corrected.
  const now = Archive.compactSession(d.S);
  if (now) d.history = d.history.map((s) => (s.id === now.id ? now : s));
  move(d, from, to);
  if (d.S) onePlaceEach(d.S);
  relink(d, from, to);
  if (!same(from, to)) d.aliases = { ...d.aliases, [low(from)]: { to, at: Date.now() } };
}
export function rename(d, from, to) {
  if (!to || everyone(d).some((n) => n !== from && same(n, to)))
    throw Error('Choose a unique name to keep results separate.');
  move(d, from, to);
  relink(d, from, to);
}

/* ---------- changing a name everywhere ---------- */
function move(d, from, to) {
  const swap = (n) => (n === from ? to : n);
  d.roster = d.roster.includes(to) ? d.roster.filter((n) => n !== from) : d.roster.map(swap);
  d.picked = [...new Set(d.picked.map(swap))];
  if (d.S && !against(d.S, from, to)) moveInSession(d.S, from, to);
  const { [from]: level, ...levels } = d.levels;
  saveLevels(d, level && !Object.hasOwn(levels, to) ? { ...levels, [to]: level } : levels);
  if (d.history) Archive.renameInRecords(d.history, from, to);
  if (d.me === from) d.me = to;
}
/* Every phone gets the same result, so this makes no matches. `onePlaceEach` does, afterwards. */
function moveInSession(S, from, to) {
  const games = (n) => S.matches.filter((m) => playersOf(m).includes(n)).length,
    due = Math.max(...[from, to].map((n) => games(n) + (S.baseline[n] ?? 0))),
    playing = [from, to].some((n) => S.active.includes(n));
  E.renameInSession(S, from, to);
  S.active = [...new Set(S.active)];
  S.left = [...new Set(S.left)].filter((n) => n !== to || !playing);
  // The head start of someone who came late, less the games that now count as theirs.
  const head = Math.max(0, due - games(to));
  if (head) S.baseline[to] = head;
  else delete S.baseline[to];
}
/* Two names that became one can leave a player with two places in matches still to be played. They keep the
   one on court, or else the first. Someone resting takes the other, or that match is made again. */
export function onePlaceEach(S) {
  const games = (n) => S.matches.filter((m) => playersOf(m).includes(n)).length + (S.baseline[n] ?? 0),
    open = S.matches.filter((m) => !m.done).sort((x, y) => !!y.started - !!x.started || x.n - y.n),
    placed = new Set();
  let changed = false;
  for (const m of open)
    for (const side of sides)
      m[side].forEach((name, i) => {
        if (!placed.has(name) || m.started) return placed.add(name);
        changed = true;
        const [next] = E.freePlayers(S).sort((x, y) => games(x) - games(y));
        if (next) placed.add((m[side][i] = next));
        else S.matches = S.matches.filter((x) => x !== m);
      });
  if (changed) E.fill(S);
}

/* ---------- old names ---------- */
/* Old names that led to `from` now lead to `to`. And `to` is not an old name any more. */
function relink(d, from, to) {
  const old = Object.entries(d.aliases).filter(([n]) => n !== low(to));
  d.aliases = Object.fromEntries(old.map(([n, x]) => [n, same(x.to, from) ? { to, at: Date.now() } : x]));
}
/* The name this one became, or the name itself. */
export function currentName({ aliases }, name) {
  const seen = new Set();
  let now = name;
  while (Object.hasOwn(aliases, low(now))) {
    if (seen.has(low(now))) return name;
    seen.add(low(now));
    now = aliases[low(now)].to;
  }
  return now;
}
/* Someone new has this name now, so it no longer leads to the player it was combined into. */
export function claim(d, name) {
  const { [low(name)]: _, ...rest } = d.aliases;
  d.aliases = rest;
}
/* What to change in this data, in the same order on every phone: [old name, name it became]. */
function steps(names, aliases) {
  const spelled = (name) => names.find((n) => same(n, name)) ?? name;
  return [...names]
    .sort()
    .map((from) => [from, spelled(currentName({ aliases }, from))])
    .filter(([from, to]) => !same(from, to));
}
/* The roster, levels and session of any phone, with every old name replaced. A session that shows the two
   cannot be one person, or has both on court right now, keeps its names. */
export function follow(state, aliases) {
  const d = structuredClone(state);
  for (const [from, to] of steps(everyone(d), aliases)) move(d, from, to);
  return d;
}
/* The same for saved results. */
export function followRecords(history, aliases) {
  if (!Object.keys(aliases).length) return history;
  return history.map((rec) => {
    let copy = null;
    for (const [from, to] of steps([...new Set(namesIn([rec]))], aliases)) {
      copy ??= structuredClone(rec);
      if (!Archive.renameConflict([copy], from, to)) Archive.renameInRecords([copy], from, to);
    }
    return copy ?? rec;
  });
}
