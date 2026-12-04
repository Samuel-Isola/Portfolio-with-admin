import { readFile, writeFile } from 'node:fs/promises';
import { loadEnv, connect } from './_env.js';
import kit from '../shared/site.config.js';
import { typeKeys, types } from '../shared/schema.js';
import { resolvePlan } from '../shared/plans.js';
import { prepareContent } from '../shared/publish-check.js';
import { settingsSeed, resolveSettings } from '../shared/settings.js';
import { seoSeed } from '../shared/seo.js';
import { imageIdsOf } from '../shared/content.js';

const DIR = process.env.CONTENT_DIR ? new URL(`file://${process.env.CONTENT_DIR.replace(/\/?$/, '/')}`) : new URL('../content/', import.meta.url);
const SEED = new URL('../seed/', import.meta.url);
const readJson = (base, name) => readFile(new URL(name, base), 'utf8').then(JSON.parse, () => null);
const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const force = args.includes('--force');

async function load() {
  const entries = {};
  for (const t of typeKeys) {
    entries[t] = ((await readJson(DIR, `${t}.json`)) || []).map((row, i) => ({ ...row, status: 'live', order: i }));
  }
  const pages = (await readJson(DIR, 'pages.json')) || {};
  const site = (await readJson(DIR, 'site.json')) || {};
  const settings = (await readJson(SEED, 'settings.json')) || settingsSeed(kit);
  const seo = (await readJson(SEED, 'seo.json')) || seoSeed(resolveSettings(settings, kit));
  return { entries, pages, site, settings, seo };
}

function report(errors) {
  console.error(`${errors.length} thing${errors.length === 1 ? '' : 's'} to fix before this content can go live:`);
  errors.forEach((e) => console.error(`  - ${e.message}`));
}

const data = await load();
const plan = resolvePlan({ tier: 'pro' });
const { errors, live, content } = prepareContent({ plan, ...data, kit });
if (errors.length) {
  report(errors);
  process.exit(1);
}

if (checkOnly) {
  const write = (name, value) => writeFile(new URL(name, DIR), JSON.stringify(value, null, 1));
  await write('site.json', content.site);
  await write('pages.json', content.pages);
  await write('settings.json', content.settings);
  await write('seo.json', content.seo);
  for (const [t, rows] of Object.entries(content.types)) await write(`${t}.json`, rows);
  await write('meta.json', { publishedAt: Date.now(), cloudName: kit.cloudinary.cloudName, currency: content.settings.currency, language: content.settings.language, timezone: content.settings.timezone, types: Object.keys(content.types), entries: live });
  console.log(`Content checked and written to content/: ${live} entries, ${Object.keys(content.pages).length} pages.`);
  process.exit(0);
}

const { db } = await connect();
if (!force) {
  for (const t of typeKeys) {
    if ((await db.query(t, { limit: 1 })).length) {
      console.error(`The ${types[t].label} collection already has entries, so nothing was written. Add --force to write anyway.`);
      process.exit(1);
    }
  }
}

const now = Date.now();
const stamp = { updatedAt: now, updatedBy: 'seed', updatedByName: 'Seed' };
const writes = [];
for (const t of typeKeys) {
  for (const row of data.entries[t]) {
    const { id, ...fields } = row;
    writes.push({ op: 'set', path: `${t}/${id}`, data: { ...fields, imageIds: imageIdsOf(types[t], fields), createdAt: now - fields.order, ...stamp } });
  }
}
for (const [key, doc] of Object.entries(data.pages)) writes.push({ op: 'set', path: `pages/${key}`, data: { ...doc, _live: content.pages[key], ...stamp } });
writes.push({ op: 'set', path: 'config/site', data: { ...data.site, ...stamp } });
writes.push({ op: 'set', path: 'config/settings', data: { ...data.settings, ...stamp } });
writes.push({ op: 'set', path: 'config/seo', data: { ...data.seo, ...stamp } });

for (let i = 0; i < writes.length; i += 400) await db.commit(writes.slice(i, i + 400));
console.log(`Seeded ${writes.length} documents: ${live} entries, ${Object.keys(data.pages).length} pages, site info, settings and search tags.`);
