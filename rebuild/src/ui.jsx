import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { animate, useReducedMotion } from 'framer-motion';
import { motion } from 'framer-motion';
import { X, ArrowLeft, Check, Minus, Plus, Undo2 } from 'lucide-react';

export const Context = createContext(null);
export const useApp = () => useContext(Context);
/* The shuttlecock of the logo, in the colour of the theme. The icon files have their own copy. */
export function Mark() {
  return (
    <svg className="mark" viewBox="0 0 48 48" aria-hidden="true">
      <path d="M4 20 21 3l6 1-15 16zm11 1L31 3l13 1-17 20zm13 6L46 7l-2 14-13 12zM9 24l15 3 4 9-5 5a11 11 0 0 1-16-15z" />
    </svg>
  );
}
/* One screen of the app. The page fills the middle, and `bar` stays under it. Only long lists scroll, in
   their own box: the middle itself does when the screen is too low for the page. */
let shown = false;
export function Screen({ bar, children }) {
  const { d, saveError } = useApp(),
    under = useRef();
  // Messages sit right above the bar, whatever its height.
  useLayoutEffect(() => {
    const size = () =>
      document.documentElement.style.setProperty('--bar', (under.current?.offsetHeight ?? 0) + 'px');
    const watch = new ResizeObserver(size);
    size();
    if (under.current) watch.observe(under.current);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    const title = document.querySelector('h1');
    if (!title) return;
    document.getElementById('app').scrollTop = 0;
    // The button that led to this screen is gone, and keys only scroll the middle while the focus is in it.
    if (shown && document.activeElement === document.body) title.focus({ preventScroll: true });
    shown = true;
  }, []);
  return (
    <>
      <motion.div layoutScroll className="scroll">
        <div className="wrap">
          {(d.readError || saveError) && (
            <p role="alert" className="error">
              This device can’t save changes. Keep the app open until you’ve written down your results.
            </p>
          )}
          {children}
        </div>
      </motion.div>
      {bar && (
        <div className="bar" ref={under}>
          <div className="wrap">{bar}</div>
        </div>
      )}
    </>
  );
}
/* A list that can be longer than its place. Then it scrolls, and fades out at the bottom while there is more.
   As long as it fits nothing is cut off, so that a name can fly from one list to another. */
function fit(el) {
  // Not scrollHeight: that counts what is still flying in.
  const end = Math.max(0, ...Array.from(el.children, (e) => e.offsetTop + e.offsetHeight));
  el.toggleAttribute('data-scrolls', end > el.clientHeight);
  el.toggleAttribute('data-more', end > el.scrollTop + el.clientHeight + 4);
}
export function Box({ ref, className, children }) {
  const own = useRef(),
    box = ref ?? own;
  useLayoutEffect(() => fit(box.current));
  useEffect(() => {
    const el = box.current,
      look = () => fit(el),
      size = new ResizeObserver(look);
    size.observe(el);
    el.addEventListener('scroll', look, { passive: true });
    return () => {
      size.disconnect();
      el.removeEventListener('scroll', look);
    };
  }, []);
  return (
    <motion.div layoutScroll ref={box} className={'box ' + className}>
      {children}
    </motion.div>
  );
}
/* Parts of a page that are next to each other on a wide screen. On a phone these choose which one is shown:
   the page gives the others the class `off`. */
export function Tabs({ value, change, items }) {
  return (
    <div className="tabs" role="group" aria-label="Show">
      {items.map(([v, text, count]) => (
        <button key={v} aria-pressed={v === value} onClick={() => change(v)}>
          {text}
          {count !== undefined && <small>{count}</small>}
        </button>
      ))}
    </div>
  );
}
export function IconButton({ label, children, className = '', ...props }) {
  return (
    <button type="button" title={label} aria-label={label} className={'icon ' + className} {...props}>
      {children}
    </button>
  );
}
export function CourtIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="23"
      height="23"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden="true"
    >
      <rect x="1.8" y="4.5" width="20.4" height="15" rx="2" />
      <path d="M12 3v18M6 5v14M18 5v14M6 12h12" />
    </svg>
  );
}
/* Initials only: colour is kept for meaning (live, team B, waiting), not decoration. */
export function Avatar({ name }) {
  return (
    <span aria-hidden="true" className="avatar">
      {Array.from(name)[0]?.toUpperCase()}
    </span>
  );
}
export function Toggle({ on, label, action }) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={on}
      className="toggle"
      onClick={action}
    >
      <span />
    </button>
  );
}
export const count = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
/* For a field with a number in it: typing replaces the number, because it is selected when the field is
   entered. Safari then still puts the cursor where the finger or the mouse was, so it is selected again once
   the tap is over, unless something was typed by then. In a field that was entered already, a tap places the
   cursor as usual. */
let entering = false;
export const replaceable = {
  onFocus: ({ target }) => target.select(),
  onPointerDown: ({ target }) => (entering = target !== document.activeElement),
  onInput: () => (entering = false),
  onClick({ target }) {
    setTimeout(() => entering && target.selectionStart === target.selectionEnd && target.select());
  },
};
/* Shows the number between − and +. A field to type it in can take its place. */
export function Stepper({ value, min, max, change, label, children }) {
  return (
    <div className="flex items-center gap-2">
      <IconButton label={'Decrease ' + label} disabled={value <= min} onClick={() => change(value - 1)}>
        <Minus />
      </IconButton>
      {children ?? <b className="tabular-nums">{value}</b>}
      <IconButton label={'Increase ' + label} disabled={value >= max} onClick={() => change(value + 1)}>
        <Plus />
      </IconButton>
    </div>
  );
}
export function Toast() {
  const { toast } = useApp();
  return (
    toast && (
      <div className="toast">
        {toast.text}
        {toast.undo && (
          <button onClick={toast.undo}>
            <Undo2 /> Undo
          </button>
        )}
      </div>
    )
  );
}
/* One window for every sheet. The newest is shown; the ones it was opened from wait underneath.
   A `full` one is a page of its own on a phone, exactly as high as the screen. */
export function Dialog({ title, full, children }) {
  const { close, back, stack, error } = useApp(),
    dialog = useRef(),
    heading = useRef(),
    depth = useRef(stack.length);
  const top = stack.at(-1);
  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  // A sheet that was just opened starts at its title. One that is returned to is as it was left.
  useLayoutEffect(() => {
    const el = dialog.current,
      { scroll = 0, focus } = top.place ?? {};
    if (stack.length !== depth.current) el.dataset.step = stack.length > depth.current ? 'on' : 'back';
    depth.current = stack.length;
    el.scrollTop = scroll;
    (focus?.isConnected ? focus : heading.current).focus({ preventScroll: true });
  }, [top.uid]);
  return (
    <dialog
      ref={dialog}
      className={full ? 'full' : ''}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
      aria-labelledby="sheet-title"
    >
      <div className="sheet">
        <div className="sheet-head">
          <div className="row">
            {stack.length > 1 && (
              <IconButton label="Back" onClick={() => back()}>
                <ArrowLeft />
              </IconButton>
            )}
            <h2 id="sheet-title" ref={heading} tabIndex={-1}>
              {title}
            </h2>
            <IconButton label="Close" onClick={close}>
              <X />
            </IconButton>
          </div>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </div>
        {children}
      </div>
      {/* Sheets that stay open confirm each change here: the page behind them is inert. */}
      <div className="sheet-toast" role="status">
        <Toast />
      </div>
    </dialog>
  );
}
export const levelNames = { newbie: 'Newbie', beginner: 'Beginner', intermediate: 'Intermediate' };
/* One to three bars. Decorative: the level is always written out next to it or in its control. */
export function LevelBars({ level }) {
  const filled = Object.keys(levelNames).indexOf(level) + 1;
  return (
    <svg className="bars" viewBox="0 0 14 12" aria-hidden="true">
      {[4, 8, 12].map((h, i) => (
        <rect key={h} x={i * 5} y={12 - h} width="4" height={h} rx="1" opacity={i < filled ? 1 : 0.3} />
      ))}
    </svg>
  );
}
/* How long the tiles take to change places. */
export const MOVE = 300;
export function RosterPick({ name, level, selected, action }) {
  return (
    <motion.button
      layout="position"
      transition={{ layout: { duration: MOVE / 1000, ease: [0.2, 0, 0, 1] } }}
      className="pick"
      aria-pressed={selected}
      onClick={action}
    >
      {selected ? (
        <span aria-hidden="true" className="avatar on">
          <Check size={15} strokeWidth={3.4} />
        </span>
      ) : (
        <Avatar name={name} />
      )}
      <span>
        {name}
        {level && <span className="sr-only">, {levelNames[level]}</span>}
      </span>
      {level && <LevelBars level={level} />}
    </motion.button>
  );
}
export function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 32 }, (_, i) => (
        <i key={i} style={{ '--i': i, '--x': ((i * 47) % 100) + '%', '--delay': (i % 9) * 0.05 + 's' }} />
      ))}
    </div>
  );
}
/* Counts up to a real value once. Screen readers get the true figure from the start, and a
   safety timer lands on it even if animation frames never run (background tab, slow phone). */
export function CountUp({ value, suffix = '', delay = 0 }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (reduced || document.hidden) return setShown(value);
    setShown(0);
    const run = animate(0, value, {
      duration: 0.9,
      delay,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setShown(Math.round(v)),
    });
    const safety = setTimeout(() => setShown(value), (delay + 1.2) * 1000);
    return () => {
      run.stop();
      clearTimeout(safety);
    };
  }, [value]);
  return (
    <>
      <span aria-hidden="true">
        {shown}
        {suffix}
      </span>
      <span className="sr-only">
        {value}
        {suffix}
      </span>
    </>
  );
}
