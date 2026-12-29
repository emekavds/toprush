// Conexión de TopRush con Firebase: cuenta de Google, progreso guardado y tabla del torneo.
// El juego carga nube.js, que sale de este archivo con:  npx esbuild servidor/nube.src.js --bundle --minify --outfile=nube.js
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, deleteUser, connectAuthEmulator, signInWithCredential } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, deleteDoc, runTransaction, serverTimestamp, collection, query, orderBy, limit, getDocs } from 'firebase/firestore/lite';

const C = window.NUBE_CONF, app = initializeApp(C), auth = getAuth(app), db = getFirestore(app);
if (C.emulador) { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectFirestoreEmulator(db, '127.0.0.1', 8080); }   // solo en las pruebas
const yo = () => { if (!auth.currentUser) throw new Error('sin-cuenta'); return auth.currentUser.uid; };
const guardado = () => doc(db, 'guardado', yo()), tiempo = (w, id) => doc(db, 'torneo', String(w), 'tiempos', id);
const N = window.NUBE = {
  get uid() { return auth.currentUser ? auth.currentUser.uid : ''; },
  get correo() { return auth.currentUser ? auth.currentUser.email || '' : ''; },
  entra: () => signInWithPopup(auth, new GoogleAuthProvider()),
  sale: () => signOut(auth),
  async lee() { const s = await getDoc(guardado()); return s.exists() ? { d: s.data().d, rev: s.data().rev } : null; },
  // guarda solo si en el servidor sigue la versión que conocíamos; si otro móvil ha guardado después, devuelve 0
  guarda: (d, rev) => runTransaction(db, async t => {
    const r = guardado(), s = await t.get(r); if ((s.exists() ? s.data().rev : 0) !== rev) return 0;
    t.set(r, { d, rev: rev + 1, at: serverTimestamp() }); return rev + 1;
  }),
  // apunta el tiempo si mejora el que hay; devuelve el que queda
  async pon(w, ms, n) {
    const r = tiempo(w, yo()), s = await getDoc(r), v = s.exists() ? s.data() : null, m = v ? Math.min(v.ms, ms) : ms;
    if (!v || m < v.ms || n !== v.n) await setDoc(r, { n, ms: m, at: serverTimestamp() }); return m;
  },
  async tabla(w) {
    const q = await getDocs(query(collection(db, 'torneo', String(w), 'tiempos'), orderBy('ms'), limit(50)));
    return q.docs.map(s => ({ id: s.id, n: String(s.data().n), ms: +s.data().ms, at: s.data().at ? s.data().at.toMillis() : 0 })).sort((a, b) => a.ms - b.ms || a.at - b.at);
  },
  async borra(semanas) { const u = auth.currentUser, id = yo(); await Promise.all(semanas.map(w => deleteDoc(tiempo(w, id)))); await deleteDoc(guardado()); try { await deleteUser(u); } catch (e) { await signOut(auth); } },
};
if (C.emulador) N.prueba = id => signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: id, email: id + '@prueba.test', email_verified: true })));
onAuthStateChanged(auth, () => dispatchEvent(new Event('nube')));
