import { useEffect } from 'react';
import { motion } from 'framer-motion';

/* The matchmaking reveal. It only shows matches that are already saved: closing it, or never
   seeing it, changes nothing. A tap anywhere dismisses it at once. */
const ease = [0.16, 1, 0.3, 1];
const say = (m) => 'Court ' + m.label + ': ' + m.a.join(' and ') + ' versus ' + m.b.join(' and ');

function Card({ m, i, big }) {
  const t = i * 0.16;
  const name = (n, side, k) => (
    <motion.span
      key={n}
      initial={{ opacity: 0, y: 26, scale: 0.86 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: t + 0.05 + k * 0.06, duration: 0.36, ease }}
    >
      {n}
    </motion.span>
  );
  return (
    <span className={'rv-card' + (big ? ' big' : '')}>
      <svg className="rv-lines" viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true">
        <motion.rect
          x="1"
          y="1"
          width="198"
          height="98"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ delay: t + 0.18, duration: 0.5, ease }}
        />
        <motion.path
          d="M100 0V100M0 50H200"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ delay: t + 0.32, duration: 0.4, ease }}
        />
      </svg>
      <motion.span
        className="rv-team a"
        initial={{ x: -70 }}
        animate={{ x: 0 }}
        transition={{ delay: t + 0.22, duration: 0.42, ease }}
      >
        {m.a.map((n, k) => name(n, 'a', k))}
      </motion.span>
      <motion.b
        className="rv-vs"
        initial={{ scale: 2.4, rotate: -14, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ delay: t + 0.5, type: 'spring', stiffness: 520, damping: 18 }}
      >
        VS
      </motion.b>
      <motion.span
        className="rv-team b"
        initial={{ x: 70 }}
        animate={{ x: 0 }}
        transition={{ delay: t + 0.22, duration: 0.42, ease }}
      >
        {m.b.map((n, k) => name(n, 'b', k + 2))}
      </motion.span>
      <motion.span
        className="rv-court"
        initial={{ y: '110%' }}
        animate={{ y: 0 }}
        transition={{ delay: t + 0.66, duration: 0.34, ease }}
      >
        COURT <b>{m.label}</b>
      </motion.span>
      <motion.i
        className="rv-impact"
        aria-hidden="true"
        initial={{ scale: 0.2, opacity: 0.7 }}
        animate={{ scale: 2.6, opacity: 0 }}
        transition={{ delay: t + 0.56, duration: 0.6, ease: 'easeOut' }}
      />
    </span>
  );
}

export default function Reveal({ reveal, dismiss }) {
  const { matches, mode } = reveal;
  const full = mode === 'full';
  useEffect(() => {
    const id = setTimeout(dismiss, (full ? 2300 : 2800) + matches.length * 160);
    return () => clearTimeout(id);
  }, [reveal]);
  const label = matches.map(say).join('. ');
  if (!full)
    return (
      <motion.div
        className="rv-compact"
        initial={{ y: -40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.26, ease }}
      >
        <span className="sr-only" role="status">
          {label}
        </span>
        {matches.map((m) => (
          <p key={m.id} aria-hidden="true">
            <b>{m.label}</b>
            <span>{m.a.join(' & ')}</span>
            <i>vs</i>
            <span className="b">{m.b.join(' & ')}</span>
          </p>
        ))}
      </motion.div>
    );
  return (
    <motion.button
      type="button"
      className="reveal"
      onClick={dismiss}
      aria-label="Dismiss match reveal"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
    >
      <span className="sr-only" role="status">
        {label}
      </span>
      <motion.span
        className="rv-kicker"
        initial={{ opacity: 0, letterSpacing: '0.5em' }}
        animate={{ opacity: 1, letterSpacing: '0.18em' }}
        transition={{ duration: 0.5, ease }}
        aria-hidden="true"
      >
        {matches.length > 1 ? 'MATCHES READY' : 'NEXT UP'}
      </motion.span>
      <span className="rv-stack" aria-hidden="true">
        {matches.map((m, i) => (
          <Card key={m.id} m={m} i={i} big={matches.length === 1} />
        ))}
      </span>
      <span className="rv-skip" aria-hidden="true">
        Tap to continue
      </span>
    </motion.button>
  );
}
