const OPS = {
  '==': 'EQUAL', '!=': 'NOT_EQUAL', '<': 'LESS_THAN', '<=': 'LESS_THAN_OR_EQUAL',
  '>': 'GREATER_THAN', '>=': 'GREATER_THAN_OR_EQUAL', 'array-contains': 'ARRAY_CONTAINS',
  'in': 'IN', 'array-contains-any': 'ARRAY_CONTAINS_ANY', 'not-in': 'NOT_IN',
};

export function encode(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encode) } };
  if (typeof v === 'object') return { mapValue: { fields: encodeFields(v) } };
  return { stringValue: String(v) };
}

export function encodeFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) if (v !== undefined) fields[k] = encode(v);
  return fields;
}

export function decode(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return Date.parse(v.timestampValue);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decode);
  if ('mapValue' in v) return decodeFields(v.mapValue.fields || {});
  if ('referenceValue' in v) return v.referenceValue;
  if ('geoPointValue' in v) return v.geoPointValue;
  return null;
}

export function decodeFields(fields) {
  const out = {};
  for (const [k, v] of Object.entries(fields || {})) out[k] = decode(v);
  return out;
}

const SIMPLE = /^[A-Za-z_][A-Za-z_0-9]*$/;
export const fieldPath = (dotted) =>
  dotted.split('.').map((s) => (SIMPLE.test(s) ? s : '`' + s.replace(/[`\\]/g, '\\$&') + '`')).join('.');

function nest(patch) {
  const out = {};
  for (const [k, v] of Object.entries(patch)) {
    const parts = k.split('.');
    let o = out;
    parts.slice(0, -1).forEach((p) => { o = o[p] = o[p] && typeof o[p] === 'object' ? o[p] : {}; });
    o[parts[parts.length - 1]] = v;
  }
  return out;
}

export class FirestoreError extends Error {
  constructor(status, body) {
    const code = body?.error?.status || `HTTP_${status}`;
    super(FRIENDLY[code] || body?.error?.message || `Firestore error ${status}`);
    this.status = status;
    this.code = code;
    this.detail = body?.error?.message;
  }
}

const FRIENDLY = {
  PERMISSION_DENIED: "You don't have permission to do that. Your plan or role may not include it.",
  UNAUTHENTICATED: 'Your sign-in has expired. Please sign in again.',
  NOT_FOUND: "That item doesn't exist any more.",
  ALREADY_EXISTS: 'That item already exists.',
  RESOURCE_EXHAUSTED: "Today's free Firebase allowance is used up. It resets tomorrow.",
  UNAVAILABLE: "Can't reach Firebase right now. Check your connection and try again.",
};

export function createFirestore({ projectId, getToken, fetchImpl }) {
  const doFetch = fetchImpl || ((...a) => fetch(...a));
  const base = `projects/${projectId}/databases/(default)/documents`;
  const root = `https://firestore.googleapis.com/v1/${base}`;
  const encPath = (p) => p.split('/').map(encodeURIComponent).join('/');
  const docName = (p) => `${base}/${p}`;

  async function call(method, url, body) {
    const token = getToken ? await getToken() : null;
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body) headers['Content-Type'] = 'application/json';
    let res;
    try {
      res = await doFetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
    } catch {
      throw new FirestoreError(0, { error: { status: 'UNAVAILABLE' } });
    }
    if (res.status === 404 && method === 'GET') return null;
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) throw new FirestoreError(res.status, data);
    return data;
  }

  const fromDoc = (d) => ({ id: d.name.split('/').pop(), ...decodeFields(d.fields) });

  function structured(collection, { where = [], orderBy = [], limit } = {}) {
    const q = { from: [{ collectionId: collection }] };
    const filters = where.map(([f, op, value]) => ({
      fieldFilter: { field: { fieldPath: fieldPath(f) }, op: OPS[op] || op, value: encode(value) },
    }));
    if (filters.length === 1) q.where = filters[0];
    if (filters.length > 1) q.where = { compositeFilter: { op: 'AND', filters } };
    if (orderBy.length) q.orderBy = orderBy.map(([f, dir]) => ({ field: { fieldPath: fieldPath(f) }, direction: dir === 'desc' ? 'DESCENDING' : 'ASCENDING' }));
    if (limit) q.limit = limit;
    return q;
  }

  function toWrite(w) {
    const name = docName(w.path);
    if (w.op === 'delete') return { delete: name };
    if (w.op === 'set') return { update: { name, fields: encodeFields(w.data) } };
    if (w.op === 'create') return { update: { name, fields: encodeFields(w.data) }, currentDocument: { exists: false } };
    if (w.op === 'update') {
      return {
        update: { name, fields: encodeFields(nest(w.data)) },
        updateMask: { fieldPaths: Object.keys(w.data).map(fieldPath) },
        ...(w.mustExist ? { currentDocument: { exists: true } } : {}),
      };
    }
    if (w.op === 'increment') {
      const set = w.set || {};
      return {
        update: { name, fields: encodeFields(nest(set)) },
        updateMask: { fieldPaths: Object.keys(set).map(fieldPath) },
        updateTransforms: Object.entries(w.data).map(([f, n]) => ({ fieldPath: fieldPath(f), increment: encode(n) })),
      };
    }
    throw new Error(`Unknown write op ${w.op}`);
  }

  return {
    projectId,
    async get(path) {
      const d = await call('GET', `${root}/${encPath(path)}`);
      return d ? fromDoc(d) : null;
    },
    async set(path, data) {
      return fromDoc(await call('PATCH', `${root}/${encPath(path)}`, { fields: encodeFields(data) }));
    },
    async update(path, patch, { mustExist = false } = {}) {
      const mask = Object.keys(patch).map((k) => `updateMask.fieldPaths=${encodeURIComponent(fieldPath(k))}`).join('&');
      const pre = mustExist ? '&currentDocument.exists=true' : '';
      return fromDoc(await call('PATCH', `${root}/${encPath(path)}?${mask}${pre}`, { fields: encodeFields(nest(patch)) }));
    },
    async create(path, data) {
      return fromDoc(await call('PATCH', `${root}/${encPath(path)}?currentDocument.exists=false`, { fields: encodeFields(data) }));
    },
    async remove(path) {
      await call('DELETE', `${root}/${encPath(path)}`);
    },
    async list(collection, { pageSize = 300, max = 5000 } = {}) {
      const out = [];
      let token = '';
      do {
        const d = await call('GET', `${root}/${encPath(collection)}?pageSize=${pageSize}${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`);
        (d?.documents || []).forEach((doc) => out.push(fromDoc(doc)));
        token = d?.nextPageToken || '';
      } while (token && out.length < max);
      return out;
    },
    async query(collection, opts) {
      const rows = await call('POST', `${root}:runQuery`, { structuredQuery: structured(collection, opts) });
      return (rows || []).filter((r) => r.document).map((r) => fromDoc(r.document));
    },
    async count(collection, opts = {}) {
      const rows = await call('POST', `${root}:runAggregationQuery`, {
        structuredAggregationQuery: {
          structuredQuery: structured(collection, { where: opts.where }),
          aggregations: [{ alias: 'n', count: {} }],
        },
      });
      return Number(rows?.[0]?.result?.aggregateFields?.n?.integerValue || 0);
    },
    async commit(writes) {
      if (!writes.length) return;
      for (let i = 0; i < writes.length; i += 500) {
        await call('POST', `${root}:commit`, { writes: writes.slice(i, i + 500).map(toWrite) });
      }
    },
  };
}
