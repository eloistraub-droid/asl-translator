import { groupRecordings } from './utils/signGroups.js';
import { initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { addDoc, collection, doc, getFirestore, onSnapshot, serverTimestamp, writeBatch } from 'firebase/firestore';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const configured = ['apiKey', 'authDomain', 'projectId', 'appId'].every((key) =>
  config[key] && !String(config[key]).startsWith('your_'));
const app = configured ? initializeApp(config) : null;
const database = app ? getFirestore(app) : null;
const auth = app ? getAuth(app) : null;
export const adminUid = import.meta.env.VITE_ADMIN_UID || '';

export function subscribeSigns(onSigns, onError) {
  if (!database) return () => {};
  return onSnapshot(collection(database, 'asl_signs'), (snapshot) => {
    const signs = snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() }));
    signs.sort((a, b) => a.word.localeCompare(b.word));
    onSigns(groupRecordings(signs));
  }, onError);
}

export function subscribeAuth(onUser) {
  if (!auth) return () => {};
  return onAuthStateChanged(auth, onUser);
}

export function login(email, password) {
  if (!auth) throw new Error('Add Firebase configuration first.');
  return signInWithEmailAndPassword(auth, email, password);
}

export function logout() {
  if (!auth) return Promise.resolve();
  return signOut(auth);
}

export function saveSign(word, handCount, samples) {
  if (!database) throw new Error('Add Firebase configuration first.');
  return addDoc(collection(database, 'asl_signs'), {
    word: word.trim(),
    handCount,
    samples: samples.map((vector) => ({ vector })),
    createdAt: serverTimestamp(),
  });
}

export function deleteSigns(ids) {
  if (!database) throw new Error('Add Firebase configuration first.');
  const batch = writeBatch(database);
  for (const id of ids) batch.delete(doc(database, 'asl_signs', id));
  return batch.commit();
}
