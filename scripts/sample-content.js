import { mkdir, writeFile } from 'node:fs/promises';
import kit from '../shared/site.config.js';
import { types, pages } from '../shared/schema.js';
import { resolveSettings } from '../shared/settings.js';
import { resolveHead, seoSeed } from '../shared/seo.js';
import { sampleEntry, samplePage } from '../shared/sample.js';

const OUT = process.env.CONTENT_DIR ? new URL(`file://${process.env.CONTENT_DIR.replace(/\/?$/, '/')}`) : new URL('../content/', import.meta.url);
const write = (name, data) => writeFile(new URL(`${name}.json`, OUT), `${JSON.stringify(data, null, 1)}\n`);

await mkdir(OUT, { recursive: true });
const settings = resolveSettings({}, kit);
const seo = seoSeed(settings);
const now = Date.now();
let count = 0;

for (const [key, t] of Object.entries(types)) {
  const list = [0, 1, 2].map((i) => ({ id: `sample${i + 1}`, ...sampleEntry(t, i, now) }));
  count += list.length;
  await write(key, list);
}

await write('pages', Object.fromEntries(Object.entries(pages).map(([k, p]) => [k, samplePage(p, now)])));
await write('settings', settings);
await write('seo', { pages: Object.fromEntries(Object.keys(pages).map((k) => [k, resolveHead({ seo, settings, pageKey: k, cloudName: '' })])) });
await write('site', {
  business: { address: '', hours: '' },
  contact: { main: 'whatsapp', whatsapp: '15550100100', phone: '', email: '' },
  announcement: { on: false, text: '', until: null },
  social: { instagram: null, tiktok: null, facebook: null },
  forms: { formsUrl: null },
});
await write('meta', { publishedAt: 0, cloudName: '', currency: settings.currency, language: settings.language, timezone: settings.timezone, types: Object.keys(types), entries: count });
console.log(`Sample content written for ${Object.keys(types).length} content types and ${Object.keys(pages).length} pages.`);
