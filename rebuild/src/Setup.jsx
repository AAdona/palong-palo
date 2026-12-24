import { useState } from 'react';
import {
  Users,
  ClipboardList,
  UserPlus,
  ArrowRight,
  Pencil,
  Timer,
  Armchair,
  Play,
  CircleCheck,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useApp, IconButton, CourtIcon, RosterPick, Toggle, Stepper } from './ui';
import { courtLabels, newGame } from './model';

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
            onFocus={(e) => e.target.select()}
            onChange={(e) => change(values.map((v, j) => (j === i ? e.target.value.replace(/\D/g, '') : v)))}
          />
        </label>
      ))}
    </div>
  );
}
export default function Setup({ saveError }) {
  const { d, act, open, confirm } = useApp();
  const { roster, picked, cfg, S } = d;
  const [labels, setLabels] = useState(cfg.labels);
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
          'This replaces the current schedule. Logged winners stay in saved results.',
          'Start new session',
          generate,
        )
      : generate();
  return (
    <>
      {S && (
        <button
          className="resume row mb-4"
          onClick={() =>
            act((a) => {
              a.view = 'schedule';
            })
          }
        >
          <Play size={18} />
          {S.finished ? 'Return to podium' : 'Resume session'}
          <ArrowRight />
        </button>
      )}
      {S && !S.finished && (
        <p className="mb-4">
          This screen sets up your next session. To change the one in progress, resume it and use Players or
          the court settings.
        </p>
      )}
      <div className="setup">
        <section className="panel players">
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
                    a.picked = n === roster.length ? [] : [...roster];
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
          <motion.div layout className="picks">
            {roster.map((name) => {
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
          </motion.div>
          {!roster.length && <p className="empty">Add at least four players for doubles.</p>}
          <div className="picks mt-4">
            <button className="secondary" onClick={() => open('add')}>
              <UserPlus /> Add player
            </button>
            <button className="secondary" onClick={() => open('paste')}>
              <ClipboardList /> Paste list
            </button>
          </div>
        </section>
        <section className="panel settings">
          <h2 className="heading">
            <CourtIcon /> Courts
          </h2>
          <h3>Number of courts</h3>
          <div className="options">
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
          <h3 className="mt-5">Court numbers</h3>
          <Numbers values={labels.slice(0, count)} change={update} />
          <h3 className="mt-5">Match by level</h3>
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
          <button className="link self-start" disabled={!roster.length} onClick={() => open('roster')}>
            Set player levels
          </button>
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
        </section>
      </div>
      {!saveError && !d.readError && (
        <p className="foot">
          <CircleCheck size={15} /> Changes saved on this device
        </p>
      )}
    </>
  );
}
