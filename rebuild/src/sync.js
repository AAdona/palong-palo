/* Keeps this phone and the signed-in account the same. No Firebase and no DOM here.

   The phone's own copy is always the working copy. `d.cloud` remembers what both sides last agreed
   on: { uid, on, base }. Comparing each side with that base shows who changed what, so something
   removed here is not mistaken for something the other phone never had. It is saved together with
   the data it describes, so the two can never be out of step, and as text, so that a change to the
   current session can never reach into it.

   The account holds two documents. `state` has the players, levels, courts and current session;
   `history` has the saved results. `state.hist` is the version of `history` it belongs with. */
import * as E from '../js/engine.js';
import Archive from '../js/history.js';
import * as Fees from '../js/fees.js';
import { load, key, defaults } from './model.js';
import { currentName, follow, followRecords, onePlaceEach } from './names.js';

const FORMAT = 1;
const MAX_BYTES = 900000;
const FIELDS = ['roster', 'picked', 'levels', 'cfg', 'S', 'aliases', 'fees'];
const blank = () => load({ getItem: () => null });
const plain = (v) => JSON.parse(JSON.stringify(v));

/* The same text for the same data, whatever order its keys were added in. */
const sorted = (_, v) =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
    : v;
const text = (v) => JSON.stringify(v ?? null, sorted);
const eq = (a, b) => a === b || text(a) === text(b);
function hash(str) {
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
const marks = (list) => Object.fromEntries(list.map((s) => [s.id, [s.matches.length, hash(text(s))]]));
const stateOf = (d) => plain(Object.fromEntries(FIELDS.map((f) => [f, d[f] ?? null])));

/* ---------- packing ---------- */
const through = async (bytes, stream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
export async function pack(value) {
  const bytes = await through(new TextEncoder().encode(JSON.stringify(value)), new CompressionStream('gzip'));
  if (bytes.length > MAX_BYTES) throw problem('too-big');
  return bytes;
}
export const unpack = async (bytes) =>
  JSON.parse(new TextDecoder().decode(await through(bytes, new DecompressionStream('gzip'))));
const problem = (code, extra) => Object.assign(Error(code), { code, ...extra });

/* ---------- merging ---------- */
/* A list of names, compared without upper and lower case. */
function mergeNames(base, local, remote) {
  const low = (list) => new Set(list.map((n) => n.toLowerCase()));
  const B = low(base),
    L = low(local),
    R = low(remote),
    seen = new Set();
  // The side that changed sets the order. The account's spelling is used unless it was changed here.
  const order = eq(local, base) ? [...remote, ...local] : [...local, ...remote];
  const spelling = new Map(remote.map((n) => [n.toLowerCase(), n]));
  for (const n of local) if (B.has(n.toLowerCase()) && !base.includes(n)) spelling.set(n.toLowerCase(), n);
  return order
    .filter((name) => {
      const n = name.toLowerCase();
      if (seen.has(n)) return false;
      seen.add(n);
      return (L.has(n) && R.has(n)) || !B.has(n);
    })
    .map((name) => spelling.get(name.toLowerCase()) ?? name);
}
const pick = (b, l, r) => (eq(l, b) ? r : l);
/* Names that were combined into another, one by one. Changed on both phones: if someone new got the name
   on one of them it is theirs, and otherwise the last combine counts. */
function mergeAliases(b, l, r) {
  const merged = [...new Set([...Object.keys(l), ...Object.keys(r)])].map((n) => {
    const [was, mine, theirs] = [b, l, r].map((x) => (Object.hasOwn(x, n) ? x[n] : null));
    if (eq(mine, was) || eq(theirs, was)) return [n, pick(was, mine, theirs)];
    return [n, mine && theirs && (mine.at < theirs.at ? theirs : mine)];
  });
  return untie(Object.fromEntries(merged.filter(([, x]) => x)));
}
/* Two phones can combine the same two names in opposite ways. The oldest step of such a circle is dropped. */
function untie(aliases) {
  for (const start of Object.keys(aliases).sort()) {
    const circle = [];
    let n = start;
    while (Object.hasOwn(aliases, n) && !circle.includes(n)) {
      circle.push(n);
      n = aliases[n].to.toLowerCase();
    }
    if (n !== start || !circle.length) continue;
    const [oldest] = circle.sort((x, y) => aliases[x].at - aliases[y].at || (x < y ? -1 : 1));
    const { [oldest]: _, ...rest } = aliases;
    return untie(rest);
  }
  return aliases;
}
/* Two copies of the current session cannot be mixed: players would be double booked. Returns the
   one to use, or `ask` when both changed. `spare` is a different session whose results must be kept. */
function mergeSession(b, l, r, keep) {
  // The session's copy of the levels is left out: `mergeState` sets it again.
  const alike = (x, y) => eq(x && { ...x, levels: null }, y && { ...y, levels: null });
  if (alike(l, r) || alike(r, b)) return { S: l };
  if (alike(l, b)) return { S: r };
  if (!l || !r) return { S: l ?? r };
  const other = l.id !== r.id;
  if (!keep && other && !!l.finished !== !!r.finished) keep = l.finished ? 'remote' : 'local';
  if (!keep) return { ask: { local: l, remote: r } };
  const [S, spare] = keep === 'local' ? [l, r] : [r, l];
  return { S, spare: other ? spare : null };
}
/* Of each price the last one that was set counts. Not compared with what they last agreed on: the app before
   there were fees leaves them out of the account, and then a phone that has not seen the last price yet would
   bring back the one before. What was used belongs to a session: it comes from the phone whose session is kept. */
function mergeFees(l, r, S) {
  const fees = { at: {} };
  for (const k of Object.keys(Fees.DEFAULTS)) {
    const mine =
      l.S?.id !== r.S?.id && Fees.COUNTS.includes(k)
        ? S?.id === l.S?.id
        : (l.fees.at[k] ?? 0) > (r.fees.at[k] ?? 0);
    const from = mine ? l.fees : r.fees;
    fees[k] = from[k];
    if (from.at[k]) fees.at[k] = from.at[k];
  }
  return fees;
}
function mergeState(b, l, r, keep) {
  // The app before names could be combined leaves `aliases` out, which says nothing about them.
  const was = b.aliases ?? {},
    aliases = mergeAliases(was, l.aliases ?? was, r.aliases ?? was);
  // With the same names on every side, a combine on one phone is not mistaken for a change to every game.
  [b, l, r] = [b, l, r].map((x) => follow(x, aliases));
  const { S, spare, ask } = mergeSession(b.S, l.S, r.S, keep);
  if (ask) return { ask };
  const roster = mergeNames(b.roster, l.roster, r.roster);
  const onRoster = new Map(roster.map((n) => [n.toLowerCase(), n]));
  const spelled = new Map([...(S ? E.allNames(S) : []), ...roster].map((n) => [n.toLowerCase(), n]));
  const [lb, ll, lr] = [b, l, r].map(
    (x) => new Map(Object.entries(x.levels).map(([n, level]) => [n.toLowerCase(), level])),
  );
  const levels = {};
  for (const [n, name] of spelled) {
    const level = pick(lb.get(n), ll.get(n), lr.get(n));
    if (level) levels[name] = level;
  }
  const state = {
    roster,
    picked: mergeNames(b.picked, l.picked, r.picked)
      .map((n) => onRoster.get(n.toLowerCase()))
      .filter(Boolean),
    levels,
    cfg: pick(b.cfg, l.cfg, r.cfg),
    S: S && !eq(S.levels ?? {}, levels) ? { ...S, levels } : S,
    aliases,
    fees: mergeFees(l, r, S),
  };
  if (S) onePlaceEach(state.S);
  return { state, spare };
}
function mergeHistory(base, local, remote) {
  const L = new Map(local.map((s) => [s.id, s])),
    R = new Map(remote.map((s) => [s.id, s]));
  const l = marks(local),
    r = marks(remote);
  const out = [];
  for (const id of new Set([...R.keys(), ...L.keys()])) {
    const b = Object.hasOwn(base, id) ? base[id] : null;
    if (!L.has(id) || !R.has(id)) {
      // Removed on one side. Games recorded since on the other side still count.
      const one = L.get(id) ?? R.get(id);
      if (!b || one.matches.length > b[0]) out.push(one);
    } else if (eq(l[id], b)) out.push(R.get(id));
    else if (eq(r[id], b)) out.push(L.get(id));
    else out.push(r[id][0] > l[id][0] ? R.get(id) : L.get(id));
  }
  return out.sort((x, y) => x.created - y.created || (x.id < y.id ? -1 : 1));
}
function keepResults(history, session) {
  const rec = session && Archive.compactSession(plain(session));
  return rec ? Archive.mergeSessions(history, [rec]).list : history;
}
/* Nothing agreed yet. Starter names nobody has used here are not this phone's own additions, so a
   new phone does not put them into an account that never had them, or had them removed. */
function startingPoint(d) {
  const used = new Set([
    ...Object.keys(d.levels),
    ...(d.S ? E.allNames(d.S) : []),
    ...d.history.flatMap((s) => s.matches.flatMap((m) => [...m.a, ...m.b])),
  ]);
  const idle = (n) => defaults.includes(n) && !used.has(n);
  return {
    ...stateOf(blank()),
    roster: d.roster.filter(idle),
    picked: d.picked.filter(idle),
  };
}

/* ---------- one sync ---------- */
/* Runs inside a transaction: read the account, combine, write back what changed. */
async function reconcile(tx, d, keep, sending) {
  const local = stateOf(d);
  const doc = await tx.read('state');
  let base = d.cloud.base;
  if (base && !doc) throw problem('gone');
  if (doc && doc.v !== FORMAT) throw problem('newer');
  // The account was deleted and started again since this phone last synced.
  if (base && doc.gen !== base.gen) base = null;
  // The last save arrived, but its reply did not: that is what both sides agreed on.
  const { sent } = d.cloud;
  if (sent && doc?.gen === sent.gen && doc.rev === sent.rev && doc.hist === sent.hist) {
    if (text(await unpack(doc.data)) === sent.state) base = sent;
  }
  let state = local,
    remote = null,
    spare = null;
  if (doc) {
    const saved = await unpack(doc.data);
    remote = stateOf(load({ getItem: (k) => (k === key ? JSON.stringify(saved) : null) }));
    if (!saved.aliases) remote.aliases = null;
    const merged = mergeState(base ? JSON.parse(base.state) : startingPoint(d), local, remote, keep);
    if (merged.ask) throw problem('ask', merged.ask);
    ({ state, spare } = merged);
  }
  const known = base?.history ?? {};
  let history = followRecords(d.history, state.aliases),
    version = doc?.hist ?? 0,
    changed = !doc;
  if (doc && (!base || spare || doc.hist !== base.hist || !eq(marks(history), known))) {
    const old = await tx.read('history');
    if (!old || old.rev !== doc.hist) throw problem('incomplete');
    if (old.v !== FORMAT) throw problem('newer');
    const theirs = Archive.cleanList(await unpack(old.data));
    history = followRecords(keepResults(mergeHistory(known, d.history, theirs), spare), state.aliases);
    changed = !eq(marks(history), marks(theirs));
  }
  if (changed) version++;
  const gen = doc?.gen ?? Archive.newId();
  const save = changed || !eq(state, remote);
  const rev = (doc?.rev ?? 0) + (save ? 1 : 0);
  const agreed = { gen, rev, hist: version, state: text(state), history: marks(history) };
  if (save) {
    const [a, b] = await Promise.all([pack(state), changed && pack(history)]);
    // Only when nothing new came in: until this sync ends, this phone does not have those changes.
    sending(eq(state, local) && eq(agreed.history, marks(d.history)) ? agreed : null);
    tx.write('state', { v: FORMAT, gen, rev, hist: version, data: a });
    if (changed) tx.write('history', { v: FORMAT, rev: version, data: b });
  }
  return { state, history, base: agreed };
}
/* Puts the result into the phone's data as it is now. Whatever was tapped while the sync was
   running is kept. Null when both changed the session: the next sync asks. */
function apply(before, now, out) {
  const merged = mergeState(stateOf(before), stateOf(now), out.state);
  if (merged.ask) return null;
  const { aliases } = merged.state;
  const results = keepResults(mergeHistory(marks(before.history), now.history, out.history), merged.spare);
  const history = followRecords(results, aliases);
  const next = { ...now, me: currentName({ aliases }, now.me), cloud: { ...now.cloud, base: out.base, sent: null } };
  for (const f of FIELDS) if (!eq(now[f], merged.state[f])) next[f] = merged.state[f];
  if (!eq(marks(now.history), marks(history))) next.history = history;
  if (!next.S) next.view = 'setup';
  return next;
}
const inStep = (d) =>
  !!d.cloud?.base && text(stateOf(d)) === d.cloud.base.state && eq(marks(d.history), d.cloud.base.history);

const LATER = ['unavailable', 'deadline-exceeded', 'aborted', 'cancelled', 'auth/network-request-failed'];
const WHY = {
  newer: 'This account was saved by a newer version of the app. Update the app to sync.',
  incomplete: 'The cloud copy looks incomplete. Nothing was changed on this phone.',
  'too-big':
    'There are too many saved results to sync. They are still safe on this phone. To sync again, clear the results in Standings.',
  'permission-denied': 'Google did not allow this. Sign out, then sign in again.',
  unauthenticated: 'Your sign-in has expired. Sign out, then sign in again.',
  'resource-exhausted': 'The free daily limit was reached. Syncing starts again tomorrow.',
};
const summary = (S) => ({
  games: S.matches.filter((m) => m.done && m.winner).length,
  players: E.allNames(S).length,
  created: S.created,
});

/* `cloud` is the account storage: transact(uid, work), remove(uid), signOut().
   `get` and `commit` read and replace the phone's data. */
export function createSync({ cloud, get, commit, onStatus, onAsk, onGone, online = () => true }) {
  let user = null,
    running = null,
    again = false,
    asking = null,
    timer;
  const status = (phase, extra = {}) => onStatus({ phase, ...extra });
  const mark = (change) => commit({ ...get(), cloud: change && { ...get().cloud, ...change } });

  async function once(keep) {
    const uid = user.uid,
      before = get();
    if (!online()) return status('waiting');
    status('saving');
    try {
      const out = await cloud.transact(uid, (tx) =>
        reconcile(tx, before, keep, (sent) => user?.uid === uid && mark({ sent })),
      );
      if (user?.uid !== uid) return;
      const now = get(),
        next = apply(before, now, out);
      if (!next) return void (again = true);
      const moved = next.cloud.base.rev !== now.cloud.base?.rev || next.cloud.base.gen !== now.cloud.base?.gen;
      const same = [...FIELDS, 'history', 'view', 'me'].every((k) => next[k] === now[k]);
      if (moved || !same || now.cloud.sent) commit(next);
      if (inStep(get())) status('synced');
      else again = true;
    } catch (e) {
      if (user?.uid !== uid) return;
      if (e.code === 'ask') {
        asking = 'session';
        status('choose', { local: summary(e.local), remote: summary(e.remote) });
        onAsk('session');
      } else if (e.code === 'gone') {
        await leave(null);
        onGone();
      } else if (LATER.includes(e.code) || !online()) status('waiting');
      else status('failed', { why: WHY[e.code] ?? 'Something went wrong. The app will try again.', error: e });
    }
  }
  /* One at a time. A call made while one is running leads to one more run afterwards. */
  function run(keep) {
    clearTimeout(timer);
    if (!user || asking) return Promise.resolve();
    if (running) {
      again = true;
      return running;
    }
    return (running = (async () => {
      let tries = 0;
      do {
        again = false;
        await once(keep);
        keep = undefined;
      } while (again && user && !asking && ++tries < 5);
      running = null;
      if (again && user && !asking) soon();
    })());
  }
  function soon(wait = 1500) {
    clearTimeout(timer);
    if (user && !asking) timer = setTimeout(run, wait);
  }
  async function leave(change) {
    user = asking = null;
    again = false;
    clearTimeout(timer);
    mark(change);
    status('off');
    await cloud.signOut();
  }
  function start(next) {
    user = next;
    asking = null;
    const same = get().cloud?.uid === next.uid;
    const { base = null, sent = null } = (same && get().cloud) || {};
    mark({ uid: next.uid, on: true, base, sent });
    return run();
  }
  return {
    get user() {
      return user;
    },
    run: () => run(),
    /* After a change on this phone. */
    changed() {
      // A sync that is running looks again by itself when it ends.
      if (!user || asking || running || inStep(get())) return;
      status(online() ? 'saving' : 'waiting');
      soon();
    },
    /* Someone signed in. */
    attach(next) {
      const last = get().cloud?.uid;
      if (last && last !== next.uid) {
        asking = 'account';
        user = next;
        status('choose-account', { unsaved: !inStep(get()) });
        onAsk('account');
        return Promise.resolve();
      }
      return start(next);
    },
    /* The phone has another account's data: 'add' it, 'replace' it, or 'cancel' signing in. */
    async answer(what) {
      const next = user;
      if (asking !== 'account') return;
      if (what === 'cancel') return leave({ on: false });
      if (what === 'replace') {
        const { roster, picked, levels, cfg, S, aliases, fees, history, view, me } = blank();
        commit({ ...get(), roster, picked, levels, cfg, S, aliases, fees, history, view, me });
      }
      return start(next);
    },
    choose(keep) {
      if (asking !== 'session') return Promise.resolve();
      asking = null;
      return run(keep);
    },
    detach: () => leave({ on: false }),
    /* Deletes the account's copy. This phone keeps everything and stops syncing. */
    async erase() {
      const who = user,
        busy = running;
      user = null;
      clearTimeout(timer);
      try {
        await busy;
        await cloud.remove(who.uid);
      } catch (e) {
        user = who;
        status('failed', { why: 'Your cloud data was not deleted. Check your connection and try again.' });
        throw e;
      }
      await leave(null);
    },
  };
}
