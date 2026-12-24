import { useEffect, useRef, useState } from 'react';
import { createSync } from './sync';

export const available = !!(import.meta.env.VITE_FIREBASE_API_KEY && import.meta.env.VITE_FIREBASE_PROJECT_ID);
const CHECK = 20000;
const SIGN_IN = {
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
  'auth/network-request-failed': 'Connect to the internet to sign in.',
  'auth/unauthorized-domain': 'Google sign-in is not set up for this web address yet.',
};
const QUIET = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];

/* Signing in, and keeping the account in step with this phone. Firebase is downloaded only when
   someone is signed in here or opens Settings. */
export function useCloud({ latest, commit, data, ask, message, fail }) {
  const [status, setStatus] = useState({ phase: 'off' });
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const parts = useRef(null),
    sync = useRef(null),
    calls = useRef({});
  calls.current = { ask, message, commit };

  function prepare() {
    if (!available || latest.current.readError) return;
    parts.current ??= import('./cloud').then(
      (firebase) => {
        sync.current = createSync({
          cloud: firebase.cloud,
          get: () => latest.current,
          commit: (next) => calls.current.commit(next),
          online: () => navigator.onLine,
          onStatus: setStatus,
          onAsk: (kind) => calls.current.ask(kind),
          onGone: () =>
            calls.current.message('Your cloud data was deleted, so syncing stopped. Everything is still on this phone.'),
        });
        firebase.watchUser((next) => {
          setUser(next && { email: next.email });
          setReady(true);
          if (next && sync.current.user?.uid !== next.uid) sync.current.attach({ uid: next.uid });
          else if (!next && sync.current.user) sync.current.detach();
        });
        return firebase;
      },
      () => {
        // The next tap on Sign in, or the next check, tries again.
        parts.current = null;
        setReady(true);
      },
    );
    return parts.current;
  }
  useEffect(() => {
    if (latest.current.cloud?.on) prepare();
    const check = () => {
      if (latest.current.cloud?.on && !parts.current) prepare();
      sync.current?.run();
    };
    const seen = () => check();
    const tick = setInterval(() => document.visibilityState === 'visible' && check(), CHECK);
    addEventListener('online', check);
    document.addEventListener('visibilitychange', seen);
    return () => {
      clearInterval(tick);
      removeEventListener('online', check);
      document.removeEventListener('visibilitychange', seen);
    };
  }, []);
  useEffect(() => sync.current?.changed(), [data]);

  async function signIn() {
    if (!navigator.onLine) return fail(SIGN_IN['auth/network-request-failed']);
    try {
      const firebase = await prepare();
      if (!firebase) return fail('Google sign-in could not load. Check your connection and try again.');
      await firebase.signIn();
    } catch (e) {
      if (!QUIET.includes(e.code)) fail(SIGN_IN[e.code] ?? 'Google sign-in did not work. Try again.');
    }
  }
  return {
    available: available && !data.readError,
    ready,
    user,
    status,
    prepare,
    signIn,
    signOut: () => sync.current.detach(),
    erase: () => sync.current.erase(),
    choose: (keep) => sync.current.choose(keep),
    answer: (what) => sync.current.answer(what),
  };
}
