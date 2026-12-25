import { useState, useRef, useEffect } from 'react';
import {
  Download,
  Upload,
  Pencil,
  Trash2,
  Check,
  Plus,
  ChevronRight,
  Volume2,
  Bell,
  Shuffle,
  Users,
  Sun,
  Moon,
  Monitor,
  Cloud,
  CloudOff,
  CloudAlert,
  RefreshCw,
  Combine,
} from 'lucide-react';

import * as E from '../js/engine';
import Archive from '../js/history';
import { useApp, Dialog, IconButton, Avatar, Toggle, LevelBars, levelNames } from './ui';
import {
  archiveCurrent,
  courtLabels,
  everyone,
  same,
  participation,
  sides,
  setLevel,
  dropLevel,
} from './model';
import { tally, met, whyNot, combine, rename, claim, currentName } from './names';
import { Numbers } from './Setup';
import { Standings, Court } from './Live';
import { play } from './sound';

/* A phone's own picker, behind a small button. The level itself is written beside the name. */
function LevelSelect({ name }) {
  const { d, act } = useApp(),
    level = d.levels[name] ?? '';
  return (
    <label className={'level' + (level ? '' : ' unset')}>
      <LevelBars level={level} />
      <select
        aria-label={'Level for ' + name}
        value={level}
        onChange={(e) => {
          const next = e.target.value;
          act(
            (a) => setLevel(a, name, next),
            next ? name + ' set to ' + levelNames[next] : name + ' has no level',
            'tap',
            'stay',
            true,
          );
        }}
      >
        <option value="">No level</option>
        {Object.entries(levelNames).map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
/* Adds players one after another, or with `from`, renames one. */
function NameForm({ from, late = false }) {
  const { d, act, open } = useApp(),
    [level, pickLevel] = useState('');
  function submit(e) {
    e.preventDefault();
    const form = e.target,
      name = E.capName(form.elements.player.value);
    const taken = from && everyone(d).find((n) => n !== from && same(n, name));
    if (taken) return open('merge', { name: from, other: taken });
    const done = act(
      (a) => {
        if (!name) throw Error('Enter a name.');
        if (from) return rename(a, from, name);
        const known =
          a.roster.find((x) => same(name, x)) || (a.S && E.allNames(a.S).find((x) => same(x, name)));
        const n = known || name;
        if (!late && a.picked.includes(n)) throw Error(n + ' is already selected.');
        if (!a.roster.includes(n)) a.roster = [...a.roster, n];
        claim(a, n);
        // Before joining: a late player can be put in a match straight away.
        if (level) setLevel(a, n, level);
        if (late) {
          if (a.S.active.includes(n)) throw Error(n + ' is already playing.');
          E.playerIn(a.S, n);
        } else a.picked = [...a.picked, n];
      },
      from ? 'Player renamed' : name + ' added',
      from ? 'tap' : 'join',
      from ? 'back' : 'stay',
      late,
    );
    if (done && !from) {
      form.reset();
      pickLevel('');
      form.elements.player.focus();
    }
  }
  return (
    <form onSubmit={submit} className="my-4">
      <div className="row">
        <input
          name="player"
          required
          maxLength={20}
          defaultValue={from}
          autoComplete="off"
          aria-label="Player name"
          placeholder={late ? 'Late player name' : 'Player name'}
        />
        <button className="primary">{from ? 'Save' : 'Add'}</button>
      </div>
      {!from && (
        <div className="options words mt-2" role="group" aria-label="Level for the new player, optional">
          {Object.entries(levelNames).map(([v, text]) => (
            <button
              type="button"
              key={v}
              aria-pressed={level === v}
              onClick={() => pickLevel(level === v ? '' : v)}
            >
              {text}
            </button>
          ))}
        </div>
      )}
      {from && (
        <button type="button" className="list mt-4" onClick={() => open('combine', { name: from })}>
          <Combine />
          <div className="mr-auto">
            Combine with…<small>For one person with two names. Their results are added together.</small>
          </div>
          <ChevronRight />
        </button>
      )}
    </form>
  );
}
/* Who else this could be. People who were in a game together cannot be one person, so they come last. */
function CombineWith({ name }) {
  const { d, S, open } = useApp(),
    others = everyone(d).filter((n) => n !== name),
    known = met(d, name);
  const stats = new Map(Archive.computeStats(Archive.allSessions(d.history, S)).players.map((p) => [p.name, p]));
  const rows = (list) =>
    list.map((n) => (
      <button key={n} className="list" onClick={() => open('merge', { name, other: n })}>
        <Avatar name={n} />
        <strong className="mr-auto">
          {n}
          <small>
            {stats.get(n)?.w ?? 0}W {stats.get(n)?.l ?? 0}L
          </small>
        </strong>
        <ChevronRight />
      </button>
    ));
  const could = others.filter((n) => !known.has(n)),
    cannot = others.filter((n) => known.has(n));
  return (
    <>
      <p>Which other name is also {name}?</p>
      {rows(could)}
      {cannot.length > 0 && (
        <>
          <h3 className="mt-5">Was in a game with {name}</h3>
          <p>So these are different people.</p>
          {rows(cannot)}
        </>
      )}
    </>
  );
}
/* `other` is the name that was chosen or typed, so that one stays unless the user picks differently. */
function CombinePlayers({ name, other }) {
  const { d, S, act, back } = useApp(),
    [stays, setStays] = useState(other);
  const goes = stays === other ? name : other,
    why = whyNot(d, goes, stays),
    record = ({ w, l }) => w + 'W ' + l + 'L';
  if (why)
    return (
      <>
        <p>{why}</p>
        <button className="secondary w-full mt-5" onClick={() => back()}>
          Back
        </button>
      </>
    );
  return (
    <>
      <p>Which name stays?</p>
      {[other, name].map((n) => (
        <button
          key={n}
          className="secondary w-full mt-3"
          aria-pressed={n === stays}
          onClick={() => setStays(n)}
        >
          {n === stays && <Check />}
          {n} · {record(tally(d, n))}
        </button>
      ))}
      <p className="mt-5">
        <b>
          {stays} will have {record(tally(d, name, other))}.
        </b>{' '}
        Every game {goes} played moves to {stays}, also in past sessions, and {goes} leaves the list.
        {S && E.locate(S, name) && E.locate(S, other) && ' Both are in a match right now, so a waiting match will change.'}
      </p>
      <div className="row mt-5">
        <button className="secondary" onClick={() => back()}>
          Cancel
        </button>
        <button
          className="primary"
          onClick={() => act((a) => combine(a, goes, stays), goes + ' is now ' + stays, 'join', 'roster', true)}
        >
          Combine
        </button>
      </div>
    </>
  );
}
function Roster() {
  const { d, open, confirm, act } = useApp();
  return (
    <>
      <NameForm />
      {/* Keyed by place, so a renamed player keeps their row and the keyboard focus in it. */}
      {d.roster.map((name, i) => (
        <div className="list" key={i}>
          <Avatar name={name} />
          <strong className="mr-auto">
            {name}
            {d.levels[name] && <small>{levelNames[d.levels[name]]}</small>}
          </strong>
          <LevelSelect name={name} />
          <IconButton label={'Rename ' + name} onClick={() => open('rename', { name })}>
            <Pencil />
          </IconButton>
          <IconButton
            label={'Remove ' + name}
            onClick={() =>
              confirm(
                'Remove ' + name + '?',
                'This only removes the name from your roster. Existing matches and results are kept.',
                'Remove',
                () =>
                  act(
                    (a) => {
                      a.roster = a.roster.filter((n) => n !== name);
                      a.picked = a.picked.filter((n) => n !== name);
                      dropLevel(a, name);
                    },
                    name + ' removed',
                    'leave',
                    'back',
                  ),
                name,
              )
            }
          >
            <Trash2 />
          </IconButton>
        </div>
      ))}
    </>
  );
}
function Paste() {
  const { d, act } = useApp();
  const [raw, setRaw] = useState(''),
    [replace, setReplace] = useState(true);
  // A list from last week can still have a name that was combined into another since.
  const names = [...new Set(E.parseNames(raw).map((n) => currentName(d, n)))];
  return (
    <>
      <p>Paste a numbered chat list, one name per line, or comma-separated names.</p>
      <textarea
        className="my-4"
        aria-label="List of names"
        rows={5}
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        placeholder={'1. Gelay\n2. Adi'}
      />
      <p>{names.join(' · ')}</p>
      <label className="row my-4">
        <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> Select only
        these players
      </label>
      <button
        className="primary"
        disabled={!names.length}
        onClick={() =>
          act(
            (a) => {
              const picked = names.map((n) => a.roster.find((x) => same(x, n)) || n);
              a.roster = [...new Set([...a.roster, ...picked])];
              a.picked = replace ? picked : [...new Set([...a.picked, ...picked])];
            },
            'List applied',
            'join',
            'back',
          )
        }
      >
        Select {names.length} players
      </button>
    </>
  );
}
function Players() {
  const { d, S, open, edit } = useApp(),
    sm = E.summarize(S);
  // Rows keep their places while the sheet is open, also after a rename. Late arrivals appear first,
  // next to the form.
  const order = useRef([]);
  const names = E.allNames(S),
    added = names.filter((n) => !order.current.includes(n)),
    gone = order.current.filter((n) => !names.includes(n));
  order.current =
    added.length === 1 && gone.length === 1
      ? order.current.map((n) => (n === gone[0] ? added[0] : n))
      : [...added, ...order.current.filter((n) => names.includes(n))];
  const rows = order.current;
  function toggle(n, on) {
    edit(
      (s) => {
        if (!on) return E.playerIn(s, n);
        const rep = E.freePlayers(s)
          .filter((x) => x !== n)
          .sort((a, b) => sm.per[a].played - sm.per[b].played)[0];
        E.playerOut(s, n, rep);
      },
      n + (on ? ' is out for today' : ' is back in'),
      on ? 'leave' : 'join',
    );
  }
  return (
    <>
      <p>
        {sm.n} active · {sm.avgFaced} opponents on average · {sm.oppPct}% faced · {sm.partnerPct}% partnered
      </p>
      <NameForm late />
      {rows.map((n) => {
        const p = sm.per[n],
          on = S.active.includes(n),
          at = E.locate(S, n);
        const [tone, where] = !on
          ? ['away', 'Away']
          : at
            ? at.m.started
              ? ['live', 'Playing · Court ' + E.courtLabel(S, at.m.c)]
              : ['next', 'Up next · Court ' + E.courtLabel(S, at.m.c)]
            : ['rest', 'Resting'];
        return (
          <div className="list" key={n}>
            <button className="profile" onClick={() => open('details', { name: n })}>
              <Avatar name={n} />
              <div>
                {n}
                {d.levels[n] && <span className="lvl">{levelNames[d.levels[n]]}</span>}
                <small>
                  <span className={'status ' + tone}>{where}</span> ·{' '}
                  <span className="record">
                    {p.played} games · {p.w}W {p.l}L
                  </span>
                </small>
              </div>
            </button>
            <LevelSelect name={n} />
            <button
              className="chip"
              aria-pressed={on}
              aria-label={n + ' is playing'}
              onClick={() => toggle(n, on)}
            >
              {on ? 'In' : 'Out'}
            </button>
          </div>
        );
      })}
      <p className="my-3">Players marked out finish their current game. Tap a name for teammate history.</p>
      <button className="secondary w-full" onClick={() => open('roster')}>
        Edit roster
      </button>
    </>
  );
}
function Detail({ name }) {
  const { S } = useApp();
  const p = E.summarize(S).per[name];
  const others = S.active.filter((n) => n !== name);
  const met = others.filter((n) => p.partners.has(n));
  return (
    <>
      <p>
        {met.length} teammates · {others.filter((n) => p.faced.has(n)).length} opponents today
      </p>
      {met.map((n) => (
        <div className="list" key={n}>
          {n} ·{' '}
          {
            E.finished(S).filter((m) => sides.some((side) => m[side].includes(n) && m[side].includes(name)))
              .length
          }
          ×
        </div>
      ))}
      <h3 className="mt-5">Still to partner</h3>
      <p>{others.filter((n) => !met.includes(n)).join(', ') || 'Everyone has teamed up.'}</p>
    </>
  );
}
function Swap({ name }) {
  const { S, edit } = useApp(),
    [out, setOut] = useState(false);
  const loc = E.locate(S, name),
    free = E.freePlayers(S);
  const candidates = S.matches
    .filter((m) => !m.started && !m.done)
    .flatMap((m) => m.a.concat(m.b))
    .filter((n) => n !== name);
  const remove = (n) => edit((s) => E.playerOut(s, name, n), name + ' is out for today', 'leave', 'back');
  const swap = (n) =>
    edit(
      (s) => {
        if (!E.swapPlayers(s, loc ? name : n, loc ? n : name)) throw Error('Player is no longer available.');
      },
      name + ' and ' + n + ' swapped',
      'tap',
      'back',
    );
  return (
    <>
      {loc && (
        <>
          <div className="options mb-4">
            <button aria-pressed={!out} onClick={() => setOut(false)}>
              Rest or swap
            </button>
            <button aria-pressed={out} onClick={() => setOut(true)}>
              Out for today
            </button>
          </div>
          <h3>Choose a resting replacement</h3>
          {free.map((n) => (
            <button key={n} className="list" onClick={() => (out ? remove(n) : swap(n))}>
              <Avatar name={n} />
              {n}
            </button>
          ))}
          {!free.length && <p>No one is resting.</p>}
          {out && !free.length && (
            <button className="primary mt-4" onClick={() => remove(null)}>
              Out for today
            </button>
          )}
        </>
      )}
      {!out && (
        <>
          <h3 className="mt-4">{loc ? 'Swap with someone up next' : 'Who sits out instead?'}</h3>
          {candidates.map((n) => (
            <button className="list" key={n} onClick={() => swap(n)}>
              <Avatar name={n} />
              {n}
              <small className="ml-auto">Court {E.courtLabel(S, E.locate(S, n).m.c)}</small>
            </button>
          ))}
        </>
      )}
    </>
  );
}
function Fix({ name, id }) {
  const { S, edit } = useApp(),
    m = E.findMatch(S, id);
  const candidates = E.allNames(S).filter((n) => !m.a.concat(m.b).includes(n) && (m.done || !E.locate(S, n)));
  return (
    <>
      <p>Who played instead of {name}? The game and its result will move to that player.</p>
      {!candidates.length && <p>No other eligible players.</p>}
      {candidates.map((n) => (
        <button
          className="list"
          key={n}
          onClick={() =>
            edit(
              (s) => {
                if (!E.replacePlayed(s, id, name, n)) throw Error('Player is unavailable.');
              },
              'Players corrected',
              'tap',
              'back',
            )
          }
        >
          <Avatar name={n} />
          {n}
        </button>
      ))}
    </>
  );
}
function Result({ id }) {
  const { S, act, open, edit } = useApp(),
    m = E.findMatch(S, id);
  function win(side) {
    act(
      (a) => {
        E.setResult(a.S, id, side);
        if (!m.done) E.fill(a.S);
      },
      m[side].join(' + ') + ' won!',
      'end',
      'back',
      true,
    );
  }
  return (
    <>
      <p>
        Court {E.courtLabel(S, m.c)} · {m.done ? 'Change the recorded winner' : 'Select the winning team'}
      </p>
      {sides.map((side) => (
        <button
          key={side}
          className="secondary w-full mt-3"
          aria-pressed={side === m.winner}
          onClick={() => win(side)}
        >
          {side === m.winner && <Check />}
          {m[side].join(' + ')}
          {m.points && ' · ' + m.points[side]}
        </button>
      ))}
      {m.done && (
        <>
          <h3 className="mt-5">Someone else played?</h3>
          {m.a.concat(m.b).map((name) => (
            <button key={name} className="list" onClick={() => open('fix', { name, id })}>
              {name}
              <Pencil className="ml-auto" />
            </button>
          ))}
          {E.canReopen(S, id) ? (
            <button
              className="secondary mt-3"
              onClick={() =>
                edit(
                  (s) => {
                    E.reopen(s, id);
                    E.fill(s);
                  },
                  'Winner cleared',
                  'undo',
                  'back',
                )
              }
            >
              Clear winner
            </button>
          ) : (
            <p>This game can’t reopen because the court or players moved on.</p>
          )}
        </>
      )}
    </>
  );
}
function Courts() {
  const { S, act, edit, confirm } = useApp(),
    [typed, setTyped] = useState([]);
  // Courts can be added or undone while this is open, so unsaved numbers sit on top of the saved ones.
  const values = S.courts.map((c, i) => typed[i] ?? c.label);
  return (
    <>
      {!S.finished && (
        <>
          <h3>Court numbers</h3>
          <Numbers values={values} change={setTyped} />
          <button
            className="primary my-4"
            onClick={() =>
              edit(
                (s) =>
                  courtLabels(values).forEach((x, i) => {
                    s.courts[i].label = x;
                  }),
                'Court numbers saved',
              ) && setTyped([])
            }
          >
            Save numbers
          </button>
          {S.courts.length > 1 && (
            <>
              <h3 className="mt-2">Open courts</h3>
              {S.courts.map((c, i) => (
                <div className="row list" key={i}>
                  <b className="mr-auto">Court {c.label}</b>
                  <small>{c.open ? 'Open' : 'Closed'}</small>
                  <Toggle
                    label={'Court ' + c.label + ' open'}
                    on={c.open}
                    action={() =>
                      edit(
                        (s) => E.setCourtOpen(s, i + 1, !c.open),
                        'Court ' + c.label + (c.open ? ' closed' : ' opened'),
                      )
                    }
                  />
                </div>
              ))}
            </>
          )}
          {S.courts.length < E.MAX_COURTS && (
            <button className="secondary w-full" onClick={() => edit(E.addCourt, 'Court added', 'join')}>
              <Plus /> Add court
            </button>
          )}
        </>
      )}
      <button
        className="list mt-4"
        onClick={() =>
          act((a) => {
            a.view = 'setup';
          })
        }
      >
        Back to setup <ChevronRight className="ml-auto" />
      </button>
      <button
        className="list"
        onClick={() =>
          confirm(
            'New session?',
            'This clears the current schedule and saves logged winners.',
            'New session',
            () =>
              act((a) => {
                archiveCurrent(a);
                a.S = null;
                a.view = 'setup';
              }, 'Ready for a new session'),
          )
        }
      >
        Start a new session <ChevronRight className="ml-auto" />
      </button>
    </>
  );
}
function Stats() {
  const { S, open } = useApp(),
    { rows, max, min } = participation(S);
  return (
    <>
      <p>
        Includes scheduled games. Players with a late arrival adjustment are excluded from most and fewest
        when possible.
      </p>
      {rows.length > 0 && (
        <p className="my-3">
          {max === min
            ? 'Even at ' + max + ' games'
            : ['Most', 'Fewest'].map((label, i) => (
                <span className="block" key={label}>
                  {label} ({i ? min : max}) ·{' '}
                  {rows
                    .filter((r) => !r.late || rows.every((t) => t.late))
                    .filter((r) => r.total === (i ? min : max))
                    .map((r) => r.name)
                    .join(', ')}
                </span>
              ))}
        </p>
      )}
      {rows.map((r) => (
        <div className="mt-3" key={r.name}>
          <div className="row justify-between">
            <b>
              {r.name}
              {r.late ? ' · late' : ''}
            </b>
            <small>
              {r.done} finished · {r.total} total
            </small>
          </div>
          <progress aria-label={r.name} value={r.total} max={rows[0].total || 1} />
        </div>
      ))}
      <button className="secondary mt-4" onClick={() => open('history')}>
        All-time results
      </button>
    </>
  );
}
function History() {
  const { d, S, act, fail, confirm, message, close } = useApp(),
    file = useRef();
  const data = Archive.computeStats(Archive.allSessions(d.history, S));
  const rows = data.players.filter((p) => p.games >= 5);
  rows.forEach((p, i) => {
    const prev = rows[i - 1];
    p.place = prev && prev.w === p.w && prev.l === p.l ? prev.place : i + 1;
  });
  function backup() {
    const records = Archive.buildExport(d.history, S, d.roster, d.levels);
    const blob = new Blob([JSON.stringify(records, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.download = 'palong-palo-' + new Date().toISOString().slice(0, 10) + '.json';
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    close();
    message('Backup prepared');
  }
  async function restore(e) {
    const selected = e.target.files?.[0];
    if (!selected) return;
    e.target.value = '';
    try {
      if (selected.size > 5000000) return fail('This backup is too large.');
      const imported = Archive.parseExport(await selected.text());
      if (imported.error) return fail(imported.error);
      const merged = Archive.mergeSessions(d.history, imported.sessions);
      act(
        (a) => {
          a.history = merged.list;
          for (const n of imported.roster) {
            const known = a.roster.find((x) => same(x, n));
            if (!known) {
              a.roster = [...a.roster, n];
              a.picked = [...a.picked, n];
            }
            // A level already set on this device wins.
            if (imported.levels[n] && !a.levels[known ?? n]) setLevel(a, known ?? n, imported.levels[n]);
          }
        },
        merged.added +
          ' added · ' +
          merged.updated +
          ' updated · ' +
          (merged.skipped + imported.skipped) +
          ' skipped',
        'join',
      );
    } catch {
      fail('Unable to read backup.');
    }
  }
  return (
    <>
      <p>
        {data.sessions} sessions · {data.matches} games · {data.players.length} players
      </p>
      {data.bestDuo && (
        <h3 className="my-3">
          Best duo · {data.bestDuo.names.join(' + ')} · {data.bestDuo.w}/{data.bestDuo.g} wins
        </h3>
      )}
      <div className="row my-5">
        <button className="secondary" onClick={backup}>
          <Download /> Save backup
        </button>
        <button className="secondary" onClick={() => file.current.click()}>
          <Upload /> Import backup
        </button>
      </div>
      <input ref={file} hidden type="file" accept=".json,application/json" onChange={restore} />
      <h3>All-time standings</h3>
      <p className="mb-3">Ranked after 5 recorded games. {data.players.length - rows.length} unranked.</p>
      {rows.length > 0 && <Standings rows={rows} />}
      {!!d.history.length && (
        <button
          className="link danger mt-5"
          onClick={() =>
            confirm(
              'Clear saved results?',
              'All archived sessions will be deleted. Your current session will stay. Save a backup first.',
              'Clear saved results',
              () =>
                act(
                  (a) => {
                    a.history = [];
                  },
                  'Saved results cleared',
                  'leave',
                  'back',
                ),
            )
          }
        >
          Clear saved results
        </button>
      )}
    </>
  );
}
const phases = {
  synced: [Cloud, 'Synced'],
  saving: [RefreshCw, 'Syncing…'],
  waiting: [CloudOff, 'Waiting to sync', 'Your changes are saved on this phone and will sync when you’re back online.'],
  choose: [CloudAlert, 'Waiting for your choice', 'Two phones changed the current session.'],
  'choose-account': [CloudAlert, 'Waiting for your choice', 'This phone has data from another account.'],
  failed: [CloudAlert, 'Sync failed'],
};
function Account() {
  const { cloud, open, confirm, fail, message, back } = useApp(),
    { user, status, ready } = cloud;
  useEffect(() => void cloud.prepare(), []);
  if (!cloud.available) return null;
  if (!user || status.phase === 'off')
    return (
      <section className="account">
        <h3>Google account</h3>
        <p>Optional. Sign in to keep your players, lineup and results safe, and open them on another phone.</p>
        <button className="secondary w-full mt-3" disabled={!ready && navigator.onLine} onClick={cloud.signIn}>
          <GoogleMark /> Sign in with Google
        </button>
      </section>
    );
  const [Icon, label, detail] = phases[status.phase] ?? phases.saving;
  return (
    <section className="account">
      <h3>Google account</h3>
      <p className="email">{user.email}</p>
      <div className={'sync ' + status.phase} role="status">
        <Icon aria-hidden="true" />
        <div>
          <b>{label}</b>
          {(status.why ?? detail) && <small>{status.why ?? detail}</small>}
        </div>
      </div>
      {status.phase.startsWith('choose') && (
        <button
          className="primary w-full my-3"
          onClick={() => open(status.phase === 'choose' ? 'session' : 'account')}
        >
          Choose
        </button>
      )}
      <div className="row">
        <button className="link" onClick={cloud.signOut}>
          Sign out
        </button>
        <button
          className="link danger ml-auto"
          onClick={() =>
            confirm(
              'Delete your cloud data?',
              'This deletes the copy in your Google account and signs you out. It can’t be undone. Everything stays on this phone.',
              'Delete cloud data',
              async () => {
                try {
                  await cloud.erase();
                  back('settings');
                  message('Cloud data deleted');
                } catch {
                  fail('Your cloud data was not deleted. Check your connection and try again.');
                }
              },
            )
          }
        >
          Delete cloud data
        </button>
      </div>
    </section>
  );
}
function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.96 10.71a5.41 5.41 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z" />
    </svg>
  );
}
/* Two phones changed the current session. They cannot be mixed, so one is kept. */
function ChooseSession() {
  const { cloud, back } = useApp(),
    { local, remote, phase } = cloud.status;
  if (phase !== 'choose') return <p>This is already sorted out.</p>;
  const when = (s) =>
    new Date(s.created).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  return (
    <>
      <p>
        The current session is different on this phone and in your account. Choose the one to continue.
        {local.created === remote.created
          ? ' Games logged only in the other copy will be lost.'
          : ' Finished games from the other one go to Saved results.'}
      </p>
      {[
        ['local', 'This phone', local],
        ['remote', 'Your account', remote],
      ].map(([keep, title, s]) => (
        <button
          className="list"
          key={keep}
          onClick={() => {
            back();
            cloud.choose(keep);
          }}
        >
          <strong className="mr-auto">
            {title}
            <small>
              {s.games} finished {s.games === 1 ? 'game' : 'games'} · {s.players} players · started {when(s)}
            </small>
          </strong>
          <ChevronRight />
        </button>
      ))}
    </>
  );
}
/* Someone else signed in on this phone before. */
function ChooseAccount() {
  const { cloud, back } = useApp();
  if (cloud.status.phase !== 'choose-account') return <p>This is already sorted out.</p>;
  const pick = (what) => () => {
    back();
    cloud.answer(what);
  };
  return (
    <>
      <p>This phone has players and results from another Google account. What should happen to them?</p>
      <button className="list" onClick={pick('add')}>
        <strong className="mr-auto">
          Add them to this account
          <small>Combines this phone’s data with {cloud.user?.email}</small>
        </strong>
        <ChevronRight />
      </button>
      <button className="list" onClick={pick('replace')}>
        <strong className="mr-auto">
          Replace them
          <small>
            Clears this phone and shows only the new account’s data.
            {cloud.status.unsaved && ' Some changes here were never synced and would be lost. Save a backup first.'}
          </small>
        </strong>
        <ChevronRight />
      </button>
      <button className="secondary w-full mt-4" onClick={pick('cancel')}>
        Cancel sign-in
      </button>
    </>
  );
}
function Settings() {
  const { d, S, act, theme, setTheme, fail } = useApp();
  const names = [...new Set([...(S ? E.allNames(S) : []), ...d.roster])];
  const update = (patch) => act((a) => Object.assign(a, patch), '', patch.volume === undefined ? 'tap' : null);
  async function notifications() {
    if (d.notify) return update({ notify: false });
    if (!('Notification' in window)) return fail('Notifications are unavailable in this browser.');
    try {
      if ((await Notification.requestPermission()) === 'granted') update({ notify: true });
      else fail('Allow notifications in your browser settings to receive alerts.');
    } catch {
      fail('Notifications are unavailable on this device.');
    }
  }
  return (
    <>
      <Account />
      <h3>Appearance</h3>
      <div className="options mb-5">
        {[
          ['light', Sun],
          ['dark', Moon],
          ['system', Monitor],
        ].map(([v, Icon]) => (
          <button aria-pressed={theme === v} key={v} onClick={() => setTheme(v)}>
            <Icon />
            {v}
          </button>
        ))}
      </div>
      <h3>Match reveal</h3>
      <div className="options mb-2">
        {[
          ['full', 'Full'],
          ['compact', 'Compact'],
          ['off', 'Off'],
        ].map(([v, text]) => (
          <button aria-pressed={(d.reveal ?? 'full') === v} key={v} onClick={() => update({ reveal: v })}>
            {text}
          </button>
        ))}
      </div>
      <p className="mb-5">
        Full plays a short broadcast-style intro for each new match. Compact shows a banner that never blocks the
        screen.
      </p>
      <div className="row">
        <Volume2 />
        <b className="mr-auto">Sound & vibration</b>
        <Toggle label="Sound and vibration" on={d.sound} action={() => update({ sound: !d.sound })} />
      </div>
      <label className="row my-5">
        Volume{' '}
        <input
          type="range"
          min="0"
          max="100"
          value={d.volume}
          onChange={(e) => update({ volume: +e.target.value })}
          onPointerUp={() => play('next', d)}
        />
        {d.volume}%
      </label>
      <label>
        <h3>My player on this device</h3>
        <select
          value={d.me}
          onChange={(e) => update({ me: e.target.value, notify: !!e.target.value && d.notify })}
        >
          <option value="">Everyone · shared screen</option>
          {names.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <p className="my-3">
        Choose your name for a personal chime when you’re up next. Alerts follow games managed on this device
        while the app is open.
      </p>
      {d.me && (
        <div className="row">
          <Bell />
          <b className="mr-auto">Browser notifications</b>
          <Toggle label="Browser notifications" on={d.notify} action={notifications} />
        </div>
      )}
    </>
  );
}
function Confirm({ body, label, run }) {
  const { back } = useApp();
  return (
    <>
      <p>{body}</p>
      <div className="row mt-5">
        <button className="secondary" onClick={() => back()}>
          Cancel
        </button>
        <button className="primary" onClick={run}>
          {label}
        </button>
      </div>
    </>
  );
}
function ShuffleMatches() {
  const { edit } = useApp();
  const remake = (mode, text) => () => edit((s) => E.reroll(s, mode), text, 'tap', 'back');
  return (
    <>
      <p>Only up next matches change. Started and completed games stay in place.</p>
      <button className="list mt-4" onClick={remake('random', 'Matches shuffled')}>
        <Shuffle />
        <div>
          Total shuffle<small>Mix teams, then return to balanced rotation.</small>
        </div>
      </button>
      <button className="list" onClick={remake('partners', 'Fresh partners on')}>
        <Users />
        <div>
          Fresh partners<small>Prioritize new teammates until the next total shuffle.</small>
        </div>
      </button>
    </>
  );
}
/* Every sheet: its title, and what it shows. */
const all = {
  settings: ['Settings', Settings],
  session: ['Which session?', ChooseSession],
  account: ['Different account', ChooseAccount],
  history: ['Saved results', History],
  players: ['Players', Players],
  roster: ['Edit roster', Roster],
  paste: ['Paste a list', Paste],
  add: ['Add player', NameForm],
  rename: ['Rename player', ({ name }) => <NameForm from={name} />],
  combine: [({ name }) => 'Combine ' + name + ' with…', CombineWith],
  merge: ['Combine players', CombinePlayers],
  courts: ['Courts & session', Courts],
  court: [({ slot }, S) => 'Court ' + E.courtLabel(S, slot), ({ slot }) => <Court slot={slot} detail />],
  stats: ['Game stats', Stats],
  details: [({ name }) => name, Detail],
  result: ['Winner', Result],
  fix: ['Correct players', Fix],
  swap: [({ name }) => name, Swap],
  standings: ['Standings', () => <Standings rows={E.wrapUp(useApp().S).rows} />],
  confirm: [({ title }) => title, Confirm],
  shuffle: ['Shuffle matches', ShuffleMatches],
};
export default function Sheets() {
  const { stack, S } = useApp(),
    top = stack.at(-1),
    [title] = all[top.type];
  return (
    <Dialog title={typeof title === 'string' ? title : title(top, S)}>
      {/* The sheets underneath stay as they are, with what was typed in them. */}
      {stack.map(({ uid, type, ...about }) => {
        const Body = all[type][1];
        return (
          <div key={uid} className="pane" hidden={uid !== top.uid}>
            <Body {...about} />
          </div>
        );
      })}
    </Dialog>
  );
}
