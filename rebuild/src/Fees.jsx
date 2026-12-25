import { useState } from 'react';
import { amount, compute, set, LIMITS } from '../js/fees';
import { whoPays } from './model';
import { useApp, Stepper, selectAll } from './ui';

export const peso = (n) =>
  '₱' + n.toLocaleString('en-PH', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const count = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');

/* One line of the sums: what it is for, how many times what price, and what that comes to. */
function Line({ what, n, each, total }) {
  return (
    <div>
      <dt>
        {what}
        {each !== undefined && ', ' + n + ' × ' + peso(each)}
      </dt>
      <dd>{peso(total)}</dd>
    </div>
  );
}
export default function Fees() {
  const { d, act } = useApp(),
    { fees } = d,
    // What is in a field stays as it was typed until the field is left. The sums use the last real amount.
    [typed, setTyped] = useState({});
  const { players, left, courts } = whoPays(d),
    r = compute(fees, players, courts),
    wrong = Object.values(typed).find((text) => amount(text) === null);
  const save = (key, value, cue) => act((a) => set(a.fees, key, value), '', cue);
  const done = (key) => setTyped(({ [key]: _, ...others }) => others);
  function type(key, text) {
    const value = amount(text, LIMITS[key]);
    setTyped((t) => ({ ...t, [key]: text }));
    if (value !== null) save(key, value, null);
  }
  const field = (key, props) => (
    <input
      inputMode="decimal"
      enterKeyHint="done"
      autoComplete="off"
      maxLength={12}
      aria-invalid={amount(typed[key] ?? '') === null}
      value={typed[key] ?? peso(fees[key])}
      onFocus={selectAll}
      onChange={(e) => type(key, e.target.value.replace(/[^\d.,₱ ]/g, ''))}
      onBlur={() => amount(typed[key] ?? '') !== null && done(key)}
      onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
      {...props}
    />
  );
  return (
    <div className="fee">
      <p>
        {players ? count(players, 'player') : 'No players yet'}
        {left > 0 && ', ' + left + (left === 1 ? ' has left' : ' have left')} · {count(courts, 'court')}
      </p>
      <div className="row">
        <b className="mr-auto">Shuttlecocks used</b>
        <Stepper
          value={fees.used}
          min={0}
          max={LIMITS.used}
          label="shuttlecocks used"
          change={(used) => {
            done('used');
            save('used', used);
          }}
        >
          {field('used', {
            'aria-label': 'Shuttlecocks used',
            inputMode: 'numeric',
            maxLength: 3,
            value: typed.used ?? fees.used,
            onChange: (e) => type('used', e.target.value.replace(/\D/g, '')),
          })}
        </Stepper>
      </div>
      <div className="row">
        <b className="mr-auto">Extended courts</b>
        <div className="options" role="group" aria-label="Extended courts">
          {Array.from({ length: courts + 1 }, (_, i) => (
            <button key={i} aria-pressed={r.ext === i} onClick={() => save('ext', i)}>
              {i || 'None'}
            </button>
          ))}
        </div>
      </div>
      {players ? (
        <>
          <dl>
            <Line what="Court" n={players} each={fees.court} total={r.courtTotal} />
            <Line what="Shuttlecocks" n={fees.used} each={fees.price} total={r.shuttleTotal} />
            {r.ext > 0 && <Line what="Extended courts" n={r.ext} each={fees.extRate} total={r.extTotal} />}
            <Line what="Total costs" total={r.costs} />
            <Line what="Collected" n={players} each={fees.charge} total={r.collected} />
          </dl>
          <output className="sobra">
            <span>{r.sobra < 0 ? 'Short by' : 'Sobra'}</span> <b>{peso(Math.abs(r.sobra))}</b>
          </output>
          <p>Break even at {peso(r.breakEven)} each.</p>
          {r.maxShuttles !== null && (
            <p>
              {peso(fees.charge)} each{' '}
              {r.maxShuttles
                ? 'pays for up to ' + count(r.maxShuttles, 'shuttlecock') + '.'
                : 'does not pay for any shuttlecocks.'}
            </p>
          )}
        </>
      ) : (
        <p className="empty">Pick your players first. The fees are shared between them.</p>
      )}
      <div className="prices">
        {[
          ['court', 'Court, per player'],
          ['price', 'One shuttlecock'],
          ['extRate', 'One extended court'],
          ['charge', 'You charge, per player'],
        ].map(([key, label]) => (
          <label key={key}>
            <span>{label}</span>
            {field(key)}
          </label>
        ))}
      </div>
      {wrong !== undefined && (
        <p role="alert" className="error">
          “{wrong}” is not an amount. Type it like 190 or 190.50.
        </p>
      )}
    </div>
  );
}
