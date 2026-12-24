import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import Archive from '../js/history.js';
import { load, key, newGame, rename, setLevel, archiveCurrent, defaults, undoStep, keepUndo, sheetStands } from '../src/model.js';
import { createSync, pack, unpack } from '../src/sync.js';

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
