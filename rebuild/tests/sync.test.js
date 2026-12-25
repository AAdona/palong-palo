import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import Archive from '../js/history.js';
import * as Fees from '../js/fees.js';
import * as M from '../src/model.js';
import { whyNot, combine, rename, claim, currentName } from '../src/names.js';
import { createSync, pack, unpack } from '../src/sync.js';

const { load, key, newGame, setLevel, archiveCurrent, defaults, undoStep, keepUndo, applyUndo, sheetStands, everyone } = M;

/* A pretend cloud with the same promises as the real one: transactions, whole documents, one space per user. */
function fakeCloud() {
  const users = new Map();
  let line = Promise.resolve();
  const cloud = {
    users,
    offline: false,
    writes: 0,
    during: null,
    dropReply: false,
    transact(uid, work) {
      const go = async () => {
        if (cloud.offline) throw Object.assign(Error('offline'), { code: 'unavailable' });
        const docs = users.get(uid) ?? {};
        const next = { ...docs };
        const out = await work({
          read: async (part) => docs[part] ?? null,
          write: (part, value) => {
            next[part] = value;
            cloud.writes++;
          },
        });
        users.set(uid, next);
        await cloud.during?.();
        if (cloud.dropReply) {
          cloud.dropReply = false;
          throw Object.assign(Error('lost'), { code: 'deadline-exceeded' });
        }
        return out;
      };
      return (line = line.catch(() => {}).then(go));
    },
    remove: async (uid) => void users.delete(uid),
    signOut: async () => {},
  };
  return cloud;
}
const fresh = () => load({ getItem: () => null });
function phone(cloud, data = fresh()) {
  const p = { data, asked: [], notes: [], status: null };
  p.sync = createSync({
    cloud,
    get: () => p.data,
    commit: (d) => (p.data = d),
    onStatus: (s) => (p.status = s),
    onAsk: (kind) => p.asked.push(kind),
    onGone: () => p.notes.push('gone'),
  });
  p.edit = (fn) => {
    const d = structuredClone(p.data);
    fn(d);
    p.data = d;
  };
  p.go = async (uid = 'u1') => {
    if (!p.sync.user) await p.sync.attach({ uid });
    else await p.sync.run();
  };
  /* What a reload does: only what was saved survives. */
  p.reload = () => (p.data = load({ getItem: (k) => (k === key ? JSON.stringify(p.data) : null) }));
  return p;
}
const playGames = (d, n) => {
  for (let i = 0; i < n; i++) {
    const m = d.S.matches.find((x) => !x.done);
    E.startMatch(d.S, m.id);
    E.setResult(d.S, m.id, i % 2 ? 'b' : 'a');
    E.fill(d.S);
  }
};
const games = (d) => Archive.allSessions(d.history, d.S).reduce((n, s) => n + s.matches.length, 0);
const rec = (id, n = 1, names = ['Ana', 'Ben', 'Cy', 'Dee'], created = 1) => ({
  id,
  created,
  matches: Array.from({ length: n }, (_, r) => ({ r, c: 1, a: [names[0], names[1]], b: [names[2], names[3]], w: 'a' })),
});
/* Two phones already sharing one account, with two saved sessions. */
async function pair() {
  const cloud = fakeCloud();
  const a = phone(cloud);
  a.edit((d) => (d.history = [rec('s1', 2), rec('s2', 3, undefined, 2)]));
  await a.go();
  const b = phone(cloud);
  await b.go();
  return { cloud, a, b };
}

test('what is packed comes back the same, and is small', async () => {
  const list = Array.from({ length: 300 }, (_, i) => rec('session-' + i, 40, undefined, i));
  const bytes = await pack(list);
  assert.deepEqual(await unpack(bytes), list);
  assert.ok(bytes.length < 200000, 'packed ' + bytes.length);
});
test('first sign-in saves this phone, and a new phone gets everything', async () => {
  const cloud = fakeCloud();
  const a = phone(cloud);
  a.edit((d) => {
    d.roster = ['Zoe', 'Yan', 'Xia', 'Wes', 'Vic'];
    d.picked = ['Zoe', 'Yan', 'Xia', 'Wes'];
    setLevel(d, 'Zoe', 'newbie');
    d.cfg.courts = 1;
    newGame(d);
    playGames(d, 2);
    d.history = [rec('s1')];
    d.me = 'Zoe';
    d.sound = false;
  });
  await a.go();
  assert.equal(a.status.phase, 'synced');
  const b = phone(cloud);
  await b.go();
  assert.deepEqual(b.data.roster, a.data.roster, 'the starter names on a new phone are not added');
  assert.deepEqual(b.data.picked, a.data.picked);
  assert.deepEqual(b.data.levels, { Zoe: 'newbie' });
  assert.equal(b.data.cfg.courts, 1);
  assert.deepEqual(b.data.S, a.data.S);
  assert.deepEqual(b.data.history, a.data.history);
  assert.deepEqual([b.data.me, b.data.sound, b.data.view], ['', true, 'setup'], 'device settings stay per device');
  assert.deepEqual(b.asked, []);
});
test('first sign-in with data on both sides combines them', async () => {
  const cloud = fakeCloud();
  const a = phone(cloud);
  a.edit((d) => {
    d.roster = ['Zoe', 'Yan'];
    d.picked = ['Zoe'];
    d.history = [rec('s1', 5), rec('s2', 1, undefined, 2)];
    setLevel(d, 'Zoe', 'newbie');
  });
  await a.go();
  const b = phone(cloud);
  b.edit((d) => {
    d.roster = [...d.roster, 'Kim', 'zoe'];
    d.picked = d.roster;
    d.history = [rec('s1', 2), rec('s3', 1, ['Gelay', 'Ben', 'Cy', 'Dee'], 3)];
    setLevel(d, 'Kim', 'beginner');
  });
  await b.go();
  assert.deepEqual(b.data.history.map((s) => [s.id, s.matches.length]), [['s1', 5], ['s2', 1], ['s3', 1]]);
  assert.deepEqual([...b.data.roster].sort(), ['Gelay', 'Kim', 'Yan', 'Zoe'], 'added names and a starter who has played; no double Zoe');
  assert.deepEqual(b.data.levels, { Zoe: 'newbie', Kim: 'beginner' });
  await a.go();
  assert.deepEqual(a.data.history, b.data.history);
  assert.deepEqual(a.data.roster, b.data.roster);
});
test('cleared results stay cleared on every phone', async () => {
  const { a, b } = await pair();
  a.edit((d) => (d.history = []));
  await a.go();
  await b.go();
  assert.deepEqual(b.data.history, []);
  await a.go();
  assert.deepEqual(a.data.history, []);
});
test('results added on another phone survive a clear that did not know about them', async () => {
  const { a, b } = await pair();
  a.edit((d) => (d.history = []));
  b.edit((d) => (d.history = [...d.history, rec('s9', 4, undefined, 9)]));
  await b.go();
  await a.go();
  await b.go();
  assert.deepEqual(a.data.history.map((s) => s.id), ['s9']);
  assert.deepEqual(b.data.history, a.data.history);
});
test('removed players stay removed, and additions on both phones are kept', async () => {
  const { a, b } = await pair();
  a.edit((d) => {
    d.roster = d.roster.filter((n) => n !== 'JJ').concat('Ann');
    d.picked = d.roster;
  });
  b.edit((d) => (d.roster = [...d.roster, 'Bea']));
  await a.go();
  await b.go();
  await a.go();
  for (const p of [a, b]) {
    assert.ok(!p.data.roster.includes('JJ') && !p.data.picked.includes('JJ'));
    assert.ok(p.data.roster.includes('Ann') && p.data.roster.includes('Bea'));
  }
  assert.deepEqual(a.data.roster, b.data.roster);
});
test('a rename and a corrected winner reach saved results on the other phone', async () => {
  const { a, b } = await pair();
  a.edit((d) => {
    d.roster = [...d.roster, 'Ana'];
    rename(d, 'Ana', 'Anna');
    d.history[1].matches[0].w = 'b';
  });
  await a.go();
  await b.go();
  assert.ok(b.data.roster.includes('Anna') && !b.data.roster.includes('Ana'));
  assert.equal(b.data.history[0].matches[0].a[0], 'Anna');
  assert.equal(b.data.history[1].matches[0].w, 'b');
});
test('level changes on both phones are combined', async () => {
  const { a, b } = await pair();
  a.edit((d) => setLevel(d, 'Adi', 'newbie'));
  b.edit((d) => setLevel(d, 'Gelo', 'beginner'));
  await a.go();
  await b.go();
  await a.go();
  assert.deepEqual(a.data.levels, { Adi: 'newbie', Gelo: 'beginner' });
  assert.deepEqual(b.data.levels, a.data.levels);
});
test('offline changes wait, then sync', async () => {
  const { cloud, a, b } = await pair();
  cloud.offline = true;
  a.edit(newGame);
  a.edit((d) => playGames(d, 3));
  await a.go();
  assert.equal(a.status.phase, 'waiting');
  a.reload();
  cloud.offline = false;
  await a.go();
  assert.equal(a.status.phase, 'synced');
  await b.go();
  assert.deepEqual(b.data.S, a.data.S);
});
test('a game finished while syncing is not lost', async () => {
  const { cloud, a, b } = await pair();
  a.edit(newGame);
  cloud.during = () => {
    cloud.during = null;
    a.edit((d) => playGames(d, 1));
  };
  await a.go();
  assert.equal(games(a.data), 6);
  await a.go();
  await b.go();
  assert.equal(games(b.data), 6);
});
test('a reply lost on weak Wi-Fi does not turn one phone against itself', async () => {
  for (const reload of [false, true]) {
    const { cloud, a, b } = await pair();
    a.edit(newGame);
    for (let i = 0; i < 3; i++) {
      cloud.dropReply = true;
      await a.go();
      assert.equal(a.status.phase, 'waiting');
      if (reload) a.reload();
      a.edit((d) => playGames(d, 1));
    }
    await a.go();
    assert.deepEqual([a.asked, a.status.phase, games(a.data)], [[], 'synced', 8]);
    await b.go();
    assert.deepEqual(b.data.S, a.data.S);
  }
});
test('a lost reply that had brought in changes from another phone does not remove them', async () => {
  const { cloud, a, b } = await pair();
  b.edit((d) => {
    d.history = [...d.history, rec('s3', 1, undefined, 3)];
    d.roster = [...d.roster, 'Bea'];
  });
  await b.go();
  a.edit((d) => (d.roster = [...d.roster, 'Ann']));
  cloud.dropReply = true;
  await a.go();
  a.edit((d) => (d.roster = [...d.roster, 'Abe']));
  await a.go();
  await b.go();
  for (const p of [a, b]) {
    assert.equal(p.data.history.length, 3);
    assert.ok(['Ann', 'Abe', 'Bea'].every((n) => p.data.roster.includes(n)));
  }
});
test('a level changed on one phone and a game logged on the other combine without a question', async () => {
  const { a, b } = await pair();
  a.edit(newGame);
  await a.go();
  await b.go();
  a.edit((d) => setLevel(d, 'Adi', 'newbie'));
  b.edit((d) => playGames(d, 1));
  await a.go();
  await b.go();
  await a.go();
  assert.deepEqual([a.asked, b.asked], [[], []]);
  for (const p of [a, b]) assert.deepEqual([games(p.data), p.data.S.levels], [6, { Adi: 'newbie' }]);
});
test('two phones that changed the same session are asked, and nothing is written until then', async () => {
  const { cloud, a, b } = await pair();
  a.edit(newGame);
  await a.go();
  await b.go();
  a.edit((d) => playGames(d, 3));
  b.edit((d) => playGames(d, 1));
  await a.go();
  const before = cloud.writes;
  await b.go();
  assert.deepEqual(b.asked, ['session']);
  assert.equal(b.status.phase, 'choose');
  assert.deepEqual([b.status.local.games, b.status.remote.games], [1, 3]);
  assert.equal(cloud.writes, before);
  await b.go();
  assert.deepEqual(b.asked, ['session'], 'asked once');
  await b.sync.choose('remote');
  assert.equal(games(b.data), 8);
  assert.equal(b.status.phase, 'synced');
});
test('what was last agreed does not move when the current session is changed', async () => {
  const { a } = await pair();
  a.edit(newGame);
  await a.go();
  const agreed = JSON.stringify(a.data.cloud.base);
  a.edit((d) => playGames(d, 1));
  assert.equal(JSON.stringify(a.data.cloud.base), agreed);
});
test('choosing between two different sessions keeps the results of the other one', async () => {
  for (const keep of ['local', 'remote']) {
    const cloud = fakeCloud();
    const a = phone(cloud);
    a.edit(newGame);
    a.edit((d) => playGames(d, 4));
    await a.go();
    const b = phone(cloud);
    b.edit(newGame);
    b.edit((d) => playGames(d, 2));
    const mine = b.data.S.id;
    await b.go();
    assert.deepEqual(b.asked, ['session']);
    await b.sync.choose(keep);
    assert.equal(b.data.S.id, keep === 'local' ? mine : a.data.S.id);
    assert.equal(games(b.data), 6, keep);
    await a.go();
    assert.equal(games(a.data), 6, keep);
    assert.deepEqual(a.data.S, b.data.S);
  }
});
test('a finished session gives way to one in progress, without a question', async () => {
  const cloud = fakeCloud();
  const a = phone(cloud);
  a.edit(newGame);
  a.edit((d) => {
    playGames(d, 2);
    E.finishSession(d.S);
    archiveCurrent(d);
  });
  await a.go();
  const b = phone(cloud);
  b.edit(newGame);
  const mine = b.data.S.id;
  await b.go();
  assert.deepEqual(b.asked, []);
  assert.equal(b.data.S.id, mine);
  assert.equal(games(b.data), 2);
});
test('a session discarded on one phone closes on the other, which goes back to setup', async () => {
  const { a, b } = await pair();
  a.edit(newGame);
  await a.go();
  await b.go();
  b.edit((d) => (d.view = 'schedule'));
  a.edit((d) => {
    d.S = null;
    d.view = 'setup';
  });
  await a.go();
  await b.go();
  assert.deepEqual([b.data.S, b.data.view], [null, 'setup']);
});
test('deleting the cloud copy leaves other phones as they are and stops their syncing', async () => {
  const { cloud, a, b } = await pair();
  await a.sync.erase();
  assert.equal(cloud.users.size, 0);
  assert.equal(a.data.history.length, 2);
  await a.sync.run();
  assert.equal(cloud.users.size, 0, 'the phone that deleted it does not upload again');
  const before = structuredClone(b.data.history);
  await b.go();
  assert.deepEqual(b.notes, ['gone']);
  assert.deepEqual(b.data.history, before);
  await b.sync.run();
  assert.equal(cloud.users.size, 0);
});
test('a phone that missed a delete and a new start does not treat the gap as removals', async () => {
  const { a, b, cloud } = await pair();
  await a.sync.erase();
  const c = phone(cloud);
  c.edit((d) => (d.history = [rec('new')]));
  await c.go();
  for (let i = 0; i < 6; i++) {
    c.edit((d) => (d.cfg.courts = 1 + (i % 4)));
    await c.go();
  }
  await b.go();
  assert.deepEqual(b.data.history.map((s) => s.id).sort(), ['new', 's1', 's2']);
});
test('a missing or damaged half of the cloud copy is an error, never an empty account', async () => {
  const { cloud, b } = await pair();
  const docs = cloud.users.get('u1');
  cloud.users.set('u1', { state: { ...docs.state, hist: docs.state.hist + 1, rev: docs.state.rev + 1 } });
  await b.go();
  assert.equal(b.status.phase, 'failed');
  assert.equal(b.data.history.length, 2);
  cloud.users.set('u1', { ...docs, state: { ...docs.state, rev: docs.state.rev + 1, data: new Uint8Array([1, 2, 3]) } });
  await b.go();
  assert.equal(b.status.phase, 'failed');
  assert.equal(b.data.roster.length, defaults.length);
  cloud.users.set('u1', { ...docs, state: { ...docs.state, v: 2 } });
  await b.go();
  assert.match(b.status.why, /update/i);
});
test('another account on the same phone is asked about first', async () => {
  for (const answer of ['add', 'replace', 'cancel']) {
    const { cloud } = await pair();
    const other = phone(cloud);
    other.edit((d) => {
      d.roster = ['Omar', 'Pia'];
      d.picked = [];
      d.history = [rec('o1')];
    });
    await other.go('u2');
    const p = phone(cloud);
    await p.go('u1');
    await p.sync.detach();
    const writes = cloud.writes;
    await p.sync.attach({ uid: 'u2' });
    assert.deepEqual(p.asked, ['account']);
    assert.equal(cloud.writes, writes, 'nothing moves before the answer');
    await p.sync.answer(answer);
    const ids = p.data.history.map((s) => s.id).sort();
    if (answer === 'add') assert.deepEqual(ids, ['o1', 's1', 's2']);
    if (answer === 'replace') assert.deepEqual([ids, p.data.roster], [['o1'], ['Omar', 'Pia']]);
    if (answer === 'cancel') assert.deepEqual([ids, p.sync.user, p.data.cloud.uid], [['s1', 's2'], null, 'u1']);
  }
});
test('signing out keeps the data, and signing in again picks up where it left off', async () => {
  const { a, b } = await pair();
  await a.sync.detach();
  assert.equal(a.data.history.length, 2);
  a.edit((d) => (d.history = d.history.filter((s) => s.id !== 's1')));
  b.edit((d) => (d.history = [...d.history, rec('s3', 1, undefined, 3)]));
  await b.go();
  await a.go();
  assert.deepEqual(a.data.history.map((s) => s.id), ['s2', 's3']);
  assert.deepEqual(a.asked, []);
});
test('checking again with nothing new writes nothing and leaves the data untouched', async () => {
  const { cloud, a } = await pair();
  const before = a.data,
    writes = cloud.writes;
  await a.go();
  a.edit((d) => (d.volume = 10));
  await a.go();
  assert.equal(cloud.writes, writes);
  await a.go();
  assert.deepEqual({ ...a.data, volume: before.volume }, before);
});
test('a change from another phone ends an Undo that would bring back an old session', async () => {
  const { a, b } = await pair();
  a.edit(newGame);
  await a.go();
  await b.go();
  const before = structuredClone(b.data);
  b.edit((d) => playGames(d, 1));
  const step = undoStep(before, b.data, 'x');
  await b.go();
  assert.equal(keepUndo(step, b.data, b.data), step);
  a.edit(() => {});
  await a.go();
  a.edit((d) => playGames(d, 1));
  await a.go();
  const now = b.data;
  await b.go();
  assert.equal(keepUndo(step, now, b.data), null);
});
test('several phones changing things in any order end up the same, with no results lost', async () => {
  let seed = 5;
  const rnd = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let round = 0; round < 12; round++) {
    const cloud = fakeCloud();
    const phones = [phone(cloud), phone(cloud), phone(cloud)];
    for (const p of phones) await p.go();
    const added = new Set();
    for (let i = 0; i < 40; i++) {
      const p = phones[rnd(3)];
      const what = rnd(6);
      cloud.offline = rnd(4) === 0;
      if (what === 0) {
        const id = 'r' + round + '-' + i;
        added.add(id);
        p.edit((d) => (d.history = [...d.history, rec(id, 1 + rnd(4), undefined, i)]));
      } else if (what === 1) p.edit((d) => (d.roster = [...d.roster, 'N' + i]));
      else if (what === 2) p.edit((d) => setLevel(d, d.roster[rnd(d.roster.length)], ['newbie', 'beginner', ''][rnd(3)]));
      else if (what === 3) p.reload();
      else await p.go();
    }
    cloud.offline = false;
    for (let i = 0; i < 2; i++) for (const p of phones) await p.go();
    for (const p of phones) {
      assert.deepEqual(new Set(p.data.history.map((s) => s.id)), added);
      assert.deepEqual([p.data.roster, p.data.levels], [phones[0].data.roster, phones[0].data.levels]);
      assert.equal(p.status.phase, 'synced');
    }
  }
});

/* ---------- two names of one person ---------- */
const night = (id, name, results, created) => ({
  id,
  created,
  matches: [...results].map((r, i) => ({ r: i, c: 1, a: [name, 'Ana'], b: ['Ben', 'Cy'], w: r === 'W' ? 'a' : 'b' })),
});
/* Gelay 3-1 and Gelai 2-2, on two phones that share an account. */
async function twoNames(more = () => {}) {
  const cloud = fakeCloud();
  const a = phone(cloud);
  a.edit((d) => {
    d.roster = ['Gelay', 'Gelai', 'Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal'];
    d.picked = ['Gelai', 'Ana', 'Ben', 'Cy', 'Dee'];
    d.cfg.courts = 1;
    d.history = [night('s1', 'Gelay', 'WWWL', 1), night('s2', 'Gelai', 'WLWL', 2)];
    more(d);
  });
  await a.go();
  const b = phone(cloud);
  await b.go();
  return { cloud, a, b };
}
const merge = (p) => p.edit((d) => combine(d, 'Gelai', 'Gelay'));
const standing = (p, name) => {
  const all = Archive.computeStats(Archive.allSessions(p.data.history, p.data.S)).players;
  const one = all.find((x) => x.name === name);
  return one && one.w + '-' + one.l;
};
const syncAll = async (...phones) => {
  for (let i = 0; i < 2; i++) for (const p of phones) await p.go();
};
/* The same numbers on every run. */
const random = (seed) => (n) => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) % n;
};
/* Every phone has the same data, nobody has two places, and nothing is left to send. */
async function agree(cloud, ...phones) {
  const writes = cloud.writes;
  for (const p of phones) {
    await p.go();
    assert.equal(p.status.phase, 'synced');
    for (const f of ['roster', 'picked', 'levels', 'aliases', 'fees', 'history', 'S'])
      assert.deepEqual(p.data[f], phones[0].data[f], f + ' differs');
    const open = p.data.S?.matches.filter((m) => !m.done).flatMap((m) => [...m.a, ...m.b]) ?? [];
    assert.equal(new Set(open).size, open.length, 'somebody has two places');
    assert.ok(p.data.picked.every((n) => p.data.roster.includes(n)));
  }
  assert.equal(cloud.writes, writes, 'still writing with nothing new');
}

test('two players combined on one phone are one on a phone that was offline', async () => {
  for (const first of ['a', 'b']) {
    const { cloud, a, b } = await twoNames();
    merge(a);
    b.edit((d) => {
      d.me = 'Gelai';
      setLevel(d, 'Gelai', 'newbie');
      d.history = [...d.history, night('s3', 'Gelai', 'W', 3)];
      d.roster = [...d.roster, 'Ivy'];
    });
    b.reload();
    await (first === 'a' ? syncAll(a, b) : syncAll(b, a));
    for (const p of [a, b]) {
      assert.equal(standing(p, 'Gelay'), '6-3', first);
      assert.ok(!everyone(p.data).includes('Gelai'), first);
      assert.deepEqual([p.data.levels, p.data.picked[0]], [{ Gelay: 'newbie' }, 'Gelay']);
      assert.ok(p.data.roster.includes('Ivy'));
    }
    assert.equal(b.data.me, 'Gelay');
    assert.deepEqual([a.asked, b.asked], [[], []]);
    await agree(cloud, a, b);
  }
});
test('games logged under the old name in the same session follow, without a question', async () => {
  for (const first of ['a', 'b']) {
    const { cloud, a, b } = await twoNames(newGame);
    merge(a);
    b.edit((d) => playGames(d, 3));
    await (first === 'a' ? syncAll(a, b) : syncAll(b, a));
    assert.deepEqual([a.asked, b.asked, games(a.data)], [[], [], 11], first);
    assert.ok(a.data.S.active.includes('Gelay') && !everyone(a.data).includes('Gelai'));
    await agree(cloud, a, b);
  }
});
test('undoing a combine brings both names back on every phone', async () => {
  const { cloud, a, b } = await twoNames(newGame);
  const before = a.data;
  merge(a);
  const step = undoStep(before, a.data, 'x');
  await syncAll(a, b);
  assert.equal(standing(b, 'Gelay'), '5-3');
  a.data = applyUndo(a.data, step);
  b.edit((d) => (d.roster = [...d.roster, 'Ivy']));
  await syncAll(b, a);
  for (const p of [a, b]) assert.deepEqual([standing(p, 'Gelay'), standing(p, 'Gelai'), p.data.aliases], ['3-1', '2-2', {}]);
  assert.ok(b.data.roster.includes('Gelai') && b.data.S.active.includes('Gelai'));
  await agree(cloud, a, b);
});
test('two phones that combined the same names in opposite ways end up with the last one', async () => {
  for (const [atA, atB] of [[1, 2], [2, 1], [1, 1]])
    for (const first of ['a', 'b']) {
      const { cloud, a, b } = await twoNames(newGame);
      a.edit((d) => (combine(d, 'Gelai', 'Gelay'), (d.aliases.gelai.at = atA)));
      b.edit((d) => (combine(d, 'Gelay', 'Gelai'), (d.aliases.gelay.at = atB)));
      await (first === 'a' ? syncAll(a, b) : syncAll(b, a));
      const kept = everyone(a.data).filter((n) => /^Gela/.test(n));
      assert.equal(kept.length, 1);
      if (atA !== atB) assert.equal(kept[0], atA > atB ? 'Gelay' : 'Gelai');
      assert.equal(standing(b, kept[0]), '5-3');
      await agree(cloud, a, b);
    }
});
test('a reply lost while combining does not turn the phone against itself', async () => {
  for (const reload of [false, true]) {
    const { cloud, a, b } = await twoNames(newGame);
    merge(a);
    for (let i = 0; i < 2; i++) {
      cloud.dropReply = true;
      await a.go();
      assert.equal(a.status.phase, 'waiting');
      if (reload) a.reload();
      a.edit((d) => playGames(d, 1));
    }
    await syncAll(a, b);
    assert.deepEqual([a.asked, b.asked, games(b.data)], [[], [], 10]);
    await agree(cloud, a, b);
  }
});
test('someone new who gets the old name stays a separate player', async () => {
  const { cloud, a, b } = await twoNames();
  merge(a);
  await syncAll(a, b);
  b.edit((d) => {
    claim(d, 'Gelai');
    d.roster = [...d.roster, 'Gelai'];
    d.history = [...d.history, night('s3', 'Gelai', 'L', 3)];
  });
  a.edit((d) => (d.history = [...d.history, night('s4', 'Gelay', 'W', 4)]));
  await syncAll(b, a);
  for (const p of [a, b]) assert.deepEqual([standing(p, 'Gelay'), standing(p, 'Gelai')], ['6-3', '0-1']);
  await agree(cloud, a, b);
});
test('names combined in one account do not touch another account', async () => {
  const { cloud, a } = await twoNames();
  merge(a);
  await a.go();
  const other = phone(cloud);
  other.edit((d) => {
    d.roster = ['Gelai', 'Omar'];
    d.picked = [];
    d.history = [night('o1', 'Gelai', 'W', 1)];
  });
  await other.go('u2');
  await a.sync.detach();
  await a.sync.attach({ uid: 'u2' });
  await a.sync.answer('replace');
  assert.deepEqual([a.data.roster, a.data.aliases, standing(a, 'Gelai')], [['Gelai', 'Omar'], {}, '1-0']);
});
test('a saved game with both names is kept as it is', async () => {
  const { cloud, a, b } = await twoNames();
  merge(a);
  const odd = night('s3', 'Gelai', 'WL', 3);
  odd.matches[1].b = ['Gelay', 'Cy'];
  b.edit((d) => (d.history = [...d.history, odd]));
  await syncAll(a, b);
  for (const p of [a, b]) {
    assert.deepEqual(p.data.history[2], odd);
    assert.equal(games(p.data), 10);
    assert.deepEqual(p.data.roster.filter((n) => /^Gela/.test(n)), ['Gelay']);
  }
  await agree(cloud, a, b);
});
/* A session where each name is on a different court, both waiting. */
const twoCourts = (d) => {
  d.picked = d.roster;
  d.cfg.courts = 2;
  newGame(d);
  const places = [['Gelay', 'Ana', 'Ben', 'Cy'], ['Gelai', 'Dee', 'Eli', 'Fay']];
  d.S.matches.forEach((m, i) => ((m.a = places[i].slice(0, 2)), (m.b = places[i].slice(2))));
};
test('both names on court on the other phone: they become one when a game ends', async () => {
  const { cloud, a, b } = await twoNames(twoCourts);
  merge(a);
  await a.go();
  b.edit((d) => d.S.matches.forEach((m) => E.startMatch(d.S, m.id)));
  await b.go();
  assert.deepEqual(b.asked, ['session'], 'both phones changed the matches');
  await b.sync.choose('local');
  assert.deepEqual(b.data.S.matches.map((m) => m.a[0]), ['Gelay', 'Gelai'], 'the games on court go on');
  assert.ok(!b.data.roster.includes('Gelai'));
  await agree(cloud, a, b);
  b.edit((d) => (E.setResult(d.S, d.S.matches[0].id, 'a'), E.fill(d.S)));
  await syncAll(b, a);
  for (const p of [a, b]) assert.ok(!everyone(p.data).includes('Gelai'));
  assert.equal(standing(a, 'Gelay'), '6-3');
  await agree(cloud, a, b);
});
test('a player who gets two places through a combine on another phone keeps one', async () => {
  // Only Gelay is in a match when the names are combined. Later both are, on the phone that does not know.
  const { cloud, a, b } = await twoNames((d) => {
    twoCourts(d);
    d.S.matches[1].a[0] = 'Gus';
  });
  merge(a);
  b.edit((d) => (d.S.matches[1].a[0] = 'Gelai'));
  await syncAll(a, b);
  assert.deepEqual([a.asked, b.asked], [[], []]);
  assert.deepEqual(a.data.S.matches[0].a, ['Gelay', 'Ana']);
  assert.ok(!everyone(a.data).includes('Gelai'));
  await agree(cloud, a, b);
});
test('combining or logging a game while a sync is running loses nothing', async () => {
  const one = await twoNames(newGame);
  one.a.edit((d) => (d.roster = [...d.roster, 'Ivy']));
  one.cloud.during = () => {
    one.cloud.during = null;
    merge(one.a);
  };
  await syncAll(one.a, one.b);
  assert.equal(standing(one.b, 'Gelay'), '5-3');
  await agree(one.cloud, one.a, one.b);
  const two = await twoNames(newGame);
  merge(two.a);
  await two.a.go();
  two.cloud.during = () => {
    two.cloud.during = null;
    two.b.edit((d) => playGames(d, 2));
  };
  await syncAll(two.b, two.a);
  assert.deepEqual([two.b.asked, games(two.a.data)], [[], 10]);
  assert.ok(!everyone(two.b.data).includes('Gelai'));
  await agree(two.cloud, two.a, two.b);
});
test('players keep the order they were picked in on every phone', async () => {
  const { cloud, a, b } = await twoNames();
  a.edit((d) => (d.picked = ['Hal', 'Ana', 'Gelay']));
  await syncAll(a, b);
  assert.deepEqual(b.data.picked, ['Hal', 'Ana', 'Gelay']);
  b.reload();
  b.edit((d) => (d.picked = [...d.picked, 'Ben']));
  await syncAll(b, a);
  assert.deepEqual(a.data.picked, ['Hal', 'Ana', 'Gelay', 'Ben']);
  await agree(cloud, a, b);
});
test('phones that combine, undo, add and play in any order end up the same, with no game lost', async () => {
  const rnd = random(3);
  const seen = { combine: 0, undo: 0, claim: 0, session: 0, asked: 0 };
  for (let round = 0; round < 20; round++) {
    const cloud = fakeCloud();
    const phones = [phone(cloud), phone(cloud), phone(cloud)];
    for (const p of phones) await p.go();
    const added = new Map();
    for (let i = 0; i < 45; i++) {
      const p = phones[rnd(3)],
        what = rnd(12),
        any = (list) => list[rnd(list.length)];
      cloud.offline = rnd(4) === 0;
      if (what < 3) {
        if (p.data.roster.length < 4) continue;
        // A night with whoever this phone knows, also names that another phone has combined by now.
        const names = [];
        while (names.length < 4) names.push(any(p.data.roster.filter((n) => !names.includes(n))));
        const night = rec('r' + round + '-' + i, 1 + rnd(4), names, i);
        added.set(night.id, night.matches.map((m) => m.w));
        p.edit((d) => (d.history = Archive.upsert(d.history, night)));
      } else if (what < 5) {
        const from = any(everyone(p.data)),
          to = any(p.data.roster);
        if (from === to || p.data.roster.length < 6 || whyNot(p.data, from, to)) continue;
        const before = p.data;
        p.edit((d) => combine(d, from, to));
        p.undo = { after: p.data, step: undoStep(before, p.data, 'x') };
        seen.combine++;
      } else if (what === 5 && p.undo) {
        if (keepUndo(p.undo.step, p.undo.after, p.data)) {
          p.data = applyUndo(p.data, p.undo.step);
          seen.undo++;
        }
        p.undo = null;
      } else if (what === 6) {
        const old = Object.keys(p.data.aliases)[0];
        if (!old || p.data.roster.some((n) => n.toLowerCase() === old)) continue;
        p.edit((d) => (claim(d, old), (d.roster = [...d.roster, E.capName(old)])));
        seen.claim++;
      } else if (what === 7 && round % 2) {
        p.edit((d) => (d.S ? playGames(d, Math.min(1, d.S.matches.filter((m) => !m.done).length)) : newGame(d)));
        seen.session++;
      } else if (what === 8) p.reload();
      else {
        await p.go();
        if (p.status.phase === 'choose') {
          seen.asked++;
          await p.sync.choose(any(['local', 'remote']));
        }
      }
    }
    cloud.offline = false;
    for (let i = 0; i < 3; i++)
      for (const p of phones) {
        await p.go();
        if (p.status.phase === 'choose') await p.sync.choose('local');
      }
    await agree(cloud, ...phones);
    const { data } = phones[0];
    for (const [id, winners] of added)
      assert.deepEqual(data.history.find((s) => s.id === id)?.matches.map((m) => m.w), winners, id + ' lost games');
    assert.equal(new Set(data.roster.map((n) => n.toLowerCase())).size, data.roster.length);
    for (const n of data.roster) assert.equal(currentName(data, n), n, 'an old name is back on the roster');
    for (const s of data.history) {
      assert.deepEqual(Archive.validateRecord(s), s, 'a record that would not load');
      const teams = s.matches.map((m) => [...m.a, ...m.b].map((n) => n.toLowerCase()));
      for (const n of new Set(teams.flat())) {
        const now = currentName(data, n).toLowerCase();
        const met = teams.some((all) => all.includes(n) && all.includes(now));
        assert.ok(now === n || met, n + ' should have been replaced');
      }
    }
  }
  assert.ok(Object.values(seen).every((n) => n > 3), JSON.stringify(seen));
});
test('an open sheet closes when another phone changes what it is about', () => {
  const before = fresh();
  newGame(before);
  const m = before.S.matches[0],
    [name] = m.a;
  const after = structuredClone(before);
  const stands = (sheet, d = after) => sheetStands(sheet, before, d);
  for (const sheet of [{ type: 'players' }, { type: 'court', slot: 2 }, { type: 'result', id: m.id }, { type: 'swap', name }])
    assert.ok(stands(sheet), sheet.type + ' stays when nothing changed');
  E.startMatch(after.S, m.id);
  E.setResult(after.S, m.id, 'a');
  E.fill(after.S);
  assert.ok(stands({ type: 'players' }));
  assert.ok(!stands({ type: 'result', id: m.id }) && !stands({ type: 'swap', name }));
  after.S.courts.length = 1;
  after.S.matches = after.S.matches.filter((x) => x.id !== m.id);
  assert.ok(!stands({ type: 'court', slot: 2 }) && !stands({ type: 'result', id: m.id }));
  const gone = { ...after, S: null, roster: before.roster.filter((n) => n !== 'Adi') };
  for (const type of ['players', 'courts', 'confirm', 'details']) assert.ok(!stands({ type }, gone), type);
  for (const type of ['settings', 'history', 'add']) assert.ok(stands({ type }, gone), type);
  // Removed from the roster on the other phone.
  assert.ok(stands({ type: 'rename', name: 'Gelo' }, gone) && !stands({ type: 'rename', name: 'Adi' }, gone));
});

/* ---------- fees ---------- */
const prices = { court: 200, price: 120, used: 4, ext: 1, extRate: 450, charge: 320 };
const set = (d, values) => Object.entries(values).forEach(([k, v]) => Fees.set(d.fees, k, v));
const amounts = (p) => Object.fromEntries(Object.keys(prices).map((k) => [k, p.data.fees[k]]));
/* What the app before there were fees does with the account: it keeps only the parts it knows. */
async function savedByOlderApp(cloud, change = () => {}, uid = 'u1') {
  const docs = cloud.users.get(uid),
    state = await unpack(docs.state.data);
  delete state.fees;
  change(state);
  docs.state = { ...docs.state, rev: docs.state.rev + 1, data: await pack(state) };
}
test('prices reach the other phone, and a new phone never replaces them with the standard ones', async () => {
  const cloud = fakeCloud(),
    a = phone(cloud);
  a.edit((d) => set(d, prices));
  await a.go();
  const b = phone(cloud);
  await b.go();
  assert.deepEqual(amounts(b), prices);
  await agree(cloud, a, b);
  assert.deepEqual(amounts(a), prices);
});
test('different prices changed on two phones are both kept', async () => {
  const { cloud, a, b } = await pair();
  a.edit((d) => set(d, { court: 210 }));
  b.edit((d) => set(d, { charge: 350, used: 3 }));
  await a.go();
  await b.go();
  await agree(cloud, a, b);
  assert.deepEqual(amounts(a), { ...Fees.DEFAULTS, court: 210, charge: 350, used: 3 });
});
test('of the same price changed on two phones the last one counts, whichever syncs first', async () => {
  for (const first of ['a', 'b']) {
    const { cloud, a, b } = await pair();
    a.edit((d) => set(d, { court: 210 }));
    b.edit((d) => set(d, { court: 220 }));
    b.edit((d) => (d.fees.at.court = a.data.fees.at.court + 5));
    const [x, y] = first === 'a' ? [a, b] : [b, a];
    await x.go();
    await y.go();
    await agree(cloud, a, b);
    assert.equal(a.data.fees.court, 220, 'first ' + first);
  }
});
test('a phone whose clock is ahead does not hold on to its price', async () => {
  const { cloud, a, b } = await pair();
  a.edit((d) => {
    set(d, { court: 210 });
    d.fees.at.court += 9e9;
  });
  await a.go();
  await b.go();
  b.edit((d) => set(d, { court: 220 }));
  await b.go();
  await agree(cloud, a, b);
  assert.equal(a.data.fees.court, 220);
});
test('a phone with the app from before fees does not lose them', async () => {
  const { cloud, a, b } = await pair();
  a.edit((d) => set(d, prices));
  await a.go();
  await savedByOlderApp(cloud, (s) => s.roster.push('Omar'));
  a.edit((d) => set(d, { used: 5 }));
  await a.go();
  assert.deepEqual(amounts(a), { ...prices, used: 5 });
  assert.ok(a.data.roster.includes('Omar'), 'its other changes count');
  await agree(cloud, a, b);
  // Nobody changed the fees here: they still come back into the account.
  await savedByOlderApp(cloud);
  await b.go();
  await agree(cloud, a, b);
  assert.deepEqual(amounts(b), { ...prices, used: 5 });
});
test('a phone that has not seen the last price does not bring back the one before', async () => {
  const { cloud, a, b } = await pair();
  a.edit((d) => set(d, { charge: 320 }));
  await a.go();
  await b.go();
  a.edit((d) => set(d, { charge: 350 }));
  await a.go();
  await savedByOlderApp(cloud);
  await b.go();
  await a.go();
  await b.go();
  await agree(cloud, a, b);
  assert.equal(b.data.fees.charge, 350);
});
test('a phone that gets the update right after it left the fees out does not bring back the standard prices', async () => {
  const { cloud, a, b } = await pair();
  a.edit((d) => set(d, prices));
  await a.go();
  // The other one still had the old app. It syncs, and is then opened with the new one.
  await savedByOlderApp(cloud);
  b.edit((d) => {
    delete d.fees;
    d.cloud.base = { ...d.cloud.base, state: JSON.stringify({ ...JSON.parse(d.cloud.base.state), fees: undefined }) };
  });
  b.reload();
  await b.go();
  await a.go();
  await b.go();
  await agree(cloud, a, b);
  assert.deepEqual(amounts(a), prices);
});
test('prices from the original app count more than the standard ones, and less than what was set since', async () => {
  const cloud = fakeCloud(),
    a = phone(cloud),
    old = { 'monday-doubles.v1': JSON.stringify({ fee: { court: 200, charge: 280, used: 9 } }) },
    b = phone(cloud, load({ getItem: (k) => old[k] ?? null }));
  await a.go();
  await b.go();
  await a.go();
  await agree(cloud, a, b);
  assert.deepEqual(amounts(a), { ...Fees.DEFAULTS, court: 200, charge: 280 });
  a.edit((d) => set(d, { charge: 300 }));
  await a.go();
  const c = phone(cloud, load({ getItem: (k) => old[k] ?? null }));
  await c.go();
  await agree(cloud, a, b, c);
  assert.deepEqual(amounts(c), { ...Fees.DEFAULTS, court: 200, charge: 300 });
});
test('what was used belongs to its session: a new one on the other phone starts at nothing', async () => {
  for (const first of ['a', 'b'])
    for (const older of [false, true]) {
      const { cloud, a, b } = await pair();
      a.edit((d) => {
        newGame(d);
        playGames(d, 2);
        set(d, { used: 5, ext: 1, court: 200 });
      });
      await a.go();
      await b.go();
      b.edit((d) => newGame(d));
      // One phone counts one more in the old session after the other has started the next.
      a.edit((d) => set(d, { used: 6 }));
      a.edit((d) => (d.fees.at.used += 5));
      const used = () => ['used', 'ext', 'court'].map((k) => a.data.fees[k]);
      if (older) {
        await savedByOlderApp(cloud, (s) => (s.S = b.data.S));
        await a.go();
        assert.equal(a.data.S.id, b.data.S.id);
        assert.deepEqual(used(), [0, 0, 200]);
        continue;
      }
      const [x, y] = first === 'a' ? [a, b] : [b, a];
      await x.go();
      await y.go();
      await agree(cloud, a, b);
      assert.deepEqual(used(), [0, 0, 200], 'first ' + first);
    }
});
test('discarding a session on one phone keeps the prices', async () => {
  const { cloud, a, b } = await pair();
  a.edit((d) => {
    newGame(d);
    set(d, { used: 2, court: 200 });
  });
  await a.go();
  await b.go();
  b.edit((d) => Object.assign(d, { S: null, view: 'setup' }));
  a.edit((d) => set(d, { charge: 350 }));
  await b.go();
  await a.go();
  await agree(cloud, a, b);
  assert.deepEqual([a.data.S, a.data.fees.court, a.data.fees.charge], [null, 200, 350]);
});
test('replacing this phone with the account replaces its prices too', async () => {
  const cloud = fakeCloud(),
    a = phone(cloud),
    b = phone(cloud);
  a.edit((d) => set(d, prices));
  await a.go('u1');
  b.edit((d) => set(d, { charge: 500 }));
  await b.go('u2');
  await b.sync.detach();
  await b.sync.attach({ uid: 'u1' });
  assert.deepEqual(b.asked, ['account']);
  await b.sync.answer('replace');
  assert.deepEqual(amounts(b), prices);
});
