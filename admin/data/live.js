import { createFirestore } from '../../shared/firestore.js';

const AUTH_MSG = {
  INVALID_LOGIN_CREDENTIALS: "That email and password don't match. Check them, or reset your password.",
  EMAIL_NOT_FOUND: "That email and password don't match. Check them, or reset your password.",
  INVALID_PASSWORD: "That email and password don't match. Check them, or reset your password.",
  INVALID_EMAIL: "That email address doesn't look right.",
  USER_DISABLED: 'This login has been switched off. Ask the site owner.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many tries. Wait a few minutes, or reset your password.',
  EXPIRED_OOB_CODE: 'This link has expired. Ask for a new one.',
  INVALID_OOB_CODE: 'This link was already used or is broken. Ask for a new one.',
  WEAK_PASSWORD: 'Choose a longer password, at least 8 characters.',
  TOKEN_EXPIRED: 'Your sign-in has ended. Please sign in again.',
  INVALID_REFRESH_TOKEN: 'Your sign-in has ended. Please sign in again.',
  USER_NOT_FOUND: 'Your sign-in has ended. Please sign in again.',
};

function authError(data) {
  const code = String(data?.error?.message || '').split(' ')[0];
  const e = new Error(AUTH_MSG[code] || 'Sign-in failed. Please try again.');
  e.code = code;
  return e;
}

function decodeJwt(token) {
  const p = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(p.padEnd(Math.ceil(p.length / 4) * 4, '='));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
}

export function createLiveBackend(kit) {
  const { apiKey, projectId } = kit.firebase;
  const KEY = `kit:session:${projectId}`;
  const api = kit.apiBase || '/api';
  let session = null;
  let refreshing = null;

  function setSession(idToken, refreshToken) {
    const c = decodeJwt(idToken);
    session = { uid: c.user_id || c.sub, email: c.email, idToken, refreshToken, exp: c.exp * 1000, claims: c };
    try { localStorage.setItem(KEY, JSON.stringify({ refreshToken, uid: session.uid })); } catch {}
    return session;
  }

  async function idt(method, body) {
    let res;
    try {
      res = await fetch(`https://identitytoolkit.googleapis.com/v1/${method}?key=${apiKey}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
    } catch { throw Object.assign(new Error("Can't reach Firebase. Check your connection."), { offline: true }); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw authError(data);
    return data;
  }

  async function refresh(refreshToken) {
    let res;
    try {
      res = await fetch(`https://securetoken.googleapis.com/v1/token?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken }),
      });
    } catch { throw Object.assign(new Error("Can't reach Firebase. Check your connection."), { offline: true }); }
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw authError(d);
    return setSession(d.id_token, d.refresh_token);
  }

  const auth = {
    async restore() {
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
      if (!saved?.refreshToken) return null;
      try { return await refresh(saved.refreshToken); }
      catch (e) { if (e.offline) throw e; localStorage.removeItem(KEY); return null; }
    },
    async signIn(email, password) {
      const d = await idt('accounts:signInWithPassword', { email, password, returnSecureToken: true });
      return setSession(d.idToken, d.refreshToken);
    },
    async signOut() { session = null; localStorage.removeItem(KEY); },
    sendReset: (email) => idt('accounts:sendOobCode', { requestType: 'PASSWORD_RESET', email }),
    checkReset: (oobCode) => idt('accounts:resetPassword', { oobCode }).then((d) => d.email),
    confirmReset: (oobCode, newPassword) => idt('accounts:resetPassword', { oobCode, newPassword }).then((d) => d.email),
    async token() {
      if (!session) throw new Error('Your sign-in has ended. Please sign in again.');
      if (Date.now() > session.exp - 120000) {
        refreshing ||= refresh(session.refreshToken).finally(() => { refreshing = null; });
        await refreshing;
      }
      return session.idToken;
    },
    get session() { return session; },
  };

  const db = createFirestore({ projectId, getToken: () => auth.token() });

  async function fn(name, body = {}) {
    const token = await auth.token();
    let res;
    try {
      res = await fetch(`${api}/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
    } catch { throw new Error("Can't reach the server. Check your connection and try again."); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'The server did not answer properly. Try again in a minute.'), { status: res.status, data });
    return data;
  }

  async function upload(file, { folder, onProgress } = {}) {
    const sig = await fn('media', { action: 'sign', folder });
    const form = new FormData();
    form.append('file', file.blob, file.name);
    for (const [k, v] of Object.entries(sig.params)) form.append(k, v);
    form.append('api_key', sig.apiKey);
    form.append('signature', sig.signature);
    const data = await new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', `https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`);
      x.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
      x.onload = () => {
        let d = {};
        try { d = JSON.parse(x.responseText); } catch {}
        x.status < 300 ? resolve(d) : reject(new Error(d?.error?.message || 'Upload failed. Please try again.'));
      };
      x.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'));
      x.send(form);
    });
    return { id: data.public_id, w: data.width, h: data.height, bytes: data.bytes, format: data.format };
  }

  return { mode: 'live', auth, db, fn, upload };
}
