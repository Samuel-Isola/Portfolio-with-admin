import { fail, projectId, kit, loadSettings } from './core.js';
import { googleToken } from './google.js';

const MESSAGES = {
  EMAIL_EXISTS: 'That email already has a login.',
  INVALID_EMAIL: "That email address doesn't look right.",
  USER_NOT_FOUND: 'That login no longer exists.',
  CONFIGURATION_NOT_FOUND: 'Email and password sign-in is not switched on in Firebase yet.',
  OPERATION_NOT_ALLOWED: 'Email and password sign-in is not switched on in Firebase yet.',
};

export async function authAdmin(env, method, body) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${projectId(env)}/${method}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await googleToken(env)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const code = String(d.error?.message || '').split(/[\s:]/)[0];
    const msg = MESSAGES[code];
    fail(msg ? 400 : 502, msg || 'Firebase turned down the request. Try again in a minute. If it keeps happening, check the service account in your host settings.');
  }
  return d;
}

export const randomPassword = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(36)).join('').slice(0, 32);

export async function ensureUser(env, email, name) {
  const found = await authAdmin(env, 'accounts:lookup', { email: [email] });
  const uid = found.users?.[0]?.localId;
  if (uid) {
    await authAdmin(env, 'accounts:update', { localId: uid, disableUser: false, displayName: name });
    return uid;
  }
  return (await authAdmin(env, 'accounts', { email, displayName: name, password: randomPassword() })).localId;
}

export const setClaims = (env, uid, claims) =>
  authAdmin(env, 'accounts:update', { localId: uid, customAttributes: JSON.stringify(claims) });

export async function loginLink(env, email) {
  const d = await authAdmin(env, 'accounts:sendOobCode', { requestType: 'PASSWORD_RESET', email, returnOobLink: true });
  const code = new URL(d.oobLink).searchParams.get('oobCode');
  const { url } = await loadSettings(env);
  const admin = new URL(kit.adminPath || '/admin/', url);
  admin.searchParams.set('mode', 'resetPassword');
  admin.searchParams.set('oobCode', code);
  return admin.toString();
}
