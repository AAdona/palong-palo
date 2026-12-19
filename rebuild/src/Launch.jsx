import { useEffect } from 'react';
import { motion } from 'framer-motion';

/* About 1.3 s, once per browser session, skipped with reduced motion. The app is already
   mounted underneath, so a tap anywhere reaches it immediately after dismissing. */
const ease = [0.16, 1, 0.3, 1];
// A clear: low from the back-left, peaking, dropping steeply to the far right.
const P0 = [-20, 640],
  P1 = [150, 120],
  P2 = [410, 300];
const arc = `M${P0} Q ${P1} ${P2}`;
// Points along the same curve, with the shuttle's nose pointing along its flight.
const flight = Array.from({ length: 13 }, (_, i) => {
  const t = i / 12,
    u = 1 - t;
  const at = (k) => u * u * P0[k] + 2 * u * t * P1[k] + t * t * P2[k];
  const dx = 2 * u * (P1[0] - P0[0]) + 2 * t * (P2[0] - P1[0]),
    dy = 2 * u * (P1[1] - P0[1]) + 2 * t * (P2[1] - P1[1]);
  return { x: at(0), y: at(1), r: (Math.atan2(dy, dx) * 180) / Math.PI };
});

export default function Launch({ done }) {
  useEffect(() => {
    const id = setTimeout(done, 1350);
    return () => clearTimeout(id);
  }, []);
  return (
    <motion.button
      type="button"
      className="launch"
      onClick={done}
      aria-label="Skip intro"
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
    >
      <svg viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <g className="l-court">
          {['M40 120H350V724H40Z', 'M40 422H350', 'M195 120V724', 'M40 330H350M40 514H350'].map((d, i) => (
            <motion.path
              key={d}
              d={d}
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ delay: 0.1 + i * 0.07, duration: 0.55, ease }}
            />
          ))}
        </g>
        <motion.path
          className="l-trail"
          d={arc}
          initial={{ pathLength: 0, opacity: 1 }}
          animate={{ pathLength: 1, opacity: [1, 1, 0] }}
          transition={{ duration: 0.7, ease: [0.35, 0, 0.6, 1], opacity: { duration: 1.05, times: [0, 0.7, 1] } }}
        />
        <motion.g
          initial={{ x: P0[0], y: P0[1], rotate: flight[0].r }}
          animate={{ x: flight.map((p) => p.x), y: flight.map((p) => p.y), rotate: flight.map((p) => p.r) }}
          transition={{ duration: 0.7, ease: [0.35, 0, 0.6, 1] }}
        >
          {/* Cork leads, feathers trail: nose on +x. */}
          <circle className="l-bird" cx="7" cy="0" r="4" />
          <path className="l-bird" d="M4 -3 -10 -8 -10 8 4 3z" opacity="0.85" />
        </motion.g>
      </svg>
      <motion.span
        className="l-mark"
        initial={{ scale: 1.7, opacity: 0, skewX: -8 }}
        animate={{ scale: 1, opacity: 1, skewX: 0 }}
        transition={{ delay: 0.62, type: 'spring', stiffness: 480, damping: 20 }}
      >
        PALONG<span>PALO</span>
      </motion.span>
      <motion.i
        className="l-flash"
        aria-hidden="true"
        initial={{ scaleX: 0, opacity: 0.9 }}
        animate={{ scaleX: 1, opacity: 0 }}
        transition={{ delay: 0.66, duration: 0.5, ease: 'easeOut' }}
      />
    </motion.button>
  );
}
