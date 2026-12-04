import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { env, reset, docs } from './_mock.js';
import { defaultPlan } from '../shared/plans.js';
import { typeKeys } from '../shared/schema.js';
import { mainType, goodEntry, goodPages, withoutId, brokenEntry, pageKeys } from './_fixtures.js';

const dir = await mkdtemp(join(tmpdir(), 'kit-content-'));
Object.assign(process.env, env, { CONTENT_DIR: dir });
const realExit = process.exit;

const firstPage = pageKeys[0];
const pageDocs = Object.fromEntries(Object.entries(goodPages()).map(([k, v]) => [`pages/${k}`, v]));
const seed = (extra = {}) => reset({
  'config/plan': defaultPlan('growth'),
  'config/site': { business: {}, contact: { main: 'whatsapp', whatsapp: '2348000000000' } },
  'config/settings': { site: { name: 'Perfect Fit', url: 'https://perfectfit.ng' }, region: { language: 'en-NG', timezone: 'Africa/Lagos', currency: 'NGN' } },
  ...pageDocs,
  [`${mainType}/a`]: withoutId(goodEntry(mainType, { order: 1 })),
  [`${mainType}/b`]: withoutId(brokenEntry(mainType, { status: 'draft' })),
  'publishes/p1': { status: 'building', startedAt: Date.now() - 5000, by: 'owner1' },
  ...extra,
});

test('build: a broken live entry stops the publish and says why', async () => {
  seed({ [`${mainType}/c`]: withoutId(brokenEntry(mainType)) });
  let code = null;
  process.exit = (c) => { code = c; throw new Error('exit'); };
  await import('../scripts/build-content.js?fail').catch(() => {});
  process.exit = realExit;
  assert.equal(code, 1);
  const p = docs.get('publishes/p1');
  assert.equal(p.status, 'failed');
  assert.ok(p.errors.some((e) => e.id === 'c' && e.type === mainType));
});

test('build: good content becomes JSON files, then the publish is marked live', async () => {
  seed();
  await import('../scripts/build-content.js?ok');
  const files = (await readdir(dir)).sort();
  assert.deepEqual(files, [...typeKeys.map((k) => `${k}.json`), 'meta.json', 'pages.json', 'seo.json', 'settings.json', 'site.json'].sort());
  const items = JSON.parse(await readFile(join(dir, `${mainType}.json`), 'utf8'));
  assert.deepEqual(items.map((i) => i.id), ['a'], 'drafts stay off the site');
  assert.deepEqual(JSON.parse(await readFile(join(dir, 'pages.json'), 'utf8'))[firstPage], goodPages()[firstPage]);

  await import('../scripts/mark-live.js?ok');
  assert.equal(docs.get('publishes/p1').status, 'live');
  assert.equal(docs.get('publishes/p1').entries, 1);
  assert.deepEqual(docs.get(`pages/${firstPage}`)._live, goodPages()[firstPage]);
});
