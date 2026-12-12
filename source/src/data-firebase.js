// Firebase-backed data layer. Same interface as data-mock.js.
import { initializeApp } from 'firebase/app';
import {
  getAuth, onAuthStateChanged, signInAnonymously, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, signOut, updatePassword, setPersistence, browserLocalPersistence, sendPasswordResetEmail
} from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, onSnapshot, setDoc, updateDoc, deleteDoc, getDoc, getDocs,
  writeBatch, increment, serverTimestamp, deleteField, runTransaction
} from 'firebase/firestore';

export const DOMAIN = 'gearflow.app';
const emailFor = u => { const t = String(u).trim().toLowerCase(); return t.includes('@') ? t : t.replace(/[^a-z0-9._-]/g, '') + '@' + DOMAIN; };

export function createData(config) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  setPersistence(auth, browserLocalPersistence).catch(() => {});
  let fs;
  try { fs = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); }
  catch (e) { fs = initializeFirestore(app, {}); }
  const ref = p => doc(fs, p);
  const col = p => collection(fs, p);
  const snapDocs = s => s.docs.map(d => ({ id: d.id, ...d.data() }));

  return {
    kind: 'firebase',
    onUser(cb) { return onAuthStateChanged(auth, u => cb(u ? { uid: u.uid, anon: u.isAnonymous } : null)); },
    async anon() { if (!auth.currentUser) await signInAnonymously(auth); return auth.currentUser.uid; },
    async staffLogin(username, password) { await signInWithEmailAndPassword(auth, emailFor(username), password); return auth.currentUser.uid; },
    async createStaffAccount(username, password) {
      // Uses a second app instance so the admin stays signed in.
      const second = initializeApp(config, 'second-' + Date.now());
      const a2 = getAuth(second);
      const cred = await createUserWithEmailAndPassword(a2, emailFor(username), password);
      const uid = cred.user.uid; await signOut(a2); return uid;
    },
    async createOwnAccount(username, password) { const c = await createUserWithEmailAndPassword(auth, emailFor(username), password); return c.user.uid; },
    async resetPassword(u) { const e = emailFor(u); if (e.endsWith('@' + DOMAIN)) throw { code: 'no-email' }; await sendPasswordResetEmail(auth, e); },
    async changePassword(pw) { await updatePassword(auth.currentUser, pw); },
    async logout() { await signOut(auth); },
    uid() { return auth.currentUser ? auth.currentUser.uid : null; },

    sub(path, cb, err) { return onSnapshot(col(path), { includeMetadataChanges: true }, s => cb(snapDocs(s), { cache: s.metadata.fromCache, pending: s.metadata.hasPendingWrites }), e => err && err(e)); },
    subDoc(path, cb, err) { return onSnapshot(ref(path), s => cb(s.exists() ? { id: s.id, ...s.data() } : null, { cache: s.metadata.fromCache }), e => err && err(e)); },
    async get(path) { const s = await getDoc(ref(path)); return s.exists() ? { id: s.id, ...s.data() } : null; },
    async list(path) { return snapDocs(await getDocs(col(path))); },
    set(path, data, merge) { return setDoc(ref(path), data, merge ? { merge: true } : {}); },
    update(path, data) { return updateDoc(ref(path), data); },
    del(path) { return deleteDoc(ref(path)); },
    async batch(ops) {
      for (let i = 0; i < ops.length; i += 400) {
        const b = writeBatch(fs);
        for (const o of ops.slice(i, i + 400)) {
          if (o.t === 'set') b.set(ref(o.p), o.d, o.merge ? { merge: true } : {});
          else if (o.t === 'update') b.update(ref(o.p), o.d);
          else b.delete(ref(o.p));
        }
        await b.commit();
      }
    },
    async tx(path, fn) { return runTransaction(fs, async t => { const r = ref(path); const s = await t.get(r); const next = fn(s.exists() ? s.data() : null); if (next) t.set(r, next); }); },
    inc: n => increment(n),
    now: () => serverTimestamp(),
    delField: () => deleteField(),
    newId: () => doc(col('x')).id,
  };
}
