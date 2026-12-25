import * as E from '../js/engine.js';
import Archive from '../js/history.js';
import * as Fees from '../js/fees.js';

export const key = 'palong-palo.electric.v1';
export const defaults = ['Gelay', 'Adi', 'Bajeng', 'Gelo', 'Deyb', 'Sarah', 'Peton', 'Eula', 'Yuyi', 'JJ'];
export const same = (a, b) => a.toLowerCase() === b.toLowerCase();
export const sides = ['a', 'b'];
/* Every name on the roster, in the current session or in the saved results. */
export const everyone = ({ roster, S, history = [] }) => [
  ...new Set([
    ...roster,
    ...(S ? E.allNames(S) : []),
    ...history.flatMap((s) => s.matches.flatMap((m) => [...m.a, ...m.b])),
  ]),
];
/* The prices of the original app are in its own data, or came along into this one. They were set long ago.
   What was used then is not for this session. Damaged data there must not keep this app from opening. */
function oldPrices(data, storage) {
  try {
    const { used, ext, ...prices } = data.fee ?? JSON.parse(storage.getItem('monday-doubles.v1')).fee;
    return { ...prices, at: Object.fromEntries(Object.keys(prices).map((k) => [k, 1])) };
  } catch {
    return null;
  }
}
export function load(storage) {
  const initial = {
    roster: defaults,
    picked: defaults,
    cfg: { courts: 2, labels: ['1', '2', '3', '4', '5'], minutes: 0, match: 'even' },
    levels: {},
    history: [],
    S: null,
    view: 'setup',
    sound: true,
    volume: 65,
    me: '',
    notify: false,
    aliases: {},
  };
  const saved = storage.getItem(key);
  const data = JSON.parse(saved || storage.getItem('monday-doubles.v1') || '{}');
  const history = data.history ?? JSON.parse(storage.getItem('palong-palo.history.v1') || '[]');
  const roster = Array.isArray(data.roster)
    ? data.roster.filter((n) => typeof n === 'string' && n && (saved || data.mig === 1 || n !== 'Angel'))
    : defaults;
  // In the order they were picked.
  const picked = Array.isArray(data.picked) ? [...new Set(data.picked)].filter((n) => roster.includes(n)) : roster;
  const S = E.fromLegacy(data.S);
  return {
    ...initial,
    ...data,
    history: Archive.cleanList(history),
    levels: Object.fromEntries(Object.entries(data.levels ?? {}).filter(([, level]) => E.isLevel(level))),
    // What this phone and the signed-in account last agreed on. See src/sync.js.
    cloud: typeof data.cloud?.uid === 'string' ? data.cloud : null,
    roster,
    picked,
    // Names that were combined into another. See src/names.js.
    aliases: Object.fromEntries(
      Object.entries(data.aliases ?? {}).filter(
        ([n, x]) => x?.to && typeof x.to === 'string' && Number.isFinite(x.at) && !same(n, x.to),
      ),
    ),
    S,
    fees: Fees.clean(data.fees ?? oldPrices(data, storage)),
    cfg: {
      ...initial.cfg,
      ...data.cfg,
      labels: initial.cfg.labels.map((l, i) => data.cfg?.labels?.[i] || l),
    },
    view: S && data.view === 'schedule' ? 'schedule' : 'setup',
    sound: data.sound ?? storage.getItem('monday-doubles.sound') !== 'off',
  };
}
export function archiveCurrent(d) {
  const rec = Archive.compactSession(d.S);
  if (!rec && d.S?.matches.some((m) => m.done && m.winner))
    throw Error('Unable to save this session’s results. The schedule has been kept.');
  if (rec) d.history = Archive.upsert(d.history, rec);
}
export function newGame(d) {
  archiveCurrent(d);
  d.S = E.newSession(
    d.cfg,
    d.roster.filter((n) => d.picked.includes(n)),
    d.levels,
  );
  d.S.minutes = d.cfg.minutes;
  d.view = 'schedule';
  // Prices stay. What was used belonged to the last session.
  for (const k of Fees.COUNTS) Fees.set(d.fees, k, 0);
}
/* Who the fees are for. In a session that is everyone in it, and everyone who played and has left. Someone
   marked out before their first game never came. On the setup screen it is who is picked. */
export function whoPays({ S, view, picked, cfg }) {
  if (!S || view === 'setup') return { players: picked.length, left: 0, courts: cfg.courts };
  const here = new Set(S.active),
    all = new Set(here);
  for (const m of S.matches) if (m.started || m.done) for (const n of [...m.a, ...m.b]) all.add(n);
  return { players: all.size, left: all.size - here.size, courts: S.courts.length };
}
/* Player levels, saved with the roster. The session in progress keeps a copy for the scheduler, which
   uses it for the next match it makes. An empty level clears it. */
export function saveLevels(d, levels) {
  d.levels = levels;
  if (d.S) d.S.levels = { ...levels };
}
export function setLevel(d, name, level) {
  if (level && !E.isLevel(level)) throw Error('Choose a level from the list.');
  const { [name]: _, ...rest } = d.levels;
  saveLevels(d, level ? { ...rest, [name]: level } : rest);
}
/* For a player taken off the roster. Someone in the current session keeps their level until it ends. */
export function dropLevel(d, name) {
  if (!d.S || !E.allNames(d.S).includes(name)) setLevel(d, name, '');
}
export function courtLabels(labels) {
  const clean = labels.map((x) => String(Number(x)));
  if (labels.some((x) => !/^\d{1,2}$/.test(x) || +x < 1)) throw Error('Choose court numbers from 1 to 99.');
  if (new Set(clean).size !== clean.length) throw Error('Give each court a different number.');
  return clean;
}
export function score(m, side, delta) {
  if (!m.started || m.done || !sides.includes(side)) throw Error('Start the game to score.');
  m.points ??= { a: 0, b: 0 };
  m.points[side] = Math.max(0, m.points[side] + delta);
}
export function timeLeft(m, minutes, now) {
  return Math.max(0, Math.ceil((m.startedAt + minutes * 60000 - now) / 1000));
}
export function nextMatch(S, me) {
  const match = S && me && E.locate(S, me)?.m;
  return match && !match.started ? match : null;
}
export function participation(S) {
  const totals = E.allNames(S).map((name) => ({ name, total: 0, done: 0, late: S.baseline[name] > 0 }));
  for (const m of S.matches)
    for (const n of [...m.a, ...m.b]) {
      const row = totals.find((r) => r.name === n);
      row.total++;
      if (m.done) row.done++;
    }
  const rows = totals
    .filter((r) => r.total || S.active.includes(r.name))
    .sort((a, b) => b.total - a.total || b.done - a.done || a.name.localeCompare(b.name));
  const base = rows.some((r) => !r.late) ? rows.filter((r) => !r.late) : rows;
  return { rows, max: base[0]?.total, min: base.at(-1)?.total };
}
/* The players as the setup screen shows them: the selected ones first, in the order they were picked. */
export const pickedFirst = (roster, picked) => [...picked, ...roster.filter((n) => !picked.includes(n))];
/* All-time places, from Archive.computeStats. Players with fewer games wait below the table. */
export const RANKED_AFTER = 5;
export function ranking(players) {
  const rows = players.filter((p) => p.games >= RANKED_AFTER).map((p) => ({ ...p }));
  rows.forEach((p, i) => {
    const prev = rows[i - 1];
    p.place = prev && prev.w === p.w && prev.l === p.l ? prev.place : i + 1;
  });
  return { rows, waiting: players.filter((p) => p.games < RANKED_AFTER) };
}

/* ---------- which screen, and which sheets still make sense on it ---------- */
/* The same text while the organizer is on the same screen of the same session. */
export const screenOf = ({ view, S }) => (view === 'setup' ? 'setup' : (S.finished ? 'wrap ' : 'live ') + S.id);

const IN_SESSION = ['players', 'courts', 'court', 'stats', 'details', 'result', 'fix', 'swap', 'standings', 'games', 'shuffle'];
/* Whether the player, match or court a sheet is about is still there. Asked after every change, because
   drawing a sheet about something that is gone would blank the whole app. */
export function sheetExists({ type, id, slot, name, other }, d) {
  const { S, roster } = d;
  if (!IN_SESSION.includes(type))
    return (!name || roster.includes(name)) && (!other || everyone(d).includes(other));
  if (!S || (slot && !S.courts[slot - 1]) || (id && !E.findMatch(S, id))) return false;
  return !name || E.allNames(S).includes(name);
}
/* The same after a change from another phone. Someone may be choosing right now, so what they are
   choosing about must not have changed either. */
export function sheetStands(sheet, before, after) {
  if (!sheetExists(sheet, after)) return false;
  const { type, id, name } = sheet;
  if (type !== 'confirm' && !IN_SESSION.includes(type)) return true;
  if (before.S?.id !== after.S?.id) return false;
  const about = ({ S }) => JSON.stringify(type === 'swap' ? E.locate(S, name) : id && E.findMatch(S, id));
  return about(before) === about(after);
}

/* ---------- Undo ---------- */
/* One step back. It keeps only the parts of the saved data an action changed, so undoing a game
   action later never reverts a setting changed since. */
const changed = (a, b) =>
  Object.keys({ ...a, ...b }).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
export function undoStep(before, after, text) {
  return { text, fields: Object.fromEntries(changed(before, after).map((k) => [k, before[k]])) };
}
/* The step still stands after a later change, unless that change touched the same data. */
export function keepUndo(step, before, after) {
  return step && !changed(before, after).some((k) => k in step.fields) ? step : null;
}
export const applyUndo = (data, step) => ({ ...data, ...step.fields });

/* ---------- Electric Arena dashboard helpers (pure, no DOM) ---------- */
const players = (m) => [...m.a, ...m.b];
/* Where every active player is right now. Each one is counted once. */
export function glance(S) {
  const open = S.matches.filter((m) => !m.done);
  const playing = open.filter((m) => m.started).flatMap(players).length;
  const upNext = open.filter((m) => !m.started).flatMap(players).length;
  return { playing, upNext, resting: E.freePlayers(S).length, away: (S.left || []).length };
}
export function elapsed(m, now) {
  return m?.started && m.startedAt ? Math.max(0, Math.floor((now - m.startedAt) / 1000)) : 0;
}
export function clockText(sec) {
  const h = Math.floor(sec / 3600),
    m = Math.floor((sec % 3600) / 60),
    s = String(sec % 60).padStart(2, '0');
  return h ? h + ':' + String(m).padStart(2, '0') + ':' + s : m + ':' + s;
}
/* Court slots whose next match is assigned and waiting for Start game. */
export function waitingOnYou(S) {
  return S.courts
    .map((c, i) => i + 1)
    .filter((slot) => {
      const m = E.pendingOn(S, slot);
      return m && !m.started;
    });
}
/* Matches to reveal: up next in the new state and absent from the old one. Reads both states
   only; the reveal is decoration on top of a state that is already saved. */
export function freshMatches(before, after) {
  if (!before || !after) return [];
  const seen = new Set(before.matches.map((m) => m.id));
  return after.matches.filter((m) => !m.started && !m.done && !seen.has(m.id)).sort((x, y) => x.c - y.c);
}
/* What the reveal should show after an action, from the saved data before and after it.
   Same session: only matches the engine just made. Different session: all of its matches. */
export function toReveal(before, after) {
  if (!after?.S || after.view === 'setup' || after.S.finished) return [];
  const same = before?.S && before.S.id === after.S.id;
  return freshMatches(same ? before.S : { matches: [] }, after.S);
}
/* The trophy appears where Start game was. A tap within 0.7 s of starting is the second half of
   a double tap. Missing or future start times never block the button. */
export function tapIsEcho(m, now) {
  const age = now - m.startedAt;
  return age >= 0 && age < 700;
}
