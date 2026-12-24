/* The only file that uses Firebase. It is loaded on its own, and only for people who sign in. */
import { initializeApp } from 'firebase/app';
import {
  initializeAuth,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  connectAuthEmulator,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Bytes,
  connectFirestoreEmulator,
  doc,
  getFirestore,
  runTransaction,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore/lite';

const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
});
const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  popupRedirectResolver: browserPopupRedirectResolver,
});
const db = getFirestore(app);
/* Local test servers. Removed from the production build. */
if (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATOR) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

const place = (uid, part) => doc(db, 'users', uid, 'data', part);
const PARTS = ['state', 'history'];
/* Weak court Wi-Fi can leave a request hanging. */
const soonEnough = (work) => {
  let timer;
  const late = new Promise((_, no) => {
    timer = setTimeout(() => no(Object.assign(Error('Timed out'), { code: 'deadline-exceeded' })), 25000);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
};

export const watchUser = (tell) => onAuthStateChanged(auth, tell);
export const signIn = () => {
  const google = new GoogleAuthProvider();
  google.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(auth, google);
};
export const cloud = {
  transact: (uid, work) =>
    soonEnough(
      runTransaction(db, (t) =>
        work({
          async read(part) {
            const found = await t.get(place(uid, part));
            if (!found.exists()) return null;
            const value = found.data();
            return { ...value, data: value.data.toUint8Array() };
          },
          write: (part, value) =>
            t.set(place(uid, part), { ...value, data: Bytes.fromUint8Array(value.data), at: serverTimestamp() }),
        }),
      ),
    ),
  async remove(uid) {
    const batch = writeBatch(db);
    for (const part of PARTS) batch.delete(place(uid, part));
    await soonEnough(batch.commit());
  },
  signOut: () => signOut(auth),
};
