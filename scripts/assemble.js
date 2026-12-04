import { cp, rm, readFile, writeFile, stat, readdir } from 'node:fs/promises';
import { injectHead, pageKeyOf } from '../shared/head.js';
import { loadEnv } from './_env.js';
import { scopeSiteRules } from './_headers.js';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const exists = (u) => stat(u).then(() => true, () => false);

const env = await loadEnv();
const siteDir = new URL(`${(env.SITE_DIR || 'site').replace(/\/?$/, '/')}`, root);
if (!(await exists(siteDir))) throw new Error(`No site folder at ${siteDir.pathname}. Put your website in site/ or set SITE_DIR.`);

await rm(dist, { recursive: true, force: true });
await cp(siteDir, dist, { recursive: true });
for (const dir of ['content', 'admin', 'shared', 'site-snippets']) {
  if (await exists(new URL(`${dir}/`, root))) await cp(new URL(`${dir}/`, root), new URL(`${dir}/`, dist), { recursive: true });
}
const contentDir = new URL(`${(env.CONTENT_DIR || 'content').replace(/\/?$/, '/')}`, root);
const seo = await readFile(new URL('seo.json', contentDir), 'utf8').then(JSON.parse, () => null);
const SKIP = new Set(['admin', 'shared', 'content', 'site-snippets']);
async function htmlFiles(dir, rel = '') {
  const out = [];
  for (const d of await readdir(dir, { withFileTypes: true })) {
    if (!rel && SKIP.has(d.name)) continue;
    if (d.isDirectory()) out.push(...await htmlFiles(new URL(`${d.name}/`, dir), `${rel}${d.name}/`));
    else if (d.name.endsWith('.html')) out.push(`${rel}${d.name}`);
  }
  return out;
}
let tagged = 0;
if (seo?.pages) {
  for (const rel of await htmlFiles(dist)) {
    const file = new URL(rel, dist);
    const text = await readFile(file, 'utf8');
    const key = pageKeyOf(text);
    const head = key && seo.pages[key];
    if (!head) continue;
    const path = rel.replace(/(^|\/)index\.html$/, '$1');
    let url = head.url;
    try { url = new URL(path, head.url).href; } catch { }
    await writeFile(file, injectHead(text, { ...head, url }));
    tagged++;
  }
}
const kitHeaders = await readFile(new URL('_headers', root), 'utf8');
const siteHeaders = await readFile(new URL('_headers', siteDir), 'utf8').catch(() => '');
const entries = (await readdir(siteDir, { withFileTypes: true })).map((d) => ({ name: d.name, dir: d.isDirectory() }));
await writeFile(new URL('_headers', dist), `${scopeSiteRules(siteHeaders, entries).trim()}\n\n${kitHeaders.trim()}\n`.trimStart());
console.log(`Site assembled in dist/.${tagged ? ` Search and sharing tags added to ${tagged} page${tagged === 1 ? '' : 's'}.` : ''}`);
