const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export function headTags(h) {
  const t = [];
  const meta = (attr, key, content) => { if (content) t.push(`<meta ${attr}="${key}" content="${esc(content)}">`); };
  t.push(`<title>${esc(h.title)}</title>`);
  meta('name', 'description', h.description);
  if (h.keywords?.length) meta('name', 'keywords', h.keywords.join(', '));
  if (h.url) t.push(`<link rel="canonical" href="${esc(h.url)}">`);
  meta('property', 'og:type', h.type || 'website');
  meta('property', 'og:site_name', h.siteName);
  meta('property', 'og:title', h.title);
  meta('property', 'og:description', h.description);
  meta('property', 'og:url', h.url);
  if (h.lang) meta('property', 'og:locale', h.lang.replace('-', '_'));
  if (h.image) {
    meta('property', 'og:image', h.image);
    meta('property', 'og:image:width', '1200');
    meta('property', 'og:image:height', '630');
    meta('property', 'og:image:alt', h.imageAlt);
  }
  if (!h.keepCard) meta('name', 'twitter:card', h.image ? 'summary_large_image' : 'summary');
  meta('name', 'twitter:title', h.title);
  meta('name', 'twitter:description', h.description);
  if (h.image) meta('name', 'twitter:image', h.image);
  if (h.favicon) {
    t.push(`<link rel="icon" type="image/png" sizes="32x32" href="${esc(h.favicon.png32)}">`);
    t.push(`<link rel="icon" type="image/png" sizes="192x192" href="${esc(h.favicon.png192)}">`);
    t.push(`<link rel="apple-touch-icon" href="${esc(h.favicon.apple)}">`);
  }
  meta('name', 'theme-color', h.color);
  return t.join('\n');
}

const OLD = [
  /<title\b[^>]*>[\s\S]*?<\/title>\s*/gi,
  /<meta\s+name=["'](?:description|keywords|twitter:(?!image|card)[^"']+)["'][^>]*>\s*/gi,
  /<meta\s+property=["']og:(?!image)[^"']+["'][^>]*>\s*/gi,
  /<link\s+rel=["']canonical["'][^>]*>\s*/gi,
];
const OLD_IMAGE = [
  /<meta\s+property=["']og:image[^"']*["'][^>]*>\s*/gi,
  /<meta\s+name=["']twitter:(?:image|card)["'][^>]*>\s*/gi,
];
const OLD_ICON = /<link\s+rel=["'](?:icon|shortcut icon|apple-touch-icon)["'][^>]*>\s*/gi;

export const pageKeyOf = (html) => /<meta\s+name=["']kit-page["']\s+content=["']([\w-]+)["']/i.exec(html)?.[1] || null;

export function injectHead(html, h) {
  const keepImage = !h.image && /<meta\s+property=["']og:image["']/i.test(html);
  const keepIcon = !h.favicon && /<link\s+rel=["'](?:icon|apple-touch-icon)["']/i.test(html);
  const keepColor = /<meta\s+name=["']theme-color["']/i.test(html);
  let out = html;
  for (const re of OLD) out = out.replace(re, '');
  if (!keepImage) for (const re of OLD_IMAGE) out = out.replace(re, '');
  if (!keepIcon) out = out.replace(OLD_ICON, '');
  out = out.replace(/(<meta\s+name=["']kit-page["'][^>]*>)/i, `$1\n${headTags({ ...h, color: keepColor ? '' : h.color, keepCard: keepImage })}`);
  if (h.lang) out = out.replace(/<html\b([^>]*?)\slang=["'][^"']*["']/i, `<html$1 lang="${esc(h.lang)}"`).replace(/<html(?![^>]*\slang=)([^>]*)>/i, `<html lang="${esc(h.lang)}"$1>`);
  return out;
}
