export const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const attr = (s = '') => esc(s).replace(/"/g, '&quot;');

const SAFE_LINK = /^(https?:\/\/|mailto:|tel:|\/|#|\.{0,2}\/|[a-z0-9_-][a-z0-9_./#?=&%-]*$)/i;

const italic = (s) => s.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');

export const emph = (s = '') => italic(esc(s));

export function inline(s = '') {
  let out = esc(s);
  out = out.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (m, label, url) => {
    const href = url.replace(/&amp;/g, '&');
    if (!SAFE_LINK.test(href)) return label;
    const external = /^https?:\/\//i.test(href);
    return `<a href="${attr(href)}"${external ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`;
  });
  out = out.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  return italic(out);
}

export function blocks(src = '') {
  return String(src)
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = block.split('\n').map((l) => l.trim());
      if (lines.every((l) => /^-\s+/.test(l))) {
        return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^-\s+/, ''))}</li>`).join('')}</ul>`;
      }
      if (/^###\s+/.test(block)) return `<h3>${inline(block.replace(/^###\s+/, ''))}</h3>`;
      if (/^##\s+/.test(block)) return `<h2>${inline(block.replace(/^##\s+/, ''))}</h2>`;
      if (/^>\s?/.test(block)) return `<p class="pull">${inline(lines.map((l) => l.replace(/^>\s?/, '')).join(' '))}</p>`;
      return `<p>${inline(lines.join(' '))}</p>`;
    })
    .join('\n');
}

export const lines = (src = '') => String(src).split(/\r?\n/).map((l) => l.trim());

export const plain = (s = '') => String(s).replace(/\*+/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
