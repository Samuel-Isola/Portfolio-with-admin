import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import kit from '../shared/site.config.js';
import { typeKeys } from '../shared/schema.js';
import { resolvePlan } from '../shared/plans.js';
import { prepareContent } from '../shared/publish-check.js';
import { settingsSeed } from '../shared/settings.js';
import { seoSeed } from '../shared/seo.js';

const read = (dir, name) => readFile(new URL(`../${dir}/${name}.json`, import.meta.url), 'utf8').then(JSON.parse, () => null);

async function load() {
  const entries = {};
  for (const t of typeKeys) entries[t] = ((await read('content', t)) || []).map((row, i) => ({ ...row, status: 'live', order: i }));
  const settings = (await read('seed', 'settings')) || settingsSeed(kit);
  const seo = (await read('seed', 'seo')) || seoSeed(settings);
  return { entries, pages: await read('content', 'pages'), site: await read('content', 'site'), settings, seo };
}

test('seed: the starting content passes every publish check', async () => {
  const data = await load();
  const { errors, live, content } = prepareContent({ plan: resolvePlan({ tier: 'pro' }), ...data, kit });
  assert.deepEqual(errors.map((e) => e.message), []);
  assert.equal(content.types.projects.length, 5);
  assert.equal(content.types.notes.length, 3);
  assert.equal(content.types.reviews.length, 1);
  assert.ok(live >= 9);
});

test('seed: photos that live on the site keep their file paths through the checks', async () => {
  const data = await load();
  const { content } = prepareContent({ plan: resolvePlan({ tier: 'pro' }), ...data, kit });
  for (const p of content.types.projects) {
    const first = p.images[0];
    assert.match(first.src, /^\/public\/images\//);
    assert.ok(first.alt.length > 5);
  }
});

test('seed: every case study and note has a unique page address', async () => {
  const data = await load();
  for (const t of ['projects', 'notes']) {
    const slugs = data.entries[t].map((r) => r.slug);
    assert.equal(new Set(slugs).size, slugs.length);
    assert.ok(slugs.every((s) => /^[a-z0-9-]+$/.test(s)));
  }
});

test('seed: the three hand-written notes are marked so the builder leaves their pages alone', async () => {
  const data = await load();
  assert.equal(data.entries.notes.filter((n) => n.byHand).length, 3);
});
