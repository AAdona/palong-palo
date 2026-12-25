import { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Shuffle,
  Plus,
  Trophy,
  Users,
  ChartNoAxesColumn,
  ListChecks,
  Play,
  Flag,
  Armchair,
  Crown,
  Copy,
  ChevronRight,
  Settings2,
  DoorOpen,
  DoorClosed,
  Undo2,
} from 'lucide-react';
import * as E from '../js/engine';
import { timeLeft, score, sides, glance, elapsed, clockText, waitingOnYou, tapIsEcho } from './model';
import { play } from './sound';
import {
  useApp,
  count,
  Screen,
  Box,
  Tabs,
  Mark,
  Avatar,
  Stepper,
  Confetti,
  IconButton,
  CourtIcon,
  CountUp,
} from './ui';

function Shuttle() {
  const field = useRef();
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return;
    const box = field.current;
    const [shadow, bird] = box.children;
    let x = 0.2,
      y = 0.6,
      flight,
      floor;
    function serve() {
      const w = box.clientWidth,
        h = box.clientHeight;
      const targetX = (x < 0.5 ? 0.68 : 0.06) + Math.random() * 0.26;
      const targetY = 0.28 + Math.random() * 0.59;
      const dx = (targetX - x) * w,
        dy = (targetY - y) * h;
      const lift = Math.min((y + targetY) * 0.4, 0.24) * h;
      const duration = 900 + Math.abs(targetX - x) * 650;
      const position = (t) => 'translate(' + (x * w + dx * t) + 'px,' + (y * h + dy * t) + 'px)';
      const frames = Array.from({ length: 17 }, (_, i) => {
        const t = i / 16;
        const angle = Math.atan2(dy - 4 * lift * (1 - 2 * t), dx) + Math.PI * 1.25;
        return {
          transform: position(t) + ' translateY(' + -4 * lift * t * (1 - t) + 'px) rotate(' + angle + 'rad)',
        };
      });
      floor = shadow.animate(
        [0, 0.5, 1].map((t) => ({ transform: position(t), opacity: t === 0.5 ? 0.13 : 0.38 })),
        duration,
      );
      flight = bird.animate(frames, duration);
      x = targetX;
      y = targetY;
      flight.onfinish = serve;
    }
    serve();
    return () => {
      flight.onfinish = null;
      flight.cancel();
      floor.cancel();
    };
  }, [reduced]);
  return (
    <div className="flight" ref={field} aria-hidden="true">
      <i />
      <Mark />
    </div>
  );
}

function Clock({ m }) {
  const { d, S } = useApp();
  const [now, setNow] = useState(Date.now);
  const left = timeLeft(m, S.minutes, now);
  const warned = useRef(!left);
  useEffect(() => {
    if (!left) {
      if (!warned.current) play('next', d);
      warned.current = true;
      return;
    }
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [!!left]);
  return (
    <span className={'clock ' + (left ? '' : 'expired')} role="timer">
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle
          cx="18"
          cy="18"
          r="15"
          pathLength="1"
          strokeDasharray="1"
          strokeDashoffset={1 - left / (S.minutes * 60)}
        />
      </svg>
      {left ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') : 'Time’s up'}
    </span>
  );
}
function Pair({ m, side, detail }) {
  const { S, edit, act, open, d } = useApp();
  const team = m[side],
    times = S.matches.filter(
      (x) => x !== m && (x.started || x.done) && sides.some((s) => team.every((n) => x[s].includes(n))),
    ).length;
  return (
    <div className="team">
      {team.map((name) => (
        <motion.button
          layout={detail ? false : 'position'}
          layoutId={detail ? undefined : 'player-' + name}
          key={name}
          className={name === d.me ? 'mine' : ''}
          onClick={() => open(m.started ? 'fix' : 'swap', { name, id: m.id })}
        >
          {name}
        </motion.button>
      ))}
      <small>{times ? 'Paired ' + times + '× before' : 'New pair'}</small>
      {m.points && (
        <div className="scorer">
          <motion.div
            key={m.points[side]}
            initial={{ rotateX: -80 }}
            animate={{ rotateX: 0 }}
            aria-live="polite"
          >
            {m.points[side]}
          </motion.div>
          <Stepper
            value={m.points[side]}
            min={0}
            max={Infinity}
            label={'score for ' + team.join(' and ')}
            change={(v) =>
              act(
                (a) => score(E.findMatch(a.S, m.id), side, v - m.points[side]),
                'Score updated',
                v > m.points[side] ? 'hit' : 'undo',
                'stay',
                true,
              )
            }
          />
        </div>
      )}
    </div>
  );
}
export function Court({ slot, detail }) {
  const { S, edit, act, open } = useApp();
  const m = E.pendingOn(S, slot),
    court = S.courts[slot - 1],
    playing = m?.started;
  const label = 'Court ' + court.label;
  const last = E.finished(S)
    .filter((game) => game.c === slot)
    .at(-1);
  const toggle = () =>
    edit((s) => E.setCourtOpen(s, slot, !court.open), label + (court.open ? ' closed' : ' opened'));
  return (
    <motion.article layout={detail ? false : 'position'} className="panel court">
      <div className="row mb-4">
        <h2>
          <CourtIcon />
          {label}
        </h2>
        <span className={'state ' + (playing ? 'playing' : m ? 'next' : '')}>
          {playing
            ? court.open
              ? 'Playing'
              : 'Last game'
            : m
              ? 'Up next'
              : court.open
                ? 'Waiting'
                : 'Closed'}
        </span>
        <span className="ml-auto" />
        {playing && S.minutes > 0 && m.startedAt && <Clock key={m.id} m={m} />}
        {!S.finished && S.courts.length > 1 && (
          <IconButton label={(court.open ? 'Close ' : 'Open ') + label} onClick={toggle}>
            {court.open ? <DoorClosed /> : <DoorOpen />}
          </IconButton>
        )}
      </div>
      {last && Date.now() - last.doneAt < 1400 && <Confetti key={last.id} />}
      <AnimatePresence initial={false}>
        {m ? (
          <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <div className={'field ' + (playing ? '' : 'upcoming')}>
              <Pair m={m} side="a" detail={detail} />
              <span className="vs">VS</span>
              <Pair m={m} side="b" detail={detail} />
              {playing && <Shuttle />}
            </div>
            <div className="row mt-4">
              {playing && !m.points && (
                <button
                  className="secondary"
                  onClick={() =>
                    act(
                      (a) => {
                        E.findMatch(a.S, m.id).points = { a: 0, b: 0 };
                      },
                      'Point scoring enabled',
                      'tap',
                      'stay',
                      true,
                    )
                  }
                >
                  <Plus /> Score
                </button>
              )}
              {playing ? (
                <button className="primary" onClick={() => open('result', { id: m.id })}>
                  <Trophy /> Pick winner
                </button>
              ) : (
                <button
                  className="primary"
                  onClick={() => edit((s) => E.startMatch(s, m.id), label + ' started', 'start')}
                >
                  <Play fill="currentColor" /> Start game
                </button>
              )}
            </div>
          </motion.div>
        ) : (
          <div key="idle" className="empty">
            {court.open ? 'Waiting for four free players' : 'Court closed'}
          </div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}

/* One shared 1 s tick for every clock on screen. Times are always computed from the saved
   start time, so backgrounding the app cannot make them drift. */
function useNow(active) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [active]);
  return now;
}
function Count({ value, label, tone = '' }) {
  return (
    <div className={'stat ' + tone}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.b
          key={value}
          initial={{ y: -14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 14, opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          {value}
        </motion.b>
      </AnimatePresence>
      <span>{label}</span>
    </div>
  );
}
function Glance() {
  const { S } = useApp(),
    g = glance(S);
  return (
    <section className="glance" aria-label="Session at a glance">
      <Count value={g.playing} label="Playing" tone="live" />
      <Count value={g.upNext} label="Up next" tone={g.upNext ? 'next' : ''} />
      <Count value={g.resting} label="Resting" />
      <Count value={g.away} label="Away" />
    </section>
  );
}
function RowName({ m, side, i }) {
  const { open, d } = useApp(),
    name = m[side][i];
  return (
    <motion.button
      layout="position"
      layoutId={'player-' + name}
      className={'who ' + side + (name === d.me ? ' mine' : '')}
      onClick={() => open(m.started ? 'fix' : 'swap', { name, id: m.id })}
      aria-label={name + (m.started ? ', correct who played' : ', rest or swap')}
    >
      <span>{name}</span>
    </motion.button>
  );
}
function CourtRow({ slot, now, index }) {
  const { S, d, edit, open } = useApp();
  const m = E.pendingOn(S, slot),
    court = S.courts[slot - 1],
    playing = !!m?.started,
    label = 'Court ' + court.label;
  const state = playing ? 'live' : m ? 'next' : court.open ? 'wait' : 'shut';
  const tag = { live: court.open ? 'LIVE' : 'LAST', next: 'READY', wait: 'WAIT', shut: 'SHUT' }[state];
  const last = E.finished(S)
    .filter((g) => g.c === slot)
    .at(-1);
  const justWon = last && last.winner && now - last.doneAt < 1800;
  const left = playing && S.minutes > 0 && m.startedAt ? timeLeft(m, S.minutes, now) : null;
  // Chime once when a countdown reaches zero here. A game already over time on load stays quiet.
  const was = useRef(left);
  useEffect(() => {
    if (was.current > 0 && left === 0) play('next', d);
    was.current = left;
  }, [left]);
  return (
    <motion.article
      layout="position"
      className={'crow ' + state}
      initial={{ opacity: 0, x: -14 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.42, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
      aria-label={label + ', ' + { live: 'playing', next: 'up next', wait: 'waiting for players', shut: 'closed' }[state]}
    >
      <button className="cnum" onClick={() => open('court', { slot })} aria-label={'Open ' + label}>
        <b>{court.label}</b>
        <small>{tag}</small>
      </button>
      <div className="mini">
        {justWon && <i key={last.id} className="sweep" aria-hidden="true" />}
        {m ? (
          <>
            <div className="side">
              <RowName m={m} side="a" i={0} />
              <RowName m={m} side="a" i={1} />
            </div>
            <div className="side">
              <RowName m={m} side="b" i={0} />
              <RowName m={m} side="b" i={1} />
            </div>
            {m.points && (
              <span className="mscore" aria-label={'Score ' + m.points.a + ' to ' + m.points.b}>
                {m.points.a}–{m.points.b}
              </span>
            )}
          </>
        ) : (
          <p className="idle">{court.open ? 'Waiting for four free players' : 'Court closed'}</p>
        )}
      </div>
      <div className="cact">
        {state === 'live' && (
          <>
            <span className={'ctime' + (left === 0 ? ' over' : '')} role="timer">
              {!m.startedAt ? 'LIVE' : left === null ? clockText(elapsed(m, now)) : left ? clockText(left) : 'Time'}
            </span>
            <button
              className="act"
              // The trophy appears where Start game was: ignore the second tap of a double tap.
              onClick={() => !tapIsEcho(m, Date.now()) && open('result', { id: m.id })}
              aria-label={'Pick winner on ' + label}
            >
              <Trophy />
            </button>
          </>
        )}
        {state === 'next' && (
          <button
            className="act go"
            onClick={() => edit((s) => E.startMatch(s, m.id), label + ' started', 'start')}
            aria-label={'Start game on ' + label}
          >
            <Play fill="currentColor" />
          </button>
        )}
        {(state === 'wait' || state === 'shut') && <span className="ctime dim">—</span>}
      </div>
    </motion.article>
  );
}
/* Completed games, the newest first. On a phone they have a window of their own. */
export function Games() {
  const { S, open } = useApp(),
    games = E.finished(S).reverse();
  if (!games.length) return <p>Completed games will appear here.</p>;
  return games.map((m) => (
    <button key={m.id} className="list result" onClick={() => open('result', { id: m.id })}>
      <small>Court {E.courtLabel(S, m.c)}</small>
      <span>
        {sides.map((side) => (
          <span className={side === m.winner ? 'won' : ''} key={side}>
            {side === m.winner && <Trophy size={15} />} {m[side].join(' + ')} {m.points && ' · ' + m.points[side]}
          </span>
        ))}
      </span>
      <ChevronRight />
    </button>
  ));
}
function Played({ off = '' }) {
  const { S } = useApp();
  return (
    <section className={'panel played' + off}>
      <h2>
        <Trophy /> Played <span className="counter">{E.finished(S).length}</span>
      </h2>
      <Box className="inner">
        <Games />
      </Box>
    </section>
  );
}
/* Ends the session and shows the podium. */
export function Finish() {
  const { edit, confirm } = useApp();
  return (
    <button
      className="secondary w-full"
      onClick={() =>
        confirm(
          'Finish session?',
          'Up next matches will be dropped. You can still log winners for games in progress.',
          'Finish session',
          () => edit(E.finishSession, 'Session finished', 'end'),
        )
      }
    >
      <Flag /> Finish session and see podium
    </button>
  );
}
export function Standings({ rows }) {
  return rows.length ? (
    rows.map((p, i) => (
      <div className="list" key={p.name}>
        <b>{p.place ?? i + 1}</b>
        <Avatar name={p.name} />
        <strong className="mr-auto">{p.name}</strong>
        <span className="whitespace-nowrap">
          {p.w}W · {p.l}L
        </span>
        <b>{p.pct}%</b>
      </div>
    ))
  ) : (
    <p>Pick a winner to see standings.</p>
  );
}
function Podium() {
  const { S, edit, open, message, fail } = useApp(),
    [tab, setTab] = useState('podium'),
    w = E.wrapUp(S),
    a = w.awards;
  // Games that were still going when the session was finished. Their winners are picked here.
  const slots = S.courts.map((c, i) => i + 1).filter((slot) => E.pendingOn(S, slot)),
    now = useNow(slots.length > 0);
  const off = (part) => (part === tab ? '' : ' off');
  const awards = [
    ['Best duo', a.duo?.names.join(' + '), count(a.duo?.w, 'win')],
    ['Hot streak', a.streak?.who.map((x) => x.name).join(', '), count(a.streak?.value, 'win')],
    ['Never sat still', a.workhorse?.who.map((x) => x.name).join(', '), count(a.workhorse?.value, 'game')],
    ['Social butterfly', a.butterfly?.who.map((x) => x.name).join(', '), count(a.butterfly?.value, 'partner')],
    ['Biggest rivalry', a.rivalry?.names.join(' vs '), count(a.rivalry?.g, 'game')],
  ];
  const totals = [
    count(w.games, 'game'),
    count(w.players, 'player'),
    w.minutes && w.minutes + ' min',
    w.pairMet + '/' + w.pairTotal + ' pairs',
    w.oppPct + '% opponents',
  ]
    .filter(Boolean)
    .join(' · ');
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        [
          'Palong Palo',
          totals,
          ...w.rows.map((p) => p.place + '. ' + p.name + ' ' + p.w + 'W ' + p.l + 'L'),
          ...awards.filter((x) => x[1]).map((x) => x.join(' · ')),
        ].join('\n'),
      );
      message('Recap copied');
    } catch {
      fail('Clipboard unavailable. Select the standings to copy them.');
    }
  }
  return (
    <Screen
      bar={
        <div className="row">
          <button className="secondary" onClick={() => edit(E.resumeSession, 'Session resumed')}>
            Back to games
          </button>
          <button className="secondary" onClick={copy}>
            <Copy />
            Copy recap
          </button>
          <button className="secondary" onClick={() => open('fees')}>
            Fees and sobra
          </button>
          <button className="secondary" onClick={() => open('courts')}>
            New session
          </button>
        </div>
      }
    >
      <Confetti />
      <div className="recap">
        <div className="intro">
          <h1 tabIndex={-1}>
            Session recap<span>.</span>
          </h1>
        </div>
        <Tabs
          value={tab}
          change={setTab}
          items={[
            ['podium', 'Podium'],
            ['ranks', 'Standings'],
            ['awards', 'Awards'],
            ['games', 'Games'],
          ]}
        />
        {slots.length > 0 && (
          <Box className={'rows' + off('podium')}>
            {slots.map((slot, i) => (
              <CourtRow key={slot} slot={slot} now={now} index={i} />
            ))}
          </Box>
        )}
        <div className={'winners' + off('podium')}>
          {w.tiedAtTop > 1 && <p>{w.tiedAtTop} players share first place.</p>}
          {w.games ? (
            <div className="podium">
              {w.podium.map((p, i) => (
                <div key={p.name} style={{ order: [2, 1, 3][i] }}>
                  {p.place === 1 && <Crown />}
                  <strong>{p.name}</strong>
                  <span>
                    {p.w}W · {p.l}L
                  </span>
                  <b>{p.place}</b>
                </div>
              ))}
            </div>
          ) : (
            <p className="empty">No winners were picked in this session.</p>
          )}
        </div>
        <dl className={'boxscore' + off('podium')}>
          {[
            ['Games', w.games],
            ['Players', w.players],
            w.minutes ? ['Minutes', w.minutes] : null,
            ['Pairs met', w.pairMet, '/' + w.pairTotal],
            ['Opponents faced', w.oppPct, '%'],
          ]
            .filter(Boolean)
            .map(([k, v, tail = ''], i) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>
                  <CountUp value={v} delay={0.15 + i * 0.08} />
                  {tail && <small aria-hidden="true">{tail}</small>}
                </dd>
              </div>
            ))}
        </dl>
        <section className={'panel ranks' + off('ranks')}>
          <h2>Standings</h2>
          <Box className="inner">
            <Standings rows={w.rows} />
          </Box>
        </section>
        <section className={'panel awards' + off('awards')}>
          <h2>Awards</h2>
          <Box className="inner">
            {!w.games && <p>Log winners to earn awards.</p>}
            {awards.map(
              ([title, name, value]) =>
                name && (
                  <div className="list" key={title}>
                    <div className="mr-auto">
                      <small>{title}</small>
                      <b>{name}</b>
                    </div>
                    <span>{value}</span>
                  </div>
                ),
            )}
          </Box>
        </section>
        <Played off={off('games')} />
      </div>
    </Screen>
  );
}
export default function Live({ turn }) {
  const { S, d, open, lastStep, undoLast } = useApp();
  const now = useNow(!S.finished);
  if (S.finished) return <Podium />;
  const sm = E.summarize(S),
    free = E.freePlayers(S),
    queued = S.matches.some((m) => !m.started && !m.done);
  const waiting = waitingOnYou(S).map((slot) => E.courtLabel(S, slot)),
    playing = S.matches.filter((m) => m.started && !m.done).length;
  return (
    <Screen
      bar={
        <nav>
          {[
            ['players', Users, 'Players'],
            ['games', ListChecks, 'Games'],
            ['stats', ChartNoAxesColumn, 'Stats'],
            ['standings', Trophy, 'Standings'],
          ].map(([type, Icon, label]) => (
            <button key={type} className={type} onClick={() => open(type)}>
              <Icon />
              {label}
            </button>
          ))}
        </nav>
      }
    >
      <div className={'session courts-' + S.courts.length}>
        <div className="play">
          <div className="live-intro row">
            <h1 tabIndex={-1}>
              On court<span>.</span>
            </h1>
            <span className="sclock" aria-label="Session length">
              {clockText(Math.floor((now - S.created) / 1000))}
            </span>
            <div className="row">
              <IconButton
                label={lastStep ? 'Undo: ' + lastStep.text : 'Nothing to undo'}
                disabled={!lastStep}
                onClick={() => undoLast()}
              >
                <Undo2 />
              </IconButton>
              <IconButton label="Shuffle matches" disabled={!queued} onClick={() => open('shuffle')}>
                <Shuffle />
              </IconButton>
              <IconButton label="Manage courts and session" onClick={() => open('courts')}>
                <Settings2 />
              </IconButton>
            </div>
          </div>
          <Glance />
          {turn && (
            <div role="status" className="resume">
              {d.me}, you’re up next on Court {E.courtLabel(S, turn.c)}!
            </div>
          )}
          {/* Always there, so that the courts under it keep their places. */}
          <div className={'attention' + (waiting.length ? '' : ' calm')} role="status">
            <motion.p key={waiting.join()} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              {waiting.length > 0 ? (
                <>
                  <Play fill="currentColor" />
                  <span>
                    <b>
                      Court{waiting.length > 1 ? 's ' : ' '}
                      {waiting.join(', ')}
                    </b>{' '}
                    {waiting.length > 1 ? 'are' : 'is'} ready to start.
                  </span>
                </>
              ) : (
                (playing || 'No') + (playing === 1 ? ' game' : ' games') + ' in play.'
              )}
            </motion.p>
          </div>
          <Box className="rows">
            {S.courts.map((c, i) => (
              <CourtRow key={i} slot={i + 1} now={now} index={i} />
            ))}
          </Box>
        </div>
        <div className="aside">
          <section className="panel rest">
            <h2>
              <Armchair /> Resting <span className="counter">{free.length}</span>
              <small className="ml-auto bench-key">games played</small>
            </h2>
            <Box className="bench">
              {free.map((name) => (
                <motion.button
                  layout="position"
                  layoutId={'player-' + name}
                  key={name}
                  disabled={!queued}
                  className="resting"
                  onClick={() => open('swap', { name })}
                >
                  <Avatar name={name} />
                  <span>{name}</span>
                  <small>
                    {sm.per[name].played}
                    <span className="sr-only"> games played</span>
                  </small>
                </motion.button>
              ))}
              {!free.length && (
                <p>{S.active.length ? 'Everyone is assigned.' : 'Add players to fill the courts.'}</p>
              )}
            </Box>
            <p className="coverage">
              {S.mode === 'partners' && 'Fresh partners on · '}
              {sm.allPaired
                ? 'Everyone has partnered' + (sm.allFaced ? ' and faced each other' : '')
                : sm.pairMet + ' of ' + sm.pairTotal + ' teammate pairs'}
            </p>
            <progress aria-label="Partnership coverage" value={sm.pairMet} max={sm.pairTotal || 1} />
          </section>
          <Played />
        </div>
      </div>
    </Screen>
  );
}
