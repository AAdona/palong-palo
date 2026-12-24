import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../js/engine.js';
import { undoStep, keepUndo, applyUndo } from '../src/model.js';

const data = () => ({
  sound: true,
  roster: ['P1', 'P2'],
  S: E.newSession({ courts: 2, labels: ['1', '2'] }, Array.from({ length: 10 }, (_, i) => 'P' + (i + 1))),
});
const change = (d, fn) => {
  const next = structuredClone(d);
  fn(next);
  return next;
};
const start = (slot) => (d) => E.startMatch(d.S, E.pendingOn(d.S, slot).id);

test('undo puts back the game action and keeps a setting changed after it', () => {
  const before = data();
  const started = change(before, start(1));
  const step = undoStep(before, started, 'Court 1 started');
  const muted = change(started, (d) => (d.sound = false));
  assert.equal(keepUndo(step, started, muted), step, 'muting does not use up the undo');
  const back = applyUndo(muted, step);
  assert.deepEqual(back.S, before.S);
  assert.equal(back.sound, false);
  assert.equal(step.text, 'Court 1 started');
});
test('undo is dropped once something else changes the same data', () => {
  const before = data();
  const started = change(before, start(1));
  const step = undoStep(before, started, 'Court 1 started');
  const renamed = change(started, (d) => E.renameInSession(d.S, 'P1', 'Amy'));
  assert.equal(keepUndo(step, started, renamed), null);
  assert.equal(keepUndo(null, started, renamed), null);
});
test('undoing a late arrival also removes them from the roster', () => {
  const before = data();
  const joined = change(before, (d) => {
    d.roster.push('Late');
    E.playerIn(d.S, 'Late');
  });
  const back = applyUndo(joined, undoStep(before, joined, 'Late added'));
  assert.deepEqual(back.roster, ['P1', 'P2']);
  assert.ok(!E.allNames(back.S).includes('Late'));
});
test('no animation shares a name with one of Tailwind’s, which would replace it', () => {
  const names = (file) =>
    [...fs.readFileSync(new URL(file, import.meta.url), 'utf8').matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]);
  const theirs = names('../node_modules/tailwindcss/theme.css');
  assert.ok(theirs.length, 'found Tailwind’s animations');
  assert.deepEqual(names('../src/style.css').filter((n) => theirs.includes(n)), []);
});
