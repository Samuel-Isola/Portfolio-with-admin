import { formatMoney, currencySymbol, dayKey as zoneDay, toZonedInput, fromZonedInput } from '../../shared/locale.js';

const state = { locale: 'en-GB', timezone: undefined, currency: 'USD', site: 'en' };

const adminLocale = (tag) => (/^en(-|$)/i.test(tag || '') ? tag : 'en-GB');

export function configureFormat({ language, timezone, currency } = {}) {
  if (language) { state.site = language; state.locale = adminLocale(language); }
  if (timezone) state.timezone = timezone;
  if (currency) state.currency = currency;
}

export const fmt = () => ({ currency: state.currency, locale: state.locale });
export const siteZone = () => state.timezone;
export const money = (n) => formatMoney(n, fmt());
export const moneySymbol = () => currencySymbol(state.currency, state.locale);

export function ago(ms) {
  if (!ms) return 'never';
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24);
  if (d === 1) return 'yesterday';
  if (d < 30) return `${d} days ago`;
  return dateShort(ms);
}

export const dateShort = (ms, tz = state.timezone) =>
  ms ? new Date(ms).toLocaleDateString(state.locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: tz }) : '';

export const dateTime = (ms, tz = state.timezone) =>
  ms ? new Date(ms).toLocaleString(state.locale, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: tz }) : '';

export const timeNow = (tz = state.timezone) =>
  new Date().toLocaleTimeString(state.locale, { hour: 'numeric', minute: '2-digit', timeZone: tz });

export function greeting(tz = state.timezone) {
  const h = Number(new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: tz }));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export const dayKey = (ms, tz = state.timezone) => zoneDay(ms, tz);

export const num = (n) => Number(n || 0).toLocaleString(state.locale);

export const toDateInput = (ms) => (ms ? new Date(ms).toISOString().slice(0, 10) : '');
export const fromDateInput = (s) => (s ? Date.parse(`${s}T12:00:00Z`) : null);

export const toSiteInput = (ms) => toZonedInput(ms, state.timezone || 'UTC');
export const fromSiteInput = (s) => fromZonedInput(s, state.timezone || 'UTC');

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
