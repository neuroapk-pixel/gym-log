// Gym log: sharing through Firebase, a family code, photos as small images, and downloads.
import {firebaseConfig} from './config.js';

const FK = 'gymlog.family';
const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
const $ = s => document.getElementById(s);
const keep = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };

function newCode() {
  const b = new Uint8Array(24); crypto.getRandomValues(b);
  return Array.from(b, x => ABC[x % ABC.length]).join('');
}
const codeOk = c => typeof c === 'string' && /^[a-z0-9]{20,64}$/.test(c);
function codeFrom(text) {
  const m = String(text || '').match(/join=([a-z0-9]{20,64})/i);
  return m ? m[1].toLowerCase() : (codeOk(String(text || '').trim().toLowerCase()) ? String(text).trim().toLowerCase() : null);
}
function inviteLink(code) {
  const u = new URL(location.href); u.search = ''; u.hash = 'join=' + code;
  return u.href;
}

function takeJoinFromAddress() {
  const c = codeFrom(location.hash);
  if (c) {
    keep(FK, c);
    history.replaceState(null, '', location.pathname + location.search);
  }
  return read(FK);
}

function askFamily() {
  return new Promise(resolve => {
    const box = $('fam'); box.hidden = false;
    const err = $('famerr');
    const done = c => { keep(FK, c); box.hidden = true; resolve(c); };
    $('famjoin').onclick = () => {
      const c = codeFrom($('famlink').value);
      if (!c) {
        const t = $('famlink').value.trim();
        err.textContent = /github\.io|gym-log/i.test(t)
          ? "That's the app's own address, not your family's join link. The join link ends in #join= and a long code. Open the Gym log where your family log is, tap Invite, copy that link and paste it here."
          : "That doesn't look like a Gym log join link. Open the Gym log where your family log is, tap Invite, copy that link and paste it here.";
        err.hidden = false; return;
      }
      done(c);
    };
    $('famnew').onclick = () => {
      if (!confirm('This starts a separate, empty log. If your family already has a log, paste its join link instead.\n\nStart a new log?')) return;
      done(newCode());
    };
  });
}

async function shrinkToDataUrl(blob, max = 600000) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    for (const [side, q] of [[900, .72], [800, .66], [700, .62], [600, .58], [520, .55], [420, .5]]) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const d = c.toDataURL('image/jpeg', q);
      if (d.length < max) return d;
    }
    throw {code: 'too_large', message: 'That photo is too large. Try another one.'};
  } finally { URL.revokeObjectURL(url); }
}

const assets = {
  async upload(blob, opts) { return {id: null, url: await shrinkToDataUrl(blob, opts && opts.max || 600000)}; },
  async delete() {},
};

const downloads = {
  async save({filename, data}) {
    const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
    const a = document.createElement('a'); a.href = url; a.download = filename;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  },
};

const err = e => ({code: String(e && e.code || 'unavailable').replace(/^firestore\//, '').replace(/-/g, '_'), message: e && e.message});

async function start() {
  if (!firebaseConfig) return {db: null, assets, downloads};
  let fam = takeJoinFromAddress();
  if (!codeOk(fam)) fam = await askFamily();
  window.gymInvite = inviteLink(fam);
  const inv = $('inv'); if (inv) inv.hidden = false;

  const [{initializeApp}, A, F] = await Promise.all([
    import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
  const app = initializeApp(firebaseConfig);
  const auth = A.initializeAuth(app, {persistence: [A.indexedDBLocalPersistence, A.browserLocalPersistence]});
  const fs = F.initializeFirestore(app, {localCache: F.persistentLocalCache({tabManager: F.persistentMultipleTabManager()})});

  const slow = setTimeout(() => { const n = $('note'); if (n && !auth.currentUser) { n.textContent = 'Connecting. The first time needs signal.'; n.hidden = false; } }, 8000);
  await new Promise(res => {
    let tries = 0;
    const off = A.onAuthStateChanged(auth, u => {
      if (u) { off(); res(); return; }
      const go = () => A.signInAnonymously(auth).catch(() => setTimeout(go, Math.min(30000, 3000 * ++tries)));
      go();
    });
  });
  clearTimeout(slow);

  const ref = k => { const [c, id] = k.split('/'); return F.doc(fs, 'families', fam, c, id); };
  const db = {
    doc(k) {
      const r = ref(k);
      return {
        set: o => F.setDoc(r, JSON.parse(JSON.stringify(o))).catch(e => { throw err(e); }),
        delete: () => F.deleteDoc(r).catch(e => { throw err(e); }),
        // Read the newest copy and write a combined one, so two phones saving at once keep both changes.
        merge: fn => F.runTransaction(fs, async tx => {
          const s = await tx.get(r);
          const next = fn(s.exists() ? s.data() : null);
          if (next == null) tx.delete(r); else tx.set(r, JSON.parse(JSON.stringify(next)));
          return next;
        }).catch(e => { const x = err(e); if (!['permission_denied', 'invalid_argument', 'unauthenticated', 'quota_exceeded'].includes(x.code)) x.code = 'unavailable'; throw x; }),
      };
    },
    collection(c) {
      return {
        onSnapshot(next, fail) {
          return F.onSnapshot(F.collection(fs, 'families', fam, c), {includeMetadataChanges: true},
            s => next({docs: s.docs.map(d => ({id: d.id, data: () => d.data()})), metadata: {fromCache: s.metadata.fromCache}}),
            e => fail && fail(err(e)));
        },
      };
    },
  };
  return {db, assets, downloads};
}

start().then(x => window.gymResolve(x), e => { console.error(e); window.gymResolve({db: null, assets, downloads}); });

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
