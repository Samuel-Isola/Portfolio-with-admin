export const COMMON_CURRENCIES = ['NGN', 'GHS', 'KES', 'ZAR', 'EGP', 'XOF', 'USD', 'GBP', 'EUR', 'CAD', 'AUD', 'AED', 'INR'];

export const LOCALES = [
  'en-NG', 'en-GH', 'en-KE', 'en-ZA', 'en-GB', 'en-IE', 'en-US', 'en-CA', 'en-AU', 'en-NZ', 'en-IN', 'en-SG', 'en-AE',
  'fr-FR', 'fr-BE', 'fr-CA', 'fr-CH', 'fr-CI', 'fr-SN', 'fr-CM',
  'pt-BR', 'pt-PT', 'pt-AO', 'es-ES', 'es-MX', 'es-AR', 'es-CO', 'es-US',
  'de-DE', 'de-AT', 'de-CH', 'it-IT', 'nl-NL', 'nl-BE', 'sv-SE', 'da-DK', 'nb-NO', 'fi-FI', 'pl-PL', 'tr-TR', 'ru-RU', 'uk-UA',
  'ar-EG', 'ar-AE', 'ar-SA', 'ar-MA', 'sw-KE', 'sw-TZ', 'am-ET', 'yo-NG', 'ha-NG', 'ig-NG', 'zu-ZA', 'af-ZA',
  'hi-IN', 'bn-BD', 'ur-PK', 'id-ID', 'ms-MY', 'th-TH', 'vi-VN', 'fil-PH', 'zh-CN', 'zh-TW', 'ja-JP', 'ko-KR', 'he-IL',
];

const FALLBACK_ZONES = [
  'UTC', 'Africa/Lagos', 'Africa/Accra', 'Africa/Nairobi', 'Africa/Johannesburg', 'Africa/Cairo', 'Africa/Casablanca', 'Africa/Abidjan',
  'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Europe/Madrid', 'Europe/Istanbul', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore',
  'Asia/Shanghai', 'Asia/Tokyo', 'Australia/Sydney', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
  'America/Toronto', 'America/Mexico_City', 'America/Sao_Paulo',
];

const supported = (kind, fallback) => {
  try { return Intl.supportedValuesOf(kind); } catch { return fallback; }
};

export const allCurrencies = () => {
  const list = supported('currency', COMMON_CURRENCIES);
  return [...new Set([...COMMON_CURRENCIES, ...list])];
};

export const allTimezones = () => {
  const list = supported('timeZone', FALLBACK_ZONES);
  return list.includes('UTC') ? list : ['UTC', ...list];
};

const displayNames = (type) => {
  try { return new Intl.DisplayNames(['en'], { type }); } catch { return { of: (x) => x }; }
};
const currencyNames = displayNames('currency');
const languageNames = displayNames('language');

export const currencyName = (code) => currencyNames.of(code) || code;
export const localeName = (tag) => languageNames.of(tag) || tag;

export function currencySymbol(currency, locale = 'en') {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency')?.value || currency;
  } catch { return currency; }
}

export function formatMoney(n, { currency = 'USD', locale = 'en' } = {}) {
  if (n == null || n === '' || Number.isNaN(Number(n))) return '';
  const v = Number(n);
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: Number.isInteger(v) ? 0 : 2 }).format(v);
  } catch {
    return `${currency} ${v.toLocaleString('en')}`;
  }
}

function wallParts(ms, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(ms));
  const get = (t) => Number(parts.find((p) => p.type === t).value);
  return { y: get('year'), mo: get('month'), d: get('day'), h: get('hour') % 24, mi: get('minute'), s: get('second') };
}

export function tzOffset(ms, timeZone) {
  const p = wallParts(ms, timeZone);
  return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
}

const pad = (n) => String(n).padStart(2, '0');

export function toZonedInput(ms, timeZone) {
  if (!ms) return '';
  const p = wallParts(ms, timeZone);
  return `${p.y}-${pad(p.mo)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}`;
}

export function fromZonedInput(value, timeZone) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value || '');
  if (!m) return null;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let ms = guess - tzOffset(guess, timeZone);
  const again = guess - tzOffset(ms, timeZone);
  if (again !== ms) ms = again;
  return ms;
}

export const dayKey = (ms, timeZone) => new Date(ms).toLocaleDateString('en-CA', { timeZone: timeZone || 'UTC' });

export function offsetLabel(timeZone, at = Date.now()) {
  try {
    const off = Math.round(tzOffset(at, timeZone) / 60000);
    const sign = off < 0 ? '-' : '+';
    const a = Math.abs(off);
    return `UTC${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
  } catch { return ''; }
}

export const browserZone = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return 'UTC'; }
};
