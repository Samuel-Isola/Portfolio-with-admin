import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkField } from '../shared/checks.js';
import { publicEntry } from '../shared/publish-check.js';
import { injectHead, headTags } from '../shared/head.js';
import { resolveHead } from '../shared/seo.js';
import { sampleValue } from '../shared/sample.js';

test('checks: a pattern rejects the wrong format and a range rejects numbers outside it', () => {
  const slug = { type: 'text', label: 'Page address', pattern: '^[a-z0-9]+(-[a-z0-9]+)*$', patternMessage: 'Use lowercase letters, numbers and single dashes.' };
  assert.equal(checkField(slug, 'Not A Slug'), 'Use lowercase letters, numbers and single dashes.');
  assert.equal(checkField(slug, 'good-slug-2'), null);
  assert.match(checkField({ type: 'text', label: 'Code', pattern: '^[0-9]+$' }, 'abc'), /not in the right format/);
  const score = { type: 'number', label: 'Score', range: [0, 100] };
  assert.equal(checkField(score, 101), 'Score should be between 0 and 100');
  assert.equal(checkField(score, 0), null);
  assert.equal(checkField(score, 100), null);
});

test('sample: a field can carry its own sample value', () => {
  const f = { type: 'text', label: 'Page address', max: 60, sample: 'sample-page' };
  assert.equal(sampleValue(f, 0), 'sample-page');
  assert.equal(sampleValue(f, 1), 'sample-page-2');
});

test('publish: photos that already live on the site keep their path and srcset', () => {
  const type = { fields: { pics: { type: 'images' } } };
  const row = publicEntry(type, { id: 'a', pics: [{ src: '/public/images/a.webp', srcset: '/public/images/a-640.webp 640w, /public/images/a.webp 1184w', w: 1184, h: 675, alt: 'A shot' }, { id: 'site/b', w: 10, h: 10, alt: 'B' }] });
  assert.equal(row.pics[0].src, '/public/images/a.webp');
  assert.match(row.pics[0].srcset, /640w/);
  assert.equal(row.pics[1].src, undefined);
  assert.equal(row.pics[1].id, 'site/b');
});

test('search: a photo kept on the site gets a full web address in share tags', () => {
  const settings = { name: 'Studio', url: 'https://studio.example', language: 'en', timezone: 'UTC', currency: 'USD', brandColor: '#112233' };
  const seo = { site: { title: 'Studio', description: 'd' }, images: { share: { src: '/public/images/og.jpg', w: 1200, h: 630, alt: 'Share' }, favicon: { src: '/public/favicons/icon-512.png', w: 512, h: 512, alt: 'Icon' } } };
  const h = resolveHead({ seo, settings, pageKey: 'home' });
  assert.equal(h.image, 'https://studio.example/public/images/og.jpg');
  assert.equal(h.favicon.png32, 'https://studio.example/public/favicons/icon-512.png');
});

test('head: the page keeps its own icons, share photo and theme colour when the settings give none', () => {
  const page = '<html lang="en"><head><meta name="kit-page" content="home"><title>Old</title><meta name="theme-color" content="#f8efde"><link rel="icon" href="favicon.ico"><link rel="apple-touch-icon" href="a.png"><meta property="og:image" content="https://x.test/og.jpg"><meta name="twitter:card" content="summary_large_image"><meta property="og:title" content="Old"></head><body></body></html>';
  const h = { lang: 'en-NG', siteName: 'Studio', title: 'New title', description: 'New description', keywords: [], url: 'https://x.test/', image: '', imageAlt: '', favicon: null, color: '#112233' };
  const out = injectHead(page, h);
  assert.match(out, /<title>New title<\/title>/);
  assert.match(out, /rel="icon" href="favicon.ico"/);
  assert.match(out, /rel="apple-touch-icon" href="a.png"/);
  assert.match(out, /og:image" content="https:\/\/x.test\/og.jpg"/);
  assert.equal((out.match(/twitter:card/g) || []).length, 1);
  assert.match(out, /twitter:card" content="summary_large_image"/);
  assert.match(out, /theme-color" content="#f8efde"/);
  assert.doesNotMatch(out, /#112233/);
  assert.doesNotMatch(out, /og:title" content="Old"/);
});

test('head: with no icon, share photo or colour on the page, the settings fill them in', () => {
  const page = '<html><head><meta name="kit-page" content="home"></head><body></body></html>';
  const h = { lang: 'en', siteName: 'Studio', title: 'T', description: 'D', keywords: [], url: 'https://x.test/', image: 'https://x.test/s.jpg', imageAlt: 'S', favicon: { png32: 'https://x.test/f32.png', png192: 'https://x.test/f192.png', apple: 'https://x.test/fa.png' }, color: '#112233' };
  const out = injectHead(page, h);
  assert.match(out, /og:image" content="https:\/\/x.test\/s.jpg"/);
  assert.match(out, /rel="icon" type="image\/png" sizes="32x32"/);
  assert.match(out, /theme-color" content="#112233"/);
  assert.match(out, /twitter:card" content="summary_large_image"/);
});

test('head: a page can ask for another share type, like article', () => {
  assert.match(headTags({ title: 'T', type: 'article' }), /og:type" content="article"/);
  assert.match(headTags({ title: 'T' }), /og:type" content="website"/);
});

test('content: a photo used in two photo fields is counted once', async () => {
  const { imageIdsOf } = await import('../shared/content.js');
  const type = { fields: { a: { type: 'images' }, b: { type: 'images' } } };
  assert.deepEqual(imageIdsOf(type, { a: [{ id: 'site/x' }], b: [{ id: 'site/x' }, { id: 'site/y' }] }), ['site/x', 'site/y']);
});

test('headers: a site-wide rule is spread over the site folder and never touches the admin', async () => {
  const { scopeSiteRules } = await import('../scripts/_headers.js');
  const text = '/*\n  X-Frame-Options: DENY\n\n/src/fonts/*\n  Cache-Control: public, max-age=31536000\n';
  const out = scopeSiteRules(text, [
    { name: 'index.html', dir: false }, { name: 'projects', dir: true }, { name: 'admin', dir: true }, { name: '_headers', dir: false },
  ]);
  assert.match(out, /^\/\n  X-Frame-Options: DENY/);
  assert.match(out, /\/index\.html\n  X-Frame-Options: DENY/);
  assert.match(out, /\/projects\/\*\n  X-Frame-Options: DENY/);
  assert.doesNotMatch(out, /^\/admin/m);
  assert.doesNotMatch(out, /^\/\*$/m);
  assert.match(out, /\/src\/fonts\/\*\n  Cache-Control/);
});
