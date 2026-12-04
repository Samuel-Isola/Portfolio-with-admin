const RESERVED = new Set(['_headers', '_redirects', 'admin', 'shared', 'content', 'site-snippets']);

export function scopeSiteRules(text, entries) {
  const blocks = [];
  let current = null;
  for (const line of String(text || '').split(/\r?\n/)) {
    if (/^\S/.test(line) && !line.startsWith('#')) {
      current = { path: line.trim(), lines: [] };
      blocks.push(current);
    } else if (current && line.trim()) {
      current.lines.push(line);
    }
  }
  const paths = ['/'];
  for (const { name, dir } of entries) {
    if (RESERVED.has(name)) continue;
    paths.push(dir ? `/${name}/*` : `/${name}`);
  }
  return blocks
    .flatMap((b) => (b.path === '/*' ? paths.map((path) => ({ ...b, path })) : [b]))
    .map((b) => [b.path, ...b.lines].join('\n'))
    .join('\n\n');
}
