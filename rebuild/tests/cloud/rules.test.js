/* Who can open what in the database. Needs the Firebase emulators and Java: npm run test:rules */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import * as F from 'firebase/firestore/lite';

F.setLogLevel('silent');
const project = 'demo-palong-palo';
const apps = [];
async function person(name) {
  const app = initializeApp({ apiKey: 'demo', projectId: project }, name + Math.random());
  apps.push(app);
  const db = F.getFirestore(app);
  F.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  if (name === 'nobody') return { db };
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const token = JSON.stringify({ sub: name, email: name + '@example.com', email_verified: true });
  const { user } = await signInWithCredential(auth, GoogleAuthProvider.credential(token));
  return { db, uid: user.uid };
}
after(() => Promise.all(apps.map(deleteApp)));

const bytes = (n = 10) => F.Bytes.fromUint8Array(new Uint8Array(n));
const state = (rev, more = {}) => ({ v: 1, gen: 'g', rev, hist: 1, data: bytes(), at: F.serverTimestamp(), ...more });
const history = (rev, more = {}) => ({ v: 1, rev, data: bytes(), at: F.serverTimestamp(), ...more });
const at = (who, uid, part = 'state') => F.doc(who.db, 'users', uid, 'data', part);
const refused = (work) => assert.rejects(work, (e) => e.code === 'permission-denied');

const ana = await person('ana' + Date.now()),
  ben = await person('ben' + Date.now()),
  nobody = await person('nobody');

test('a person can create, read, update and delete their own data', async () => {
  await F.setDoc(at(ana, ana.uid), state(1));
  await F.setDoc(at(ana, ana.uid, 'history'), history(1));
  assert.equal((await F.getDoc(at(ana, ana.uid))).data().rev, 1);
  await F.setDoc(at(ana, ana.uid), state(2));
  await F.setDoc(at(ben, ben.uid), state(1));
  await F.deleteDoc(at(ben, ben.uid));
  assert.equal((await F.getDoc(at(ben, ben.uid))).exists(), false);
});
for (const [label, who] of [['another signed-in person', ben], ['someone signed out', nobody]])
  test(label + ' cannot read, list, change, add or delete it', async () => {
    await refused(F.getDoc(at(who, ana.uid)));
    await refused(F.getDoc(at(who, ana.uid, 'history')));
    await refused(F.getDocs(F.collection(who.db, 'users', ana.uid, 'data')));
    await refused(F.getDocs(F.collectionGroup(who.db, 'data')));
    await refused(F.getDocs(F.collection(who.db, 'users')));
    await refused(F.setDoc(at(who, ana.uid), state(3)));
    await refused(F.updateDoc(at(who, ana.uid), { rev: 3 }));
    await refused(F.setDoc(at(who, 'someone-new'), state(1)));
    await refused(F.deleteDoc(at(who, ana.uid)));
    assert.equal((await F.getDoc(at(ana, ana.uid))).data().rev, 2);
  });
test('a phone that is behind cannot overwrite newer data', async () => {
  for (const rev of [1, 2, 4]) await refused(F.setDoc(at(ana, ana.uid), state(rev)));
});
test('only the expected data fits', async () => {
  await refused(F.setDoc(at(ana, ana.uid), state(3, { extra: 1 })));
  await refused(F.setDoc(at(ana, ana.uid), state(3, { data: 'text' })));
  await refused(F.setDoc(at(ana, ana.uid), state(3, { data: bytes(900001) })));
  await refused(F.setDoc(at(ana, ana.uid), state(3, { at: new Date(0) })));
  await refused(F.setDoc(at(ana, ana.uid, 'other'), history(1)));
  await refused(F.setDoc(at(ben, ben.uid), state(5)));
  await refused(F.setDoc(F.doc(ana.db, 'users', ana.uid), { a: 1 }));
  await refused(F.setDoc(F.doc(ana.db, 'notes', 'x'), { a: 1 }));
  await F.setDoc(at(ana, ana.uid), state(3, { data: bytes(900000) }));
});
