import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import {
  Users,
  ClipboardList,
  UserPlus,
  ArrowRight,
  Pencil,
  Timer,
  Armchair,
  Play,
} from 'lucide-react';
import { useApp, Screen, Box, Tabs, IconButton, CourtIcon, RosterPick, Toggle, Stepper, selectAll, MOVE } from './ui';
import { Artwork } from './Artwork';
import { courtLabels, newGame, pickedFirst } from './model';

export function Numbers({ values, change }) {
  return (
    <div className="numbers">
      {values.map((value, i) => (
        <label key={i}>
          <span>Court {i + 1}</span>
          <input
            aria-label={'Court ' + (i + 1) + ' number'}
            inputMode="numeric"
            value={value}
            maxLength={2}
            onFocus={selectAll}
            onChange={(e) => change(values.map((v, j) => (j === i ? e.target.value.replace(/\D/g, '') : v)))}
          />
        </label>
      ))}
    </div>
  );
}
/* The list follows the selection once nobody has tapped or scrolled for a moment and no finger is down, so
   it never moves under one. A tap that comes while the tiles are moving would hit the wrong one and does nothing. */
const QUIET = 400;
function useOrder({ roster, picked }) {
  const want = pickedFirst(roster, picked),
    [shown, setShown] = useState(want),
    list = useRef(),
    now = useRef({ held: 0 }).current;
  now.want = want;
  const settle = () => {
    clearTimeout(now.timer);
    if (now.held) return;
    now.timer = setTimeout(() => {
      now.focus = list.current.contains(document.activeElement) && document.activeElement;
      setShown((old) => (old.join('\n') === now.want.join('\n') ? old : now.want));
    }, QUIET);
  };
  useEffect(settle, [want.join('\n')]);
  useEffect(() => {
    const touch = (e) => {
      if (e.type !== 'scroll') now.held = e.touches ? e.touches.length : +(e.type === 'mousedown');
      settle();
    };
    // Android reports a finger that scrolls as gone, so scrolling counts too.
    const events = ['touchstart', 'touchend', 'touchcancel', 'mousedown', 'mouseup', 'scroll'];
    for (const name of events) addEventListener(name, touch, { capture: true, passive: true });
    return () => {
      for (const name of events) removeEventListener(name, touch, { capture: true });
      clearTimeout(now.timer);
    };
  }, []);
  useLayoutEffect(() => {
    if (!now.ready) return void (now.ready = true);
    // A tile that changes places in the page loses the keyboard focus.
    if (now.focus && now.focus.isConnected) now.focus.focus({ preventScroll: true });
    const { style } = list.current;
    style.pointerEvents = 'none';
    const done = setTimeout(() => (style.pointerEvents = ''), MOVE);
    return () => {
      clearTimeout(done);
      style.pointerEvents = '';
    };
  }, [shown]);
  // Someone who was just added or removed is right at once, only the place comes later.
  return [list, [...shown.filter((n) => roster.includes(n)), ...want.filter((n) => !shown.includes(n))]];
}
export default function Setup() {
  const { d, act, open, confirm } = useApp();
  const { roster, picked, cfg, S } = d;
  const [labels, setLabels] = useState(cfg.labels),
    [tab, setTab] = useState('players');
  const [list, players] = useOrder(d);
  const n = picked.length,
    count = cfg.courts,
    used = Math.min(Math.floor(n / 4), count),
    leveled = picked.filter((name) => d.levels[name]).length;
  const setCfg = (patch) => act((a) => Object.assign(a.cfg, patch));
  const update = (arr) => {
    const next = [...arr, ...labels.slice(arr.length)];
    setLabels(next);
    try {
      setCfg({ labels: [...courtLabels(arr), ...next.slice(arr.length)] });
    } catch {
      /* Keep incomplete numbers editable. */
    }
  };
  function generate() {
    try {
      courtLabels(labels.slice(0, count));
    } catch {
      // The number to put right is there. The message says what is wrong with it.
      setTab('courts');
    }
    act(
      (a) => {
        a.cfg.labels = [...courtLabels(labels.slice(0, count)), ...labels.slice(count)];
        newGame(a);
      },
      'Session ready',
      'next',
    );
  }
  const start = () =>
    S
      ? confirm(
          'Start a new session?',
          'This replaces the current schedule. Logged winners stay in the standings.',
          'Start new session',
          generate,
        )
      : generate();
  return (
    <Screen
      bar={
        <div className="start-area">
          <div className="summary">
            <span>
              <CourtIcon />
              <b>{used * 4}</b> on court
            </span>
            <span>
              <Armchair />
              <b>{n - used * 4}</b> resting
            </span>
            <button className="link" onClick={() => open('fees')}>
              Fees and sobra
            </button>
          </div>
          <button className="primary" onClick={start} disabled={n < 4}>
            {n < 4 ? (
              'Select at least 4 players'
            ) : (
              <>
                Start session <ArrowRight />
              </>
            )}
          </button>
        </div>
      }
    >
      <div className="intro setup-title">
        <div>
          <h1 tabIndex={-1}>
            Session setup<span>.</span>
          </h1>
          <p>{S && !S.finished ? 'This sets up your next session.' : 'Pick your players and set up the courts.'}</p>
        </div>
        {S ? (
          <button
            className="resume"
            onClick={() =>
              act((a) => {
                a.view = 'schedule';
              })
            }
          >
            <Play size={18} />
            {S.finished ? 'Return to podium' : 'Resume session'}
          </button>
        ) : (
          <Artwork />
        )}
      </div>
      <Tabs
        value={tab}
        change={setTab}
        items={[
          ['players', 'Players', n],
          ['courts', 'Courts', count],
        ]}
      />
      <div className="setup">
        <section className={'panel players' + (tab === 'players' ? '' : ' off')}>
          <div className="row heading">
            <h2>
              <Users /> Players
            </h2>
            <span className="counter">{n} selected</span>
            <button
              className="link ml-auto"
              disabled={!roster.length}
              onClick={() =>
                act(
                  (a) => {
                    a.picked = n === roster.length ? [] : pickedFirst(a.roster, a.picked);
                  },
                  '',
                  n === roster.length ? 'leave' : 'join',
                )
              }
            >
              {n === roster.length ? 'Clear all' : 'Select all'}
            </button>
            <IconButton label="Edit roster" onClick={() => open('roster')}>
              <Pencil size={17} />
            </IconButton>
          </div>
          <Box ref={list} className="picks">
            {players.map((name) => {
              const selected = picked.includes(name);
              return (
                <RosterPick
                  key={name}
                  name={name}
                  level={d.levels[name]}
                  selected={selected}
                  action={() =>
                    act(
                      (a) => {
                        a.picked = selected ? a.picked.filter((x) => x !== name) : a.picked.concat(name);
                      },
                      '',
                      selected ? 'leave' : 'join',
                    )
                  }
                />
              );
            })}
            {!roster.length && <p className="empty">Add at least four players for doubles.</p>}
          </Box>
          <div className="adders">
            <button className="secondary" onClick={() => open('add')}>
              <UserPlus /> Add player
            </button>
            <button className="secondary" onClick={() => open('paste')}>
              <ClipboardList /> Paste list
            </button>
          </div>
        </section>
        <section className={'panel settings' + (tab === 'courts' ? '' : ' off')}>
          <div className="row heading">
            <h2>
              <CourtIcon /> Courts
            </h2>
            <div className="options" role="group" aria-label="Number of courts">
              {[1, 2, 3, 4, 5].map((i) => (
                <button
                  key={i}
                  aria-label={i + ' court' + (i > 1 ? 's' : '')}
                  aria-pressed={count === i}
                  onClick={() => setCfg({ courts: i })}
                >
                  {i}
                </button>
              ))}
            </div>
          </div>
          <Box className="inner">
            <h3>Court numbers</h3>
            <Numbers values={labels.slice(0, count)} change={update} />
            <div className="row titled">
              <h3>Match by level</h3>
              <button className="link" disabled={!roster.length} onClick={() => open('roster')}>
                Set player levels
              </button>
            </div>
            <div className="options words" role="group" aria-label="Match by level">
              {[
                ['off', 'Off'],
                ['even', 'Even teams'],
                ['similar', 'Similar levels'],
              ].map(([v, text]) => (
                <button key={v} aria-pressed={cfg.match === v} onClick={() => setCfg({ match: v })}>
                  {text}
                </button>
              ))}
            </div>
            {cfg.match !== 'off' && (
              <small className="mt-2">
                {leveled
                  ? {
                      even: 'Makes the two teams as equal as it can.',
                      similar: 'Puts players of the same level together when it can.',
                    }[cfg.match] +
                    ' ' +
                    leveled +
                    ' of ' +
                    n +
                    ' selected players have a level.'
                  : 'Works once your players have levels.'}
              </small>
            )}
            <div className="timer-option row">
              <Timer />
              <div className="mr-auto">
                <b>Match timer</b>
                <small>{cfg.minutes ? 'Minutes per match' : 'Optional countdown'}</small>
              </div>
              {cfg.minutes > 0 && (
                <Stepper
                  value={cfg.minutes}
                  min={1}
                  max={99}
                  label="minutes"
                  change={(minutes) => setCfg({ minutes })}
                />
              )}
              <Toggle
                label="Match timer"
                on={!!cfg.minutes}
                action={() => setCfg({ minutes: cfg.minutes ? 0 : 15 })}
              />
            </div>
          </Box>
        </section>
      </div>
    </Screen>
  );
}
