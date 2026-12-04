import { pages as pageDefs } from './schema.js';
import { imageUrl } from './cloudinary.js';

export const KEYWORD_MAX = 10;
export const KEYWORD_LEN = 40;
export const KEYWORD_WORDS = 5;
export const WORD_REPEAT = 3;
export const SHARE = { w: 1200, h: 630 };

const STOP = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'in', 'on', 'for', 'to', 'with', 'at', 'by', 'from', 'near', 'my', 'your', 'our', 'best', '&']);

export const cleanKeyword = (s) => String(s || '').toLowerCase().replace(/[,;|]+/g, ' ').replace(/\s+/g, ' ').trim();

const stem = (w) => (w.length > 3 ? w.replace(/ies$/, 'y').replace(/sses$/, 'ss').replace(/(x|ch|sh)es$/, '$1').replace(/([^s])s$/, '$1') : w);
const words = (s) => cleanKeyword(s).split(' ').filter(Boolean);
export const keywordKey = (s) => words(s).map(stem).join(' ');
const meaningful = (s) => words(s).filter((w) => !STOP.has(w));

export function checkKeyword(list, input) {
  const value = cleanKeyword(input);
  if (!value) return { value, message: 'Type a keyword first.' };
  if (value.length < 2) return { value, message: 'That is too short to be a keyword.' };
  if (value.length > KEYWORD_LEN) return { value, message: `Keep each keyword under ${KEYWORD_LEN} characters. Short phrases match what people type into search.` };
  if (words(value).length > KEYWORD_WORDS) return { value, message: `Keep each keyword to ${KEYWORD_WORDS} words or fewer.` };
  if (list.length >= KEYWORD_MAX) return { value, message: `That's the limit of ${KEYWORD_MAX}. Remove one to add another. More keywords don't help, and a long list can look like spam.` };
  const key = keywordKey(value);
  const twin = list.find((k) => keywordKey(k) === key);
  if (twin) return { value, message: `"${value}" means the same as "${twin}", which is already on the list.` };
  for (const w of meaningful(value)) {
    const s = stem(w);
    const uses = list.filter((k) => meaningful(k).some((x) => stem(x) === s)).length;
    if (uses >= WORD_REPEAT) return { value, message: `"${w}" is already in ${WORD_REPEAT} keywords. Try a different idea, like your city or the kind of customer you serve.` };
  }
  return { value, message: null };
}

export function keywordProblems(list) {
  if (!Array.isArray(list)) return ['Keywords should be a list'];
  const kept = [];
  const out = [];
  for (const k of list) {
    if (typeof k !== 'string') { out.push('Keywords should be words'); continue; }
    const { value, message } = checkKeyword(kept, k);
    if (message) out.push(message); else kept.push(value);
  }
  return out;
}

const countIn = (text, phrase) => {
  const p = cleanKeyword(phrase).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!p) return 0;
  return (String(text || '').toLowerCase().match(new RegExp(`(^|[^\\p{L}\\p{N}])${p}(?=$|[^\\p{L}\\p{N}])`, 'gu')) || []).length;
};

export function repeatWarnings(text, keywords = [], { label = 'This text', most = 2 } = {}) {
  const out = [];
  if (!text) return out;
  for (const k of keywords) {
    const n = countIn(text, k);
    if (n > most) out.push(`${label} uses "${k}" ${n} times. ${most === 1 ? 'Once' : 'Once or twice'} reads better and avoids looking like spam.`);
  }
  const counts = new Map();
  for (const w of meaningful(text.replace(/[^\p{L}\p{N}\s'-]/gu, ' '))) {
    if (w.length < 3) continue;
    const s = stem(w);
    counts.set(s, { w, n: (counts.get(s)?.n || 0) + 1 });
  }
  for (const { w, n } of counts.values()) {
    if (n > most + 1 && !out.some((m) => m.includes(`"${w}"`))) out.push(`${label} repeats "${w}" ${n} times. Search engines can treat that as stuffing.`);
  }
  return out;
}

export function stuffingWarnings(seo = {}) {
  const kw = seo.site?.keywords || [];
  const out = [
    ...repeatWarnings(seo.site?.title, kw, { label: 'The site title', most: 1 }),
    ...repeatWarnings(seo.site?.description, kw, { label: 'The site description' }),
  ];
  for (const [key, def] of Object.entries(pageDefs)) {
    const p = seo[`p_${key}`] || {};
    out.push(...repeatWarnings(p.title, kw, { label: `The ${def.label} page title`, most: 1 }));
    out.push(...repeatWarnings(p.description, kw, { label: `The ${def.label} page description` }));
  }
  return out;
}

function buildDef() {
  const sections = {
    site: {
      label: 'Whole site',
      fields: {
        title: { type: 'text', label: 'Site title', required: true, max: 60, placeholder: 'What you offer | Your business name', help: 'The blue headline in Google results and the name on browser tabs. Aim for 50 to 60 characters: what you sell first, then your name.' },
        description: { type: 'textarea', label: 'Site description', max: 160, help: 'The line under your title in Google, and the text on share previews. Say what you sell and why someone should choose you.' },
        sameEverywhere: { type: 'toggle', label: 'Use this description on every page', help: 'Turn this off to write a different description for each page below. A page you leave blank still uses this one.' },
        keywords: { type: 'keywords', label: 'Keywords', help: `Up to ${KEYWORD_MAX} short phrases people might search for. Google ignores this list, but Bing and some smaller search engines read it.` },
      },
    },
    images: {
      label: 'Site icon and preview image',
      fields: {
        favicon: { type: 'image', label: 'Site icon (favicon)', ratio: 1, size: 512, help: 'The small icon on browser tabs, bookmarks and phone home screens. Use a square logo mark at least 512 by 512 pixels.' },
        share: { type: 'image', label: 'Social preview image', ratio: SHARE.w / SHARE.h, size: SHARE.w, help: 'Shows when someone shares your link on WhatsApp, Facebook, X or LinkedIn. Best at 1200 by 630 pixels, with any words kept near the middle.' },
      },
    },
  };
  for (const [key, def] of Object.entries(pageDefs)) {
    sections[`p_${key}`] = {
      label: `${def.label} page`,
      page: key,
      fold: true,
      fields: {
        title: { type: 'text', label: 'Page title', max: 60, help: 'Leave blank to use the standard title.' },
        description: { type: 'textarea', label: 'Page description', max: 160, perPage: true, help: 'Leave blank to use the site description.' },
        share: { type: 'image', label: 'Preview image for this page', ratio: SHARE.w / SHARE.h, size: SHARE.w, help: 'Leave empty to use the site preview image.' },
      },
    };
  }
  return { sections };
}

export const seoDef = buildDef();

export const defaultPageTitle = (key, settings, seo) => {
  const site = seo?.site?.title || settings.name;
  return key === 'home' || !pageDefs[key] ? site : `${pageDefs[key].label} | ${settings.name}`;
};

export function resolveHead({ seo = {}, settings, pageKey = 'home', cloudName = '', pageUrl }) {
  const p = seo[`p_${pageKey}`] || {};
  const site = seo.site || {};
  const same = site.sameEverywhere !== false;
  const shareImg = p.share || seo.images?.share || null;
  const fav = seo.images?.favicon || null;
  const url = (pageUrl || settings.url || '').replace(/([^/])$/, '$1/');
  const abs = (u) => {
    if (!u || /^https?:\/\//i.test(u)) return u;
    try { return new URL(u, settings.url).href; } catch { return u; }
  };
  const img = (i, o) => abs(imageUrl(cloudName, i, o));
  return {
    lang: settings.language,
    siteName: settings.name,
    title: p.title || defaultPageTitle(pageKey, settings, seo),
    description: (!same && p.description) || site.description || '',
    keywords: Array.isArray(site.keywords) ? site.keywords : [],
    url,
    image: shareImg ? img(shareImg, { w: SHARE.w, h: SHARE.h, format: 'jpg' }) : '',
    imageAlt: shareImg?.alt || '',
    favicon: fav ? {
      png32: img(fav, { w: 32, h: 32, format: 'png' }),
      png192: img(fav, { w: 192, h: 192, format: 'png' }),
      apple: img(fav, { w: 180, h: 180, format: 'png' }),
    } : null,
    color: settings.brandColor || '',
  };
}

export function seoSeed(settings) {
  return { site: { title: settings.name, description: '', sameEverywhere: true, keywords: [] } };
}
