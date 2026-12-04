import { fmt } from './format.js';
import { html } from './dom.js';
import { icon } from './icons.js';
import { STATUS_LABEL, firstImage, entryTitle, entrySubtitle } from '../../shared/content.js';
import { imageUrl } from '../../shared/cloudinary.js';

export const statusPill = (e) => html`<span class="pill s-${e.status || 'draft'}">${STATUS_LABEL[e.status] || 'Draft'}</span>`;

export function thumb(kit, img, size = 48) {
  if (!img) return html`<span class="thumb" aria-hidden="true">${icon('image', 20)}</span>`;
  const src = imageUrl(kit.cloudinary.cloudName, img, { w: size * 2, h: size * 2 });
  return html`<img class="thumb" src="${src}" alt="" loading="lazy" decoding="async" width="${size}" height="${size}">`;
}

export function entryLine(kit, type, typeKey, e, { href = `#/edit/${typeKey}/${e.id}`, end = '' } = {}) {
  return html`<a class="li" href="${href}">
    ${thumb(kit, firstImage(type, e))}
    <span class="li-main"><span class="li-title">${entryTitle(type, e)}</span><span class="li-sub">${entrySubtitle(type, e, fmt()) || type.one}</span></span>
    ${end || statusPill(e)}
  </a>`;
}
