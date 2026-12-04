import { formatMoney } from './locale.js';

export const STATUSES = ['draft', 'ready', 'live', 'hidden'];
export const STATUS_LABEL = { draft: 'Draft', ready: 'Ready', live: 'Live', hidden: 'Hidden' };
export const SYSTEM_FIELDS = ['status', 'order', 'imageIds', 'goLiveAt', 'createdAt', 'updatedAt', 'updatedBy', 'updatedByName'];

export const optionValues = (options = []) => options.map((o) => (o && typeof o === 'object' ? o.value : o));
export const optionLabel = (options = [], v) => {
  const o = options.find((x) => (x && typeof x === 'object' ? x.value : x) === v);
  return o && typeof o === 'object' ? o.label : o ?? v;
};

export const isEmpty = (v) =>
  v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

export function entryTitle(type, data) {
  const v = data?.[type.title];
  return (typeof v === 'string' && v.trim()) || `Untitled ${type.one || 'entry'}`;
}

export function formatValue(field, v, fmt = {}) {
  if (isEmpty(v)) return '';
  const { currency = 'USD', locale = 'en' } = typeof fmt === 'string' ? { currency: fmt } : fmt || {};
  switch (field.type) {
    case 'money': return formatMoney(v, { currency, locale });
    case 'select': return String(optionLabel(field.options, v));
    case 'tags': return Array.isArray(v) ? (contiguous(field.options, v) || v.join(', ')) : String(v);
    case 'toggle': return v ? field.label : '';
    case 'images': return `${v.length} photo${v.length === 1 ? '' : 's'}`;
    case 'date': return new Date(v).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    default: return String(v);
  }
}

function contiguous(options, picked) {
  if (!options || picked.length < 3) return '';
  const idx = picked.map((p) => options.indexOf(p)).sort((a, b) => a - b);
  if (idx[0] < 0) return '';
  for (let i = 1; i < idx.length; i++) if (idx[i] !== idx[i - 1] + 1) return '';
  return `${options[idx[0]]} to ${options[idx[idx.length - 1]]}`;
}

export function entrySubtitle(type, data, fmt) {
  return (type.subtitle || [])
    .map((k) => formatValue(type.fields[k], data?.[k], fmt))
    .filter(Boolean)
    .join(' · ');
}

export function firstImage(type, data) {
  const imgs = data?.[type.image];
  return Array.isArray(imgs) && imgs.length ? imgs[0] : null;
}

export const imageIdsOf = (type, data) => [...new Set(
  Object.entries(type.fields)
    .filter(([, f]) => f.type === 'images')
    .flatMap(([k]) => (data?.[k] || []).map((img) => img.id))
    .filter(Boolean),
)];

export function* sectionFields(def) {
  for (const [sKey, section] of Object.entries(def.sections)) {
    for (const [fKey, field] of Object.entries(section.fields)) {
      yield { path: `${sKey}.${fKey}`, sKey, fKey, section, field };
    }
  }
}

export const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);

export function newId(len = 20) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

export function slug(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').slice(0, 60) || 'file';
}

export function toCsvRow(type, entry) {
  const row = { id: entry.id, status: entry.status || 'draft' };
  for (const [k, f] of Object.entries(type.fields)) {
    const v = entry[k];
    if (f.type === 'tags') row[k] = (v || []).join(' | ');
    else if (f.type === 'images') row[k] = (v || []).map((i) => i.id).join(' | ');
    else if (f.type === 'list') row[k] = v ? JSON.stringify(v) : '';
    else if (f.type === 'toggle') row[k] = v ? 'yes' : 'no';
    else row[k] = v ?? '';
  }
  return row;
}

export function fromCsvRow(type, row) {
  const out = {};
  const pick = (k, f) => row[k] ?? row[f.label] ?? row[f.label?.toLowerCase()];
  for (const [k, f] of Object.entries(type.fields)) {
    const raw = pick(k, f);
    if (raw === undefined || raw === '') continue;
    const s = String(raw).trim();
    if (f.type === 'tags') out[k] = s.split('|').map((x) => x.trim()).filter(Boolean);
    else if (f.type === 'images') out[k] = s.split('|').map((x) => x.trim()).filter(Boolean).map((id) => ({ id, alt: '' }));
    else if (f.type === 'money' || f.type === 'number') { const n = Number(s.replace(/[^\d.-]/g, '')); if (!Number.isNaN(n)) out[k] = n; }
    else if (f.type === 'toggle') out[k] = /^(yes|true|1|y)$/i.test(s);
    else if (f.type === 'list') { try { out[k] = JSON.parse(s); } catch {} }
    else out[k] = s;
  }
  return out;
}
