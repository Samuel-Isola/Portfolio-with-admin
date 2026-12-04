import { test } from 'node:test';
import assert from 'node:assert/strict';
import { types, pages, site, typeKeys } from '../shared/schema.js';
import { defaultPlan, resolvePlan, allowedTypes } from '../shared/plans.js';
import { validateEntry, validateSections } from '../shared/checks.js';
import { toCsvRow, fromCsvRow, imageIdsOf } from '../shared/content.js';
import { parseCsv, objectsToCsv, csvToObjects } from '../shared/csv.js';
import { imageUrl } from '../shared/cloudinary.js';
import { prepareContent, publicEntry } from '../shared/publish-check.js';
import { encodeFields, decodeFields } from '../shared/firestore.js';
import { formatMoney, fromZonedInput, toZonedInput, dayKey } from '../shared/locale.js';
import { channelsFor, contactHref, bestContact } from '../shared/contact.js';
import { checkKeyword, keywordProblems, repeatWarnings, resolveHead } from '../shared/seo.js';
import { injectHead, pageKeyOf } from '../shared/head.js';
import { resolveSettings, settingsDef } from '../shared/settings.js';
import { sectionFields } from '../shared/content.js';
import { photo, mainType, otherType, otherPage, goodEntry, goodPages as makePages, titleKey, imageKey, brokenEntry } from './_fixtures.js';

const T = types[mainType];
const tf = titleKey();
const imgKey = imageKey();
const goodItem = (over = {}) => goodEntry(mainType, over);
const goodPages = makePages();
const pageWithRequired = Object.keys(pages).find((k) => sectionFields(pages[k]).some(({ field }) => field.required));
const goodSite = { business: {}, contact: { main: 'whatsapp', whatsapp: '2348000000000' } };
const goodSettings = { site: { name: 'Perfect Fit', url: 'https://perfectfit.ng' }, region: { language: 'en-NG', timezone: 'Africa/Lagos', currency: 'NGN' } };

test('plans: missing fields fall back to the tier defaults', () => {
  const p = resolvePlan({ tier: 'growth', features: { history: true }, limits: { logins: 9 } });
  assert.equal(p.features.media, true);
  assert.equal(p.features.history, true);
  assert.equal(p.limits.logins, 9);
  assert.equal(resolvePlan(null).tier, 'starter');
  assert.equal(resolvePlan({ tier: 'nonsense' }).tier, 'starter');
});

test('plans: Starter gets the first content type only', () => {
  assert.deepEqual(allowedTypes(defaultPlan('starter'), typeKeys), typeKeys.slice(0, 1));
  assert.deepEqual(allowedTypes(defaultPlan('pro'), typeKeys), typeKeys);
});

test('checks: a live entry needs its required fields and a described photo', () => {
  assert.deepEqual(validateEntry(T, goodItem()), []);
  if (imgKey && T.fields[imgKey].min) {
    assert.ok(validateEntry(T, goodItem({ [imgKey]: [] })).some((p) => /photo/i.test(p.message)));
    assert.ok(validateEntry(T, goodItem({ [imgKey]: [{ ...photo, alt: '' }] })).length > 0);
  }
  if (T.fields[tf].required) assert.ok(validateEntry(T, goodItem({ [tf]: '' })).some((p) => p.field === tf));
  if (T.fields[tf].max) assert.ok(validateEntry(T, goodItem({ [tf]: 'x'.repeat(T.fields[tf].max + 1) })).length > 0);
});

test('checks: required page and site fields', () => {
  if (pageWithRequired) assert.ok(validateSections(pages[pageWithRequired], {}).length > 0);
  for (const k of Object.keys(pages)) assert.deepEqual(validateSections(pages[k], goodPages[k]), []);
  assert.ok(validateSections(site, {}).some((p) => /main contact/i.test(p.message)));
  assert.deepEqual(validateSections(site, goodSite), []);
});

test('publish check: passes good content and trims it for the site', () => {
  const r = prepareContent({ plan: defaultPlan('pro'), entries: { [mainType]: [goodItem(), goodItem({ id: 'd', status: 'draft' })] }, pages: goodPages, site: goodSite, settings: goodSettings });
  assert.deepEqual(r.errors, []);
  assert.equal(r.live, 1);
  assert.equal(r.content.types[mainType].length, 1);
  const out = r.content.types[mainType][0];
  assert.equal(out.status, undefined, 'system fields stay out of the site data');
  if (imgKey) assert.deepEqual(Object.keys(out[imgKey][0]).sort(), ['alt', 'focus', 'h', 'id', 'w']);
});

test('publish check: refuses broken live entries, the live limit and empty site info', () => {
  const plan = resolvePlan({ tier: 'starter', limits: { liveEntries: 1 } });
  const r = prepareContent({ plan, entries: { [mainType]: [goodItem(), brokenEntry(mainType, { id: 'i2' })] }, pages: goodPages, site: {} });
  assert.ok(r.errors.some((e) => e.type === mainType && e.id === 'i2'));
  assert.ok(r.errors.some((e) => /plan allows 1/.test(e.message)));
  assert.ok(r.errors.some((e) => e.settings === 'site'));
});

test('publish check: Starter never publishes a second content type', { skip: !otherType && 'only one content type' }, () => {
  const r = prepareContent({ plan: defaultPlan('starter'), entries: { [mainType]: [goodItem()], [otherType]: [goodEntry(otherType, { id: 'l', status: 'live' })] }, pages: goodPages, site: goodSite, settings: goodSettings });
  assert.deepEqual(r.errors, []);
  assert.equal(r.content.types[otherType], undefined);
});

test('publish check: an announcement stays up through its last day in the site time zone', { skip: !site.sections.announcement && 'no announcement bar in this schema' }, () => {
  const until = Date.parse('2026-12-05T12:00:00Z');
  const s = { ...goodSite, announcement: { on: true, text: 'Sale', until } };
  const run = (now, timezone = 'Africa/Lagos') => prepareContent({ plan: defaultPlan('pro'), entries: {}, pages: goodPages, site: s, settings: { ...goodSettings, region: { ...goodSettings.region, timezone } }, now }).content.site.announcement.on;
  assert.equal(run(Date.parse('2026-12-05T22:30:00Z')), true);
  assert.equal(run(Date.parse('2026-12-05T23:30:00Z')), false);
  assert.equal(run(Date.parse('2026-12-06T03:00:00Z'), 'America/New_York'), true);
});

test('settings: defaults fill gaps and bad values stop the publish', () => {
  const s = resolveSettings({ region: { currency: 'GHS' } }, { defaults: { name: 'Shop', url: 'https://shop.com', language: 'en-GH', timezone: 'Africa/Accra', currency: 'NGN' } });
  assert.equal(s.currency, 'GHS');
  assert.equal(s.timezone, 'Africa/Accra');
  assert.deepEqual(validateSections(settingsDef, goodSettings), []);
  const bad = validateSections(settingsDef, { site: { name: 'x', url: 'nope', brandColor: 'red' }, region: { language: 'not a tag', timezone: 'Mars/Base', currency: 'naira' } });
  assert.equal(bad.length, 5);
  const r = prepareContent({ plan: defaultPlan('pro'), entries: {}, pages: goodPages, site: goodSite, settings: { ...goodSettings, region: { ...goodSettings.region, currency: 'xx' } } });
  assert.ok(r.errors.some((e) => e.settings === 'settings'));
  assert.equal(r.content.settings.name, 'Perfect Fit');
});

test('locale: money in any currency, and times in the site zone', () => {
  assert.equal(formatMoney(42000, { currency: 'NGN', locale: 'en-NG' }), '₦42,000');
  assert.equal(formatMoney(42.5, { currency: 'GBP', locale: 'en-GB' }), '£42.50');
  assert.equal(formatMoney('', { currency: 'USD' }), '');
  const ms = fromZonedInput('2026-12-05T09:00', 'Africa/Lagos');
  assert.equal(new Date(ms).toISOString(), '2026-12-05T08:00:00.000Z');
  assert.equal(toZonedInput(ms, 'Asia/Kolkata'), '2026-12-05T13:30');
  assert.equal(new Date(fromZonedInput('2026-07-01T09:00', 'America/New_York')).toISOString(), '2026-07-01T13:00:00.000Z');
  assert.equal(dayKey(Date.parse('2026-12-05T23:30:00Z'), 'Africa/Lagos'), '2026-12-06');
});

test('contact: the main channel comes first and links are built per channel', () => {
  const c = { main: 'email', whatsapp: '234 801 234 5678', phone: '2348012345678', email: 'hi@shop.com' };
  assert.deepEqual(channelsFor(c), ['email', 'whatsapp', 'call', 'sms']);
  assert.equal(contactHref('whatsapp', c, { text: 'Hi there' }), 'https://wa.me/2348012345678?text=Hi%20there');
  assert.equal(contactHref('call', c), 'tel:+2348012345678');
  assert.equal(contactHref('email', c, { subject: 'Order' }), 'mailto:hi@shop.com?subject=Order');
  assert.equal(bestContact({ name: 'Sam', email: 'sam@x.com' }).channel, 'email');
  assert.equal(bestContact({ name: 'Sam' }), null);
  const needs = validateSections(site, { contact: { main: 'call', whatsapp: '2348012345678' } });
  assert.ok(needs.some((p) => /phone number/i.test(p.message)));
});

test('keywords: limits, near duplicates and overused words are refused', () => {
  const list = [];
  for (const k of ['corporate wear', 'office dress', 'pink dress', 'dress shop']) {
    const r = checkKeyword(list, k);
    if (!r.message) list.push(r.value);
  }
  assert.deepEqual(list, ['corporate wear', 'office dress', 'pink dress', 'dress shop']);
  assert.match(checkKeyword(list, 'Corporate Wears').message, /means the same/);
  assert.match(checkKeyword(list, 'dresses ilorin').message, /already in 3/);
  assert.match(checkKeyword(list, 'one two three four five six').message, /5 words/);
  assert.match(checkKeyword(Array.from({ length: 10 }, (_, i) => `k${i}x`), 'new one').message, /limit of 10/);
  assert.equal(keywordProblems(['shoe', 'shoes']).length, 1);
  assert.equal(repeatWarnings('Dress dress dress dress', ['dress']).length, 1);
  assert.equal(repeatWarnings('Corporate wear for teams', ['corporate wear']).length, 0);
});

test('search tags: built per page and written into the HTML', () => {
  const seo = { site: { title: 'Corporate wear | Perfect Fit', description: 'Ready-made office wear.', keywords: ['corporate wear'], sameEverywhere: false }, images: { share: { id: 'site/s', w: 1200, h: 630 }, favicon: { id: 'site/f', w: 512, h: 512 } }, ...(otherPage ? { [`p_${otherPage}`]: { description: 'Answers about sizes.' } } : {}) };
  const settings = resolveSettings(goodSettings, {});
  const home = resolveHead({ seo, settings, pageKey: 'home', cloudName: 'demo' });
  assert.equal(home.title, 'Corporate wear | Perfect Fit');
  if (otherPage) {
    const other = resolveHead({ seo, settings, pageKey: otherPage, cloudName: 'demo' });
    assert.equal(other.title, `${pages[otherPage].label} | Perfect Fit`);
    assert.equal(other.description, 'Answers about sizes.');
  }
  assert.match(home.image, /f_jpg/);
  assert.match(home.favicon.png32, /f_png.*w_32/);
  const page = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="kit-page" content="home"><title>Old</title><meta name="description" content="old"><link rel="icon" href="/x.ico"></head><body></body></html>';
  assert.equal(pageKeyOf(page), 'home');
  const out = injectHead(page, home);
  assert.match(out, /<html lang="en-NG">/);
  assert.match(out, /<title>Corporate wear \| Perfect Fit<\/title>/);
  assert.match(out, /og:image" content="https:\/\/res\.cloudinary\.com/);
  assert.match(out, /name="keywords" content="corporate wear"/);
  assert.doesNotMatch(out, /Old|x\.ico|content="old"/);
  const r = prepareContent({ plan: defaultPlan('pro'), entries: {}, pages: goodPages, site: goodSite, settings: goodSettings, seo: { site: { title: '' } } });
  assert.ok(r.errors.some((e) => e.settings === 'seo'));
});

test('csv: round trip keeps commas, quotes and new lines', () => {
  const rows = [{ name: 'Dress, "pink"', note: 'line 1\nline 2' }];
  assert.deepEqual(csvToObjects(objectsToCsv(rows)), rows);
  assert.deepEqual(parseCsv('a,b\r\n1,2\r\n'), [['a', 'b'], ['1', '2']]);
});

test('csv: entry rows convert both ways', () => {
  const e = goodItem();
  const back = fromCsvRow(T, toCsvRow(T, e));
  for (const [k, f] of Object.entries(T.fields)) {
    if (['text', 'textarea', 'money', 'number', 'select', 'tags', 'url', 'email', 'phone', 'date'].includes(f.type)) assert.deepEqual(back[k], e[k], k);
  }
  if (imgKey) assert.deepEqual(imageIdsOf(T, e), ['site/a']);
});

test('cloudinary: delivery URL uses auto format and the focus point', () => {
  const u = imageUrl('demo', photo, { w: 400, h: 500 });
  assert.match(u, /^https:\/\/res\.cloudinary\.com\/demo\/image\/upload\/f_auto,q_auto,c_fill,w_400,h_500,g_xy_center,x_800,y_500\/site\/a$/);
  assert.match(imageUrl('demo', { id: 'site/b' }, { w: 100, h: 100 }), /g_auto/);
});

test('firestore: values survive encode and decode', () => {
  const v = { s: 'x', n: 3, f: 1.5, b: true, z: null, a: [1, 'two'], m: { deep: { k: 'v' } } };
  assert.deepEqual(decodeFields(encodeFields(v)), v);
});

test('publicEntry keeps only schema fields', () => {
  const e = publicEntry(T, { ...goodItem(), secret: 'no', updatedBy: 'uid' });
  assert.equal(e.secret, undefined);
  assert.equal(e.updatedBy, undefined);
  assert.equal(e[tf], goodItem()[tf]);
});
