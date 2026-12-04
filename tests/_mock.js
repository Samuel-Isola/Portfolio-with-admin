import { decodeFields, encodeFields, decode } from '../shared/firestore.js';

const enc = new TextEncoder();
const b64url = (bytes) => Buffer.from(bytes).toString('base64url');

export const PROJECT = 'test-project';
const keyPair = await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const pkcs8 = Buffer.from(await crypto.subtle.exportKey('pkcs8', keyPair.privateKey)).toString('base64');
const jwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);

export const env = {
  FIREBASE_PROJECT_ID: PROJECT,
  GOOGLE_SERVICE_ACCOUNT: JSON.stringify({ client_email: 'kit@test.iam.gserviceaccount.com', private_key: `-----BEGIN PRIVATE KEY-----\n${pkcs8}\n-----END PRIVATE KEY-----\n` }),
  CLOUDINARY_CLOUD_NAME: 'demo', CLOUDINARY_API_KEY: 'key', CLOUDINARY_API_SECRET: 'secret', CLOUDINARY_FOLDER: 'site',
  DEPLOY_HOOK_URL: 'https://hooks.test/deploy',
};

export async function idToken(claims) {
  const now = Math.floor(Date.now() / 1000);
  const h = b64url(enc.encode(JSON.stringify({ alg: 'RS256', kid: 'k1' })));
  const p = b64url(enc.encode(JSON.stringify({ aud: PROJECT, iss: `https://securetoken.google.com/${PROJECT}`, iat: now, exp: now + 3600, ...claims })));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keyPair.privateKey, enc.encode(`${h}.${p}`));
  return `${h}.${p}.${b64url(sig)}`;
}

export const docs = new Map();
export const calls = [];
export const reset = (seed = {}) => { docs.clear(); calls.length = 0; for (const [k, v] of Object.entries(seed)) docs.set(k, structuredClone(v)); };

const OPS = { EQUAL: (a, b) => a === b, LESS_THAN_OR_EQUAL: (a, b) => a <= b, GREATER_THAN_OR_EQUAL: (a, b) => a >= b, GREATER_THAN: (a, b) => a > b, LESS_THAN: (a, b) => a < b, ARRAY_CONTAINS: (a, b) => Array.isArray(a) && a.includes(b) };
const getPath = (o, p) => p.replace(/`/g, '').split('.').reduce((v, k) => v?.[k], o);
function setPath(o, p, v) { const ks = p.replace(/`/g, '').split('.'); ks.slice(0, -1).forEach((k) => { o = o[k] = o[k] && typeof o[k] === 'object' ? o[k] : {}; }); o[ks.at(-1)] = v; }
const asDoc = (path) => ({ name: `projects/${PROJECT}/databases/(default)/documents/${path}`, fields: encodeFields(docs.get(path)) });

function runQuery(q) {
  const col = q.from[0].collectionId;
  const filters = !q.where ? [] : q.where.compositeFilter ? q.where.compositeFilter.filters : [q.where];
  let rows = [...docs.keys()].filter((k) => k.startsWith(`${col}/`) && k.split('/').length === 2)
    .filter((k) => filters.every(({ fieldFilter: f }) => {
      const v = getPath(docs.get(k), f.field.fieldPath);
      return v !== undefined && v !== null && OPS[f.op](v, decode(f.value));
    }));
  for (const o of [...(q.orderBy || [])].reverse()) {
    rows.sort((a, b) => { const x = getPath(docs.get(a), o.field.fieldPath) ?? 0; const y = getPath(docs.get(b), o.field.fieldPath) ?? 0; return (x > y ? 1 : x < y ? -1 : 0) * (o.direction === 'DESCENDING' ? -1 : 1); });
  }
  if (q.limit) rows = rows.slice(0, q.limit);
  return rows;
}

function applyWrite(w) {
  if (w.delete) { docs.delete(w.delete.split('/documents/')[1]); return; }
  const path = w.update.name.split('/documents/')[1];
  if (w.currentDocument?.exists === false && docs.has(path)) throw Object.assign(new Error('exists'), { status: 409 });
  const data = decodeFields(w.update.fields);
  if (w.updateMask) {
    const cur = structuredClone(docs.get(path) || {});
    for (const fp of w.updateMask.fieldPaths) setPath(cur, fp, getPath(data, fp));
    for (const t of w.updateTransforms || []) setPath(cur, t.fieldPath, (getPath(cur, t.fieldPath) || 0) + decode(t.increment));
    docs.set(path, cur);
  } else docs.set(path, data);
}

const reply = (body, status = 200) => new Response(body == null ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

globalThis.fetch = async (input, opts = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  const method = opts.method || 'GET';
  const body = typeof opts.body === 'string' ? JSON.parse(opts.body) : opts.body;
  calls.push({ url: url.href, method, body });

  if (url.host === 'oauth2.googleapis.com') return reply({ access_token: 'sa-token', expires_in: 3600 });
  if (url.pathname.includes('/jwk/securetoken')) return reply({ keys: [{ ...jwk, kid: 'k1' }] });
  if (url.host === 'hooks.test') return reply({});
  if (url.host === 'api.cloudinary.com') return reply({ result: 'ok' });
  if (url.host === 'identitytoolkit.googleapis.com') {
    if (url.pathname.endsWith('accounts:lookup')) return reply({ users: [] });
    if (url.pathname.endsWith('accounts:sendOobCode')) return reply({ oobLink: 'https://x.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=CODE123' });
    if (url.pathname.endsWith('/accounts')) return reply({ localId: 'new-uid' });
    return reply({});
  }
  if (url.host === 'firestore.googleapis.com') {
    const p = decodeURIComponent(url.pathname.split('/documents')[1] || '');
    if (p === ':runQuery') return reply(runQuery(body.structuredQuery).map((k) => ({ document: asDoc(k) })));
    if (p === ':runAggregationQuery') return reply([{ result: { aggregateFields: { n: { integerValue: String(runQuery(body.structuredAggregationQuery.structuredQuery).length) } } } }]);
    if (p === ':commit') {
      try { body.writes.forEach(applyWrite); } catch (e) { return reply({ error: { status: 'ALREADY_EXISTS' } }, 409); }
      return reply({});
    }
    const path = p.replace(/^\//, '');
    if (method === 'GET') return docs.has(path) ? reply(asDoc(path)) : reply({ error: { status: 'NOT_FOUND' } }, 404);
    if (method === 'DELETE') { docs.delete(path); return reply({}); }
    if (method === 'PATCH') {
      const mask = url.searchParams.getAll('updateMask.fieldPaths');
      if (url.searchParams.get('currentDocument.exists') === 'false' && docs.has(path)) return reply({ error: { status: 'ALREADY_EXISTS' } }, 409);
      applyWrite({ update: { name: `x/documents/${path}`, fields: body.fields }, ...(mask.length ? { updateMask: { fieldPaths: mask } } : {}) });
      return reply(asDoc(path));
    }
  }
  return reply({ error: 'unexpected ' + url.href }, 500);
};

export const post = (body, headers = {}) => new Request('https://perfect-fit.pages.dev/api/x', {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
});
export const authed = async (claims, body) => post(body, { Authorization: `Bearer ${await idToken(claims)}` });
