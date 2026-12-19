import { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Shuffle,
  Plus,
  Trophy,
  Users,
  ChartNoAxesColumn,
  Play,
  Flag,
  Armchair,
  Crown,
  Copy,
  ChevronRight,
  Settings2,
  DoorOpen,
  DoorClosed,
} from 'lucide-react';
import * as E from '../js/engine';
import { timeLeft, score, sides } from './model';
import { play } from './sound';
import { useApp, Avatar, Stepper, Confetti, IconButton, CourtIcon } from './ui';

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
      <img alt="" src="/mark.svg" />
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
function Pair({ m, side }) {
  const { S, edit, open, d } = useApp();
  const team = m[side],
    times = S.matches.filter(
      (x) => x !== m && (x.started || x.done) && sides.some((s) => team.every((n) => x[s].includes(n))),
    ).length;
  return (
    <div className="team">
      {team.map((name) => (
        <motion.button
          layout="position"
          layoutId={'player-' + name}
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
              edit(
                (s) => score(E.findMatch(s, m.id), side, v - m.points[side]),
                'Score updated',
                v > m.points[side] ? 'hit' : 'undo',
              )
            }
          />
        </div>
      )}
    </div>
  );
}
function Court({ slot }) {
  const { S, edit, open } = useApp();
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
    <motion.article layout="position" className="panel court">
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
              <Pair m={m} side="a" />
              <span className="vs">VS</span>
              <Pair m={m} side="b" />
              {playing && <Shuttle />}
            </div>
            <div className="row mt-4">
              {playing && !m.points && (
                <button
                  className="secondary"
                  onClick={() =>
                    edit((s) => {
                      E.findMatch(s, m.id).points = { a: 0, b: 0 };
                    }, 'Point scoring enabled')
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
function Results() {
  const { S, open } = useApp();
  return (
    <section className="panel mt-5">
      <h2 className="mb-3">
        <Trophy /> Played <span className="counter">{E.finished(S).length}</span>
      </h2>
      {!E.finished(S).length && <p>Completed games will appear here.</p>}
      {E.finished(S)
        .reverse()
        .map((m) => (
          <button key={m.id} className="list result" onClick={() => open('result', { id: m.id })}>
            <small>Court {E.courtLabel(S, m.c)}</small>
            <span>
              {sides.map((side) => (
                <span className={side === m.winner ? 'won' : ''} key={side}>
                  {side === m.winner && <Trophy size={15} />} {m[side].join(' + ')}{' '}
                  {m.points && ' · ' + m.points[side]}
                </span>
              ))}
            </span>
            <ChevronRight />
          </button>
        ))}
    </section>
  );
}
export function Standings({ rows }) {
  return rows.length ? (
    rows.map((p, i) => (
      <div className="list" key={p.name}>
        <b>{p.place ?? i + 1}</b>
        <Avatar name={p.name} />
        <strong className="mr-auto">{p.name}</strong>
        <span>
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
    w = E.wrapUp(S),
    a = w.awards;
  const awards = [
    ['Best duo', a.duo?.names.join(' + '), a.duo?.w + ' wins'],
    ['Hot streak', a.streak?.who.map((x) => x.name).join(', '), a.streak?.value + ' wins'],
    ['Never sat still', a.workhorse?.who.map((x) => x.name).join(', '), a.workhorse?.value + ' games'],
    ['Social butterfly', a.butterfly?.who.map((x) => x.name).join(', '), a.butterfly?.value + ' partners'],
    ['Biggest rivalry', a.rivalry?.names.join(' vs '), a.rivalry?.g + ' games'],
  ];
  const totals = [
    w.games + ' games',
    w.players + ' players',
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
    <>
      <Confetti />
      <div className="intro">
        <div>
          <h1 tabIndex={-1}>
            Session recap<span>.</span>
          </h1>
          <p>{totals}</p>
        </div>
      </div>
      <div className="row flex-wrap mb-5">
        <button className="secondary" onClick={() => edit(E.resumeSession, 'Session resumed')}>
          Back to games
        </button>
        <button className="secondary" onClick={copy}>
          <Copy />
          Copy recap
        </button>
        <button className="secondary" onClick={() => open('courts')}>
          New session
        </button>
      </div>
      <div className="courts mb-5">
        {S.courts.map((c, i) => E.pendingOn(S, i + 1) && <Court key={i} slot={i + 1} />)}
      </div>
      {!!w.games && (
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
      )}
      {w.tiedAtTop > 1 && <p>{w.tiedAtTop} players share first place.</p>}
      <div className="courts">
        <section className="panel">
          <h2 className="mb-4">Standings</h2>
          <Standings rows={w.rows} />
        </section>
        <section className="panel">
          <h2 className="mb-4">Awards</h2>
          {!w.games && <p>Log winners to earn awards.</p>}
          {awards.map(
            ([title, name, value]) =>
              name && (
                <div className="list" key={title}>
                  <div className="mr-auto">
                    <small>{title}</small>
                    <b>{name}</b>
                  </div>
                  {value}
                </div>
              ),
          )}
        </section>
      </div>
      <Results />
    </>
  );
}
export default function Live({ turn }) {
  const { S, d, open, edit, confirm } = useApp();
  if (S.finished) return <Podium />;
  const sm = E.summarize(S),
    free = E.freePlayers(S),
    queued = S.matches.some((m) => !m.started && !m.done);
  return (
    <>
      <div className="live-intro row">
        <div>
          <h1 tabIndex={-1}>
            On court<span>.</span>
          </h1>
          <p>
            {S.active.length} players · {S.courts.filter((c) => c.open).length} open · {E.finished(S).length}{' '}
            played
          </p>
        </div>
        <div className="row">
          <IconButton label="Shuffle matches" disabled={!queued} onClick={() => open('shuffle')}>
            <Shuffle />
          </IconButton>
          <IconButton label="Manage courts and session" onClick={() => open('courts')}>
            <Settings2 />
          </IconButton>
        </div>
      </div>
      {turn && (
        <div role="status" className="resume mb-4">
          {d.me}, you’re up next on Court {E.courtLabel(S, turn.c)}!
        </div>
      )}
      <div className="courts">
        {S.courts.map((c, i) => (
          <Court key={i} slot={i + 1} />
        ))}
      </div>
      <section className="panel mt-5">
        <h2>
          <Armchair /> Resting <span className="counter">{free.length}</span>
        </h2>
        <div className="flex flex-wrap gap-2 mt-4">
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
              {name}
              <small>{sm.per[name].played} played</small>
            </motion.button>
          ))}
          {!free.length && (
            <p>{S.active.length ? 'Everyone is assigned.' : 'Add players to fill the courts.'}</p>
          )}
        </div>
        <p className="mt-4">
          {S.mode === 'partners' && 'Fresh partners on · '}
          {sm.allPaired
            ? 'Everyone has partnered' + (sm.allFaced ? ' and faced each other' : '')
            : sm.pairMet + ' of ' + sm.pairTotal + ' teammate pairs'}
        </p>
        <progress aria-label="Partnership coverage" value={sm.pairMet} max={sm.pairTotal || 1} />
      </section>
      <nav>
        {[
          ['players', Users, 'Players'],
          ['stats', ChartNoAxesColumn, 'Stats'],
          ['standings', Trophy, 'Standings'],
        ].map(([type, Icon, label]) => (
          <button key={type} onClick={() => open(type)}>
            <Icon />
            {label}
          </button>
        ))}
      </nav>
      <Results />
      <button
        className="secondary mt-5 w-full"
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
    </>
  );
}
