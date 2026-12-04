import kit from '../shared/site.config.js';
import { createFirestore } from '../shared/firestore.js';
import { resolvePlan } from '../shared/plans.js';
import { resolveSettings } from '../shared/settings.js';
import { dayKey as zoneDay } from '../shared/locale.js';
import { googleToken, verifyIdToken } from './google.js';

export { kit };

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const fail = (status, message) => { throw new HttpError(status, message); };

export const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});

export async function readJson(request, max = 20000) {
  const text = await request.text();
  if (text.length > max) fail(413, 'That request is too big.');
  try { return text ? JSON.parse(text) : {}; } catch { return fail(400, 'That request could not be read.'); }
}

export const projectId = (env) => env.FIREBASE_PROJECT_ID || kit.firebase.projectId;

let dbCache = null;
export function serverDb(env) {
  if (!dbCache || dbCache.projectId !== projectId(env)) {
    dbCache = createFirestore({ projectId: projectId(env), getToken: () => googleToken(env) });
  }
  return dbCache;
}

let planCache = { at: 0, plan: null };
export async function loadPlan(env, { fresh = false } = {}) {
  if (!fresh && planCache.plan && Date.now() - planCache.at < 60000) return planCache.plan;
  const plan = resolvePlan(await serverDb(env).get('config/plan'));
  planCache = { at: Date.now(), plan };
  return plan;
}

let settingsCache = { at: 0, key: '', settings: null };
export async function loadSettings(env, { fresh = false } = {}) {
  const key = `${projectId(env)}|${env.SITE_URL || ''}`;
  if (!fresh && settingsCache.settings && settingsCache.key === key && Date.now() - settingsCache.at < 60000) return settingsCache.settings;
  let doc = null;
  try { doc = await serverDb(env).get('config/settings'); } catch { doc = null; }
  const settings = resolveSettings(doc, kit);
  if (env.SITE_URL) settings.url = env.SITE_URL;
  settingsCache = { at: Date.now(), key, settings };
  return settings;
}

export async function staff(request, env) {
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const user = token && await verifyIdToken(token, projectId(env));
  if (!user) fail(401, 'Your sign-in has ended. Please sign in again.');
  if (!user.super && !['owner', 'editor'].includes(user.role)) fail(403, "This login can't use the admin.");
  user.isOwner = user.role === 'owner' || user.super;
  return user;
}

export function canPublish(user, plan) {
  return user.isOwner || (user.role === 'editor' && user.publish && plan.features.directPublish);
}

export async function displayName(env, user) {
  const u = await serverDb(env).get(`users/${user.uid}`).catch(() => null);
  return u?.name || user.email.split('@')[0] || 'Someone';
}

export function handler(fn) {
  return async (request, env = {}, ctx = {}) => {
    if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);
    try {
      return await fn(request, env, ctx);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'The server hit an error and nothing was changed. Try again in a minute.' }, 500);
    }
  };
}

const enc = new TextEncoder();
export async function sha1Hex(text) {
  const buf = await crypto.subtle.digest('SHA-1', enc.encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export const dayKey = (ms = Date.now(), timeZone = kit.defaults?.timezone || 'UTC') => zoneDay(ms, timeZone);
