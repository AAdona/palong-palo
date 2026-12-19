import { createContext, useContext, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { X, Check, Minus, Plus } from 'lucide-react';
import { defaults } from './model';

export const Context = createContext(null);
export const useApp = () => useContext(Context);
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
export function Avatar({ name }) {
  const colors = [
    '#bef58c',
    '#b3c9ff',
    '#ffc499',
    '#d9baff',
    '#7fe2d8',
    '#ffb2ca',
    '#f8d97d',
    '#99d6ff',
    '#b1e4ba',
    '#ffaf99',
  ];
  const i = defaults.indexOf(name);
  return (
    <span
      aria-hidden="true"
      className="avatar"
      style={{ background: colors[i < 0 ? name.charCodeAt(0) % 10 : i] }}
    >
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
export function Stepper({ value, min, max, change, label }) {
  return (
    <div className="flex items-center gap-2">
      <IconButton label={'Decrease ' + label} disabled={value <= min} onClick={() => change(value - 1)}>
        <Minus />
      </IconButton>
      <b className="tabular-nums">{value}</b>
      <IconButton label={'Increase ' + label} disabled={value >= max} onClick={() => change(value + 1)}>
        <Plus />
      </IconButton>
    </div>
  );
}
export function Dialog({ title, children }) {
  const { close, error } = useApp(),
    dialog = useRef();
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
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
        <div className="row mb-4">
          <h2 id="sheet-title">{title}</h2>
          <IconButton label="Close" onClick={close}>
            <X />
          </IconButton>
        </div>
        {children}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </div>
    </dialog>
  );
}
export function RosterPick({ name, selected, action }) {
  return (
    <motion.button layout className="pick" aria-pressed={selected} onClick={action}>
      <Avatar name={name} />
      <span>{name}</span>
      <i>{selected && <Check size={14} strokeWidth={3.4} />}</i>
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
