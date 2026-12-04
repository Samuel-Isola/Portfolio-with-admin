import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from './_env.js';
import { typeKeys } from '../shared/schema.js';
import { footer, BRAND } from '../render/layout.js';
import { homePage, projectPage, notesIndexPage, notePage, sitemapUrls } from '../render/pages.js';

const root = new URL('../', import.meta.url);
const env = await loadEnv();
const src = new URL('site/', root);
const out = new URL(`${(env.PAGES_DIR || '.site').replace(/\/?$/, '/')}`, root);
const contentDir = new URL(`${(env.CONTENT_DIR || 'content').replace(/\/?$/, '/')}`, root);
const readJson = (name, fallback) => readFile(new URL(name, contentDir), 'utf8').then(JSON.parse, () => fallback);
const exists = (u) => stat(u).then(() => true, () => false);
const write = async (rel, text) => {
  const file = new URL(rel, out);
  await mkdir(dirname(fileURLToPath(file)), { recursive: true });
  await writeFile(file, text);
};

const meta = await readJson('meta.json', {});
const content = {
  cloudName: meta.cloudName || '',
  settings: await readJson('settings.json', {}),
  site: await readJson('site.json', {}),
  pages: await readJson('pages.json', {}),
  seo: await readJson('seo.json', {}),
  types: {},
  year: new Date().getFullYear(),
};
for (const t of typeKeys) content.types[t] = await readJson(`${t}.json`, []);
if (!content.settings.url) throw new Error('content/settings.json has no site address. Run npm run seed:check first.');

await rm(out, { recursive: true, force: true });
await cp(src, out, { recursive: true });

const generated = new Set();
const emit = async (rel, html) => {
  if (!html) return;
  await write(rel, html);
  generated.add(rel);
};

await emit('index.html', homePage(content));
await emit('trust_studies/index.html', notesIndexPage(content));
for (const p of content.types.projects) if (p.slug) await emit(`projects/${p.slug}.html`, projectPage(content, p.slug));
for (const n of content.types.notes) if (n.slug && !n.byHand) await emit(`trust_studies/articles/${n.slug}.html`, notePage(content, n.slug));

const waText = content.pages?.home?.audit?.whatsappText || '';
async function htmlFiles(dir, prefix = '') {
  const found = [];
  for (const d of await readdir(dir, { withFileTypes: true })) {
    if (d.isDirectory()) found.push(...await htmlFiles(new URL(`${d.name}/`, dir), `${prefix}${d.name}/`));
    else if (d.name.endsWith('.html')) found.push(`${prefix}${d.name}`);
  }
  return found;
}
const FOOTER = /<footer class="site-footer">[\s\S]*?<\/footer>/;
let refreshed = 0;
for (const relPath of await htmlFiles(out)) {
  if (generated.has(relPath) || relPath === '404.html') continue;
  const file = new URL(relPath, out);
  const html = await readFile(file, 'utf8');
  if (!FOOTER.test(html)) continue;
  const depth = relPath.split('/').length - 1;
  await writeFile(file, html.replace(FOOTER, () => footer({ depth, site: content.site, waText, year: content.year })));
  refreshed++;
}

const cv = new URL(`public/files/${BRAND.cvFile}`, out);
if (!(await exists(cv))) {
  const files = new URL('public/files/', out);
  const match = (await readdir(files).catch(() => [])).find((f) => f.toLowerCase() === BRAND.cvFile.toLowerCase());
  if (match) await cp(new URL(match, files), cv);
}

const today = new Date().toISOString().slice(0, 10);
const oldMap = await readFile(new URL('sitemap.xml', src), 'utf8').catch(() => '');
const oldRows = [...oldMap.matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]*)<\/lastmod>)?(?:<priority>([^<]*)<\/priority>)?<\/url>/g)]
  .map(([, loc, lastmod, priority]) => ({ loc, lastmod, priority }));
const fresh = sitemapUrls(content);
const freshLocs = new Set(fresh.map((u) => u.loc));
const generatedArea = (loc) => /\/projects\/|\/trust_studies\//.test(loc) || /^https?:\/\/[^/]+\/$/.test(loc);
const kept = oldRows.filter((u) => !freshLocs.has(u.loc) && !generatedArea(u.loc));
const rows = [...fresh.map((u) => ({ ...u, lastmod: today })), ...kept];
await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.map((u) => `\t<url><loc>${u.loc}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}${u.priority ? `<priority>${u.priority}</priority>` : ''}</url>`).join('\n')}\n</urlset>\n`);

console.log(`Pages built in ${out.pathname.replace(root.pathname, '')}: ${generated.size} generated, footer refreshed on ${refreshed} other pages, sitemap with ${rows.length} addresses.`);
