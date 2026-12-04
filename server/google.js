const enc = new TextEncoder();
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
const json64 = (o) => b64url(enc.encode(JSON.stringify(o)));

export function serviceAccount(env) {
  const raw = env.GOOGLE_SERVICE_ACCOUNT;
  if (!raw) throw new Error('GOOGLE_SERVICE_ACCOUNT is not set in the host settings.');
  const text = raw.trim().startsWith('{') ? raw : atob(raw.trim());
  return JSON.parse(text);
}

let cached = { token: '', exp: 0, who: '' };
const SCOPES = [
  'https://www.googleapis.com/auth/datastore',
  'https://www.googleapis.com/auth/identitytoolkit',
  'https://www.googleapis.com/auth/firebase',
  'https://www.googleapis.com/auth/cloud-platform',
];

export async function googleToken(env) {
  const sa = serviceAccount(env);
  if (cached.token && cached.who === sa.client_email && Date.now() < cached.exp - 60000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${json64({ alg: 'RS256', typ: 'JWT' })}.${json64({ iss: sa.client_email, scope: SCOPES.join(' '), aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(unsigned));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${b64url(sig)}` }),
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Google sign-in for the server failed: ${d.error_description || d.error || res.status}`);
  cached = { token: d.access_token, exp: Date.now() + d.expires_in * 1000, who: sa.client_email };
  return cached.token;
}

const JWKS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let keys = { at: 0, list: [] };
async function signingKey(kid) {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!keys.list.length || Date.now() - keys.at > 3600000 || attempt === 1) {
      const r = await fetch(JWKS);
      keys = { at: Date.now(), list: (await r.json()).keys || [] };
    }
    const jwk = keys.list.find((k) => k.kid === kid);
    if (jwk) return crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  }
  return null;
}

export async function verifyIdToken(token, projectId) {
  try {
    const [h, p, s] = String(token || '').split('.');
    if (!s) return null;
    const header = JSON.parse(new TextDecoder().decode(fromB64url(h)));
    const c = JSON.parse(new TextDecoder().decode(fromB64url(p)));
    if (header.alg !== 'RS256') return null;
    const key = await signingKey(header.kid);
    if (!key) return null;
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, fromB64url(s), enc.encode(`${h}.${p}`));
    const now = Date.now() / 1000;
    if (!ok || c.aud !== projectId || c.iss !== `https://securetoken.google.com/${projectId}` || !c.sub || c.exp < now - 30 || c.iat > now + 60) return null;
    return { uid: c.sub, email: c.email || '', role: c.role || '', super: c.super === true, publish: c.publish === true };
  } catch {
    return null;
  }
}
