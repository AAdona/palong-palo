import { useState, useRef, useEffect, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { Settings, History, Volume2, VolumeX, Sun, Moon, Monitor } from 'lucide-react';
import * as E from '../js/engine';
import { load, key, nextMatch, toReveal, undoStep, keepUndo, applyUndo, sheetStands } from './model';
import { Context, IconButton, Toast } from './ui';
import { unlock, play, notifyTurn } from './sound';
import { useCloud } from './useCloud';
import Setup from './Setup';
import { Artwork } from './Artwork';
import Reveal from './Reveal';
import Launch from './Launch';
import './style.css';

const Live = lazy(() => import('./Live'));
const Sheets = lazy(() => import('./Sheets'));
function initial() {
  try {
    return load(localStorage);
  } catch {
    return { ...load({ getItem: () => null }), readError: true };
  }
}
function App() {
  const [d, setState] = useState(initial);
  // Syncing can bring in a change between two taps, so actions start from here and not from `d`.
  const latest = useRef(d);
  function setData(next) {
    latest.current = next;
    setState(next);
  }
  const [theme, setMode] = useState(document.documentElement.dataset.theme);
  const [sheet, setSheet] = useState(null),
    [toast, setToast] = useState(null),
    [error, setError] = useState('');
  const [saveError, setSaveError] = useState(false);
  // The last game action. It outlives its toast: opened sheets and settings do not use it up.
  const [lastStep, setLastStep] = useState(null);
  const [reveal, setReveal] = useState(null);
  const [launch, setLaunch] = useState(() => {
    try {
      return !sessionStorage.getItem('pp.launched') && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });
  function launched() {
    setLaunch(false);
    try {
      sessionStorage.setItem('pp.launched', '1');
    } catch {
      /* The intro may show again next time. */
    }
  }
  const timer = useRef(),
    alertTimer = useRef(),
    lastFocus = useRef();
  const S = d.S,
    setup = d.view === 'setup',
    current = setup ? 'setup' : S.finished ? 'wrap' : 'live';
  const turn = nextMatch(S, d.me);
  useEffect(() => {
    if (d.readError) return;
    try {
      localStorage.setItem(key, JSON.stringify(d));
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  }, [d]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [current]);
  function setTheme(value) {
    setMode(value);
    document.documentElement.dataset.theme = value;
    try {
      localStorage.setItem('electric.theme', value);
    } catch {
      setSaveError(true);
    }
    play('tap', d);
  }
  function message(text, undo) {
    clearTimeout(timer.current);
    setToast({ text, undo });
    timer.current = setTimeout(() => setToast(null), 4500);
  }
  function fail(text) {
    if (document.querySelector('dialog[open]')) setError(text);
    else message(text);
    play('error', d);
  }
  function open(type, props = {}) {
    if (!sheet) lastFocus.current = document.activeElement;
    setError('');
    setToast(null);
    setSheet({ type, ...props });
    play('tap', d);
  }
  function close() {
    setSheet(null);
    setError('');
    requestAnimationFrame(() => {
      if (lastFocus.current?.isConnected) lastFocus.current.focus({ preventScroll: true });
      else document.querySelector('h1')?.focus({ preventScroll: true });
    });
  }
  function undoLast(step = lastStep) {
    if (!step) return;
    clearTimeout(alertTimer.current);
    setReveal(null);
    setData(applyUndo(latest.current, step));
    setLastStep(null);
    play('undo', d);
    message('Undone: ' + step.text);
  }
  const confirm = (title, body, label, run) => open('confirm', { title, body, label, run });
  /* Returns whether the change was made. */
  function act(change, text = '', cue = 'tap', keep = false, undo = false) {
    const d = latest.current,
      a = structuredClone(d);
    try {
      change(a);
    } catch (e) {
      fail(e.message);
      return false;
    }
    const step = undo ? undoStep(d, a, text) : keepUndo(lastStep, d, a);
    setData(a);
    setLastStep(step);
    setError('');
    const dialogStays = keep && document.querySelector('dialog[open]');
    if (!keep && document.querySelector('dialog[open]')) close();
    // Reveal what the engine just made. The state above is already final; this is display only.
    const fresh = toReveal(d, a);
    const pref = a.reveal ?? 'full';
    if (fresh.length && pref !== 'off') {
      const calm = pref === 'compact' || dialogStays || matchMedia('(prefers-reduced-motion: reduce)').matches;
      setReveal({
        id: fresh.map((m) => m.id).join(),
        mode: calm ? 'compact' : 'full',
        matches: fresh.map((m) => ({ id: m.id, a: m.a, b: m.b, label: E.courtLabel(a.S, m.c) })),
      });
    }
    let notice = text;
    const next = nextMatch(a.S, a.me);
    const assigned = next && next.id !== turn?.id && d.me === a.me;
    if (assigned) {
      const body = a.me + ', you’re up next on Court ' + E.courtLabel(a.S, next.c) + '!';
      if (a.notify) notifyTurn(body);
      notice = body;
    }
    if (notice) message(notice, undo ? () => undoLast(step) : null);
    else setToast(null);
    if (!a.sound || cue === 'start') clearTimeout(alertTimer.current);
    if (cue && !(assigned && cue === 'next')) play(cue, a);
    const newQueue = a.S?.matches.some(
      (m) => !m.done && !m.started && !S?.matches.some((x) => x.id === m.id),
    );
    if (assigned || (newQueue && cue !== 'next' && !a.me)) {
      clearTimeout(alertTimer.current);
      alertTimer.current = setTimeout(() => play(assigned ? 'turn' : 'next', a), cue === 'end' ? 560 : 125);
    }
    return true;
  }
  const cloud = useCloud({
    latest,
    data: d,
    message,
    fail,
    // A change from another phone. It is not a tap here: no sound, no reveal, and Undo ends if it is out of date.
    commit(next) {
      const before = latest.current,
        step = keepUndo(lastStep, before, next);
      if (lastStep && !step) {
        setLastStep(null);
        setToast((t) => t && { ...t, undo: null });
      }
      if (sheet && !sheetStands(sheet, before.S, next.S)) close();
      setData(next);
    },
    ask(kind) {
      if (document.querySelector('dialog[open]') && sheet?.type !== 'settings')
        message('Your account needs an answer. Open Settings when you’re ready.');
      else open(kind === 'account' ? 'account' : 'session');
    },
  });
  const edit = (fn, text, cue = 'tap', keep = false) => act((a) => fn(a.S), text, cue, keep, true);
  const ThemeIcon = { system: Monitor, dark: Moon, light: Sun }[theme];
  return (
    <Context.Provider
      value={{
        d,
        S,
        act,
        edit,
        open,
        close,
        sheet,
        error,
        fail,
        confirm,
        message,
        theme,
        setTheme,
        toast,
        lastStep,
        undoLast,
        cloud,
      }}
    >
      <header>
        <div className="wrap row">
          <div className="brand">
            <img src="/mark.svg" alt="" />
            PALONG<span>PALO</span>
          </div>
          <button className="history ml-auto" onClick={() => open('history')} aria-label="Saved results">
            <History />
            <span>Saved results</span>
          </button>
          <div className="divider" />
          <IconButton
            label={d.sound ? 'Mute sounds' : 'Enable sounds'}
            onClick={() =>
              act(
                (a) => {
                  a.sound = !a.sound;
                },
                d.sound ? 'Sound off' : 'Sound on',
              )
            }
          >
            {d.sound ? <Volume2 /> : <VolumeX />}
          </IconButton>
          <IconButton
            label={'Theme: ' + theme + '. Change theme'}
            onClick={() => setTheme({ dark: 'light', light: 'system', system: 'dark' }[theme])}
          >
            <ThemeIcon />
          </IconButton>
          <IconButton label="Settings" onClick={() => open('settings')}>
            <Settings />
          </IconButton>
        </div>
      </header>
      <motion.main
        key={current}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="wrap"
      >
        {(d.readError || saveError) && (
          <p role="alert" className="error">
            Device storage unavailable. Changes won’t be saved. Export your results before leaving.
          </p>
        )}
        {setup ? (
          <>
            <div className="intro">
              <div>
                <h1 tabIndex={-1}>
                  Session setup<span>.</span>
                </h1>
                <p>Pick your players and set up the courts.</p>
              </div>
              <Artwork />
            </div>
            <Setup saveError={saveError} />
          </>
        ) : (
          <Suspense fallback={<div className="skeleton" />}>
            <Live turn={turn} />
          </Suspense>
        )}
      </motion.main>
      {sheet && (
        <Suspense fallback={<div className="skeleton" />}>
          <Sheets key={sheet.type} />
        </Suspense>
      )}
      <AnimatePresence>
        {reveal && <Reveal key={reveal.id} reveal={reveal} dismiss={() => setReveal(null)} />}
      </AnimatePresence>
      {/* Always mounted, so screen readers hear each reveal. */}
      <p className="sr-only" role="status">
        {reveal?.matches
          .map((m) => 'Court ' + m.label + ': ' + m.a.join(' and ') + ' versus ' + m.b.join(' and '))
          .join('. ')}
      </p>
      <AnimatePresence>{launch && <Launch done={launched} />}</AnimatePresence>
      <div className="toast-host" role="status">
        {!sheet && <Toast />}
      </div>
    </Context.Provider>
  );
}
for (const event of ['pointerdown', 'keydown', 'click'])
  document.addEventListener(event, unlock, { capture: true });
createRoot(document.getElementById('app')).render(
  <MotionConfig reducedMotion="user" transition={{ duration: 0.23 }}>
    <App />
  </MotionConfig>,
);
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(() => {});
