import { isEmpty, entryTitle, sectionFields, getPath, optionValues, optionLabel } from './content.js';

export { optionValues, optionLabel };

const URL_RE = /^https?:\/\/[^\s.]+\.[^\s]+$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COLOR_RE = /^#[0-9a-f]{6}$/i;
const CURRENCY_RE = /^[A-Z]{3}$/;

function validZone(tz) {
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; }
}
function validLocale(tag) {
  try { return Intl.getCanonicalLocales(tag).length === 1; } catch { return false; }
}

export function checkField(field, v) {
  const label = field.label || 'This field';
  if (isEmpty(v)) {
    if (field.type === 'images') return field.min || field.required ? 'Has no photo' : null;
    return field.required || field.min ? `${label} is empty` : null;
  }
  switch (field.type) {
    case 'text': case 'textarea':
      if (typeof v !== 'string') return `${label} should be text`;
      if (field.max && v.length > field.max) return `${label} is too long (${v.length} of ${field.max} characters)`;
      if (field.pattern && !new RegExp(field.pattern).test(v)) return field.patternMessage || `${label} is not in the right format`;
      return null;
    case 'money': case 'number':
      if (typeof v !== 'number' || Number.isNaN(v)) return `${label} should be a number`;
      if (field.type === 'money' && v <= 0) return `${label} should be more than 0`;
      if (field.range && (v < field.range[0] || v > field.range[1])) return `${label} should be between ${field.range[0]} and ${field.range[1]}`;
      return null;
    case 'tags':
      if (!Array.isArray(v)) return `${label} should be a list`;
      if (field.options && v.some((t) => !field.options.includes(t))) return `${label} has a choice that isn't on the list`;
      return null;
    case 'select':
      return field.options && !optionValues(field.options).includes(v) ? `${label} has a choice that isn't on the list` : null;
    case 'color': return COLOR_RE.test(v) ? null : `${label} should be a colour code like #A07A2C`;
    case 'currency': return CURRENCY_RE.test(v) ? null : `${label} should be a 3-letter currency code like NGN or USD`;
    case 'timezone': return validZone(v) ? null : `${label} isn't a time zone name like Africa/Lagos or Europe/London`;
    case 'locale': return validLocale(v) ? null : `${label} isn't a language code like en-NG`;
    case 'images': {
      if (!Array.isArray(v)) return `${label} should be a list of photos`;
      if (field.min && v.length < field.min) return v.length ? `Needs at least ${field.min} photos` : 'Has no photo';
      if (field.max && v.length > field.max) return `Has more than ${field.max} photos`;
      const noAlt = v.findIndex((img) => !img?.alt?.trim());
      if (noAlt >= 0) return `Photo ${noAlt + 1} has no description`;
      return null;
    }
    case 'url': return URL_RE.test(v) ? null : `${label} should be a full link that starts with https://`;
    case 'email': return EMAIL_RE.test(v) ? null : `${label} should be a full email address, like name@example.com`;
    case 'phone': return /^\d{10,15}$/.test(String(v).replace(/[\s+()-]/g, '')) ? null : `${label} should be 10 to 15 digits with the country code`;
    case 'list': {
      if (!Array.isArray(v)) return `${label} should be a list`;
      if (field.max && v.length > field.max) return `${label} has more than ${field.max} items`;
      for (let i = 0; i < v.length; i++) {
        for (const [k, sub] of Object.entries(field.fields || {})) {
          const msg = checkField(sub, v[i]?.[k]);
          if (msg) return `${field.one || 'Item'} ${i + 1}: ${msg.charAt(0).toLowerCase()}${msg.slice(1)}`;
        }
      }
      return null;
    }
    default: return null;
  }
}

export function validateEntry(type, data) {
  const out = [];
  for (const [key, field] of Object.entries(type.fields)) {
    const message = checkField(field, data?.[key]);
    if (message) out.push({ field: key, label: field.label, message });
  }
  return out;
}

export function validateSections(def, doc) {
  const out = [];
  for (const { path, sKey, field, section } of sectionFields(def)) {
    const v = getPath(doc, path);
    let message = checkField(field, v);
    if (!message && field.needs && v && field.needs[v]) {
      const other = section.fields[field.needs[v]];
      if (other && isEmpty(getPath(doc, `${sKey}.${field.needs[v]}`))) message = `${field.label} is ${optionLabel(field.options, v)}, but ${other.label} is empty`;
    }
    if (message) out.push({ path, label: field.label, message });
  }
  return out;
}

export function describe(type, data, problem) {
  const msg = problem.message.charAt(0).toLowerCase() + problem.message.slice(1);
  return `${entryTitle(type, data)}: ${msg}`;
}
