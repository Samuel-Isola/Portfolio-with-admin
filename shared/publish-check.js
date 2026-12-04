import { types, pages as pageDefs, site as siteDef, typeKeys } from './schema.js';
import { settingsDef, resolveSettings } from './settings.js';
import { seoDef, resolveHead, keywordProblems } from './seo.js';
import { dayKey } from './locale.js';
import { allowedTypes } from './plans.js';
import { validateEntry, validateSections } from './checks.js';
import { entryTitle, getPath } from './content.js';

const lc = (s) => s.charAt(0).toLowerCase() + s.slice(1);
export const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || (b.createdAt ?? 0) - (a.createdAt ?? 0);

function publicValue(field, v) {
  if (field.type === 'images') {
    return (v || []).map((img) => ({
      id: img.id, w: img.w, h: img.h, alt: img.alt || '', focus: img.focus || null,
      ...(img.src ? { src: img.src } : {}), ...(img.srcset ? { srcset: img.srcset } : {}),
    }));
  }
  if (field.type === 'list') return (v || []).map((row) => Object.fromEntries(Object.keys(field.fields || {}).map((k) => [k, row?.[k] ?? ''])));
  return v ?? null;
}

export function publicEntry(type, e) {
  const out = { id: e.id };
  for (const [k, f] of Object.entries(type.fields)) out[k] = publicValue(f, e[k]);
  return out;
}

export function publicSections(def, doc = {}) {
  const out = {};
  for (const [sKey, s] of Object.entries(def.sections)) {
    out[sKey] = {};
    for (const [fKey, f] of Object.entries(s.fields)) out[sKey][fKey] = publicValue(f, getPath(doc, `${sKey}.${fKey}`));
  }
  return out;
}

export function prepareContent({ plan, entries = {}, pages = {}, site = {}, settings: settingsDoc = {}, seo = {}, kit = {}, now = Date.now() }) {
  const errors = [];
  const content = { site: {}, pages: {}, types: {}, settings: {}, seo: {} };
  const settings = resolveSettings(settingsDoc, kit);
  let live = 0;

  for (const t of allowedTypes(plan, typeKeys)) {
    const rows = (entries[t] || []).filter((e) => e.status === 'live').sort(byOrder);
    live += rows.length;
    for (const e of rows) {
      const title = entryTitle(types[t], e);
      for (const p of validateEntry(types[t], e)) errors.push({ type: t, id: e.id, title, message: `${title}: ${lc(p.message)}` });
    }
    content.types[t] = rows.map((e) => publicEntry(types[t], e));
  }
  if (live > plan.limits.liveEntries) {
    errors.push({ message: `You have ${live} live entries and your plan allows ${plan.limits.liveEntries}. Hide some, or ask about a bigger plan.` });
  }

  for (const [key, def] of Object.entries(pageDefs)) {
    const doc = pages[key] || {};
    for (const p of validateSections(def, doc)) errors.push({ page: key, message: `${def.label} page: ${lc(p.message)}` });
    content.pages[key] = publicSections(def, doc);
  }

  for (const p of validateSections(siteDef, site)) errors.push({ settings: 'site', message: `Site info: ${lc(p.message)}` });
  content.site = publicSections(siteDef, site);
  const a = content.site.announcement;
  if (a && a.until && dayKey(now, settings.timezone) > dayKey(a.until, 'UTC')) a.on = false;

  const flatSettings = { site: { name: settings.name, url: settings.url, brandColor: settings.brandColor }, region: { language: settings.language, timezone: settings.timezone, currency: settings.currency } };
  for (const p of validateSections(settingsDef, flatSettings)) errors.push({ settings: 'settings', message: `Site settings: ${lc(p.message)}` });
  content.settings = settings;

  const seoDoc = { ...seo, site: { title: settings.name, ...(seo.site || {}) } };
  const seoProblems = [...validateSections(seoDef, seoDoc).map((p) => p.message), ...keywordProblems(seoDoc.site.keywords || [])];
  for (const m of [...new Set(seoProblems)]) errors.push({ settings: 'seo', message: `Search and sharing: ${lc(m)}` });
  const cloudName = kit.cloudinary?.cloudName || '';
  content.seo = { pages: Object.fromEntries(Object.keys(pageDefs).map((k) => [k, resolveHead({ seo: seoDoc, settings, pageKey: k, cloudName })])) };

  return { errors, live, content };
}
