import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { typeKeys } from '../shared/schema.js';
import { homePage, projectPage, notesIndexPage, notePage, sitemapUrls } from '../render/pages.js';
import { blocks, inline, emph } from '../render/text.js';
import { whatsappLink } from '../render/layout.js';

const read = (name) => readFile(new URL(`../content/${name}.json`, import.meta.url), 'utf8').then(JSON.parse);
const base = {
  cloudName: '',
  settings: await read('settings'),
  site: await read('site'),
  pages: await read('pages'),
  seo: await read('seo'),
  types: Object.fromEntries(await Promise.all(typeKeys.map(async (t) => [t, await read(t)]))),
  year: 2026,
};
const clone = () => JSON.parse(JSON.stringify(base));
const count = (html, needle) => html.split(needle).length - 1;

test('text: bold, italic and links are turned into markup and everything else is escaped', () => {
  assert.equal(inline('A **bold** and *soft* word'), 'A <strong>bold</strong> and <em>soft</em> word');
  assert.equal(emph('Few *enquiries*?'), 'Few <em>enquiries</em>?');
  assert.equal(inline('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  assert.match(inline('[Shopify](shopify/index.html)'), /<a href="shopify\/index.html">Shopify<\/a>/);
  assert.match(inline('[Docs](https://example.com/a?b=1&c=2)'), /target="_blank" rel="noopener"/);
  assert.equal(inline('[bad](javascript:evil)'), 'bad');
});

test('text: blank lines make paragraphs, dashes make bullets, hashes make headings', () => {
  const html = blocks('First paragraph.\n\n- one\n- **two**\n\n## A heading\n\n> A quote\n\nLast one.');
  assert.match(html, /^<p>First paragraph\.<\/p>/);
  assert.match(html, /<ul><li>one<\/li><li><strong>two<\/strong><\/li><\/ul>/);
  assert.match(html, /<h2>A heading<\/h2>/);
  assert.match(html, /<p class="pull">A quote<\/p>/);
  assert.match(html, /<p>Last one\.<\/p>$/);
});

test('whatsapp: the link carries the number and the first words, with a space left for the visitor', () => {
  assert.equal(whatsappLink('+234 911 558 9440', "Hi, I'd like a chat:"), 'https://wa.me/2349115589440?text=Hi%2C%20I%27d%20like%20a%20chat%3A%20');
  assert.equal(whatsappLink('', 'Hi'), '');
});

test('home: every live case study and field note shows up, and nothing is left blank', () => {
  const html = homePage(base);
  assert.equal(count(html, 'class="case-card reveal"'), base.types.projects.length);
  assert.equal(count(html, 'case-card--cta'), 1);
  assert.equal(count(html, 'class="note-card reveal"'), Math.min(3, base.types.notes.length));
  assert.doesNotMatch(html, /undefined|\[object|NaN/);
  assert.match(html, /<h1 class="hero__title" id="hero-title">Getting visitors but <em>few enquiries<\/em>\? I find out why\.<\/h1>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/samuelisola\.netlify\.app\/">/);
});

test('home: a new case study appears on the home page and gets its own page and a Next link', () => {
  const content = clone();
  const first = content.types.projects[0];
  content.types.projects.push({ ...first, id: 'new-one', name: 'New One', slug: 'new-one', shortName: 'Newbie', trackId: 'newone' });
  const home = homePage(content);
  assert.match(home, /href="projects\/new-one\.html" data-cta="work_newone"/);
  const last = projectPage(content, 'new-one');
  assert.match(last, /<h1>New One<\/h1>/);
  assert.match(last, new RegExp(`Next: ${first.shortName || first.name}`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  const before = projectPage(content, content.types.projects[content.types.projects.length - 2].slug);
  assert.match(before, /href="new-one\.html">Next: Newbie/);
});

test('case study: scores, notes under them and the live link only appear when they were filled in', () => {
  const content = clone();
  const p = content.types.projects.find((x) => x.slug === 'st-rina-creamery');
  const html = projectPage(content, p.slug);
  assert.match(html, /data-band="ok"><b>76<\/b>/);
  assert.match(html, /Mobile performance sits at 76/);
  const bare = { ...p, slug: 'bare', id: 'bare', liveUrl: '', role: '', mNote: '', dNote: '' };
  for (const k of ['mPerf', 'mAccess', 'mBest', 'mSeo']) delete bare[k];
  content.types.projects.push(bare);
  const out = projectPage(content, 'bare');
  assert.doesNotMatch(out, /Live page|My role|<h3>Mobile<\/h3>/);
  assert.match(out, /<h3>Desktop<\/h3>/);
});

test('case study: the head, share image and structured data come from the entry', () => {
  const html = projectPage(base, 'teenage-mothers-matters');
  assert.match(html, /<title>Teenage Mothers Matters: case study \| The Trust Researcher<\/title>/);
  assert.match(html, /property="og:image" content="https:\/\/samuelisola\.netlify\.app\/public\/images\/projects\/tmm-home\.webp"/);
  assert.match(html, /"@type":"CreativeWork"/);
  assert.match(html, /<img src="\.\.\/public\/images\/projects\/tmm-home\.webp" width="1184" height="675" fetchpriority="high"/);
});

test('case study: photos uploaded through the admin use Cloudinary and keep their size', () => {
  const content = clone();
  content.cloudName = 'demo';
  const p = content.types.projects[0];
  p.images = [{ id: 'portfolio/abc', w: 2000, h: 1000, alt: 'Uploaded shot' }];
  const page = projectPage(content, p.slug);
  assert.match(page, /res\.cloudinary\.com\/demo\/image\/upload\/f_auto,q_auto,c_fill,w_1184,g_auto\/portfolio\/abc/);
  assert.match(page, /width="1184" height="592"/);
  const home = homePage(content);
  assert.match(home, /srcset="[^"]*w_640[^"]*640w, [^"]*w_1184[^"]*1184w"/);
  assert.match(home, /width="640" height="320"/);
});

test('field notes: the list shows every note and a note written in the admin gets a page', () => {
  const content = clone();
  content.types.notes.push({
    id: 'fresh', title: 'A fresh note', summary: 'Why it matters.', minutes: 3, slug: 'fresh', trackId: 'fresh', byHand: false,
    images: [{ src: '/public/images/field-notes/meta-ads/hero.webp', w: 1000, h: 667, alt: 'A dashboard' }],
    lead: 'The short version.', body: 'First paragraph.\n\n## Why\n\n- one\n- two\n\nLast.',
  });
  const index = notesIndexPage(content);
  assert.equal(count(index, 'class="note-card reveal"'), content.types.notes.length);
  assert.match(index, /href="articles\/fresh\.html" data-cta="note_fresh"/);
  const note = notePage(content, 'fresh');
  assert.match(note, /<h1>A fresh note<\/h1>/);
  assert.match(note, /<h2>Why<\/h2>/);
  assert.match(note, /<li>one<\/li>/);
  assert.match(note, /<img src="\.\.\/\.\.\/public\/images\/field-notes\/meta-ads\/hero\.webp"/);
  assert.match(note, /Keep reading/);
  assert.equal(notePage(content, 'meta-ads-listicle'), null, 'notes written by hand are not generated');
});

test('reviews: the first short one sits by the main button and the stars match the rating', () => {
  const content = clone();
  content.types.reviews = [
    { id: 'a', name: 'Ada', source: 'Google review', stars: '4', quote: 'Solid work.', short: 'Solid.' },
    { id: 'b', name: 'Bisi', stars: '5', quote: 'Great.' },
  ];
  const html = homePage(content);
  assert.match(html, /<span class="stars" role="img" aria-label="4 out of 5 stars"><i><\/i><i><\/i><i><\/i><i><\/i><\/span>/);
  assert.match(html, /“Solid\.” <span class="muted">Ada, Google review<\/span>/);
  assert.equal(count(html, '<figure class="quote"'), 2);
  content.types.reviews = [];
  const none = homePage(content);
  assert.doesNotMatch(none, /id="proof"|proof-pill/);
});

test('contact: no WhatsApp number or social links means no empty buttons', () => {
  const content = clone();
  content.site = { ...content.site, contact: { main: 'email', email: 'a@b.co' }, social: {} };
  const html = homePage(content);
  assert.doesNotMatch(html, /wa\.me|class="social"|footer_x/);
  assert.match(html, /mailto:a@b\.co/);
});

test('sitemap: lists the home page, every case study, the notes list and every note', () => {
  const urls = sitemapUrls(base).map((u) => u.loc);
  assert.equal(urls.length, 1 + base.types.projects.length + 1 + base.types.notes.length);
  assert.ok(urls.includes('https://samuelisola.netlify.app/trust_studies/'));
});
